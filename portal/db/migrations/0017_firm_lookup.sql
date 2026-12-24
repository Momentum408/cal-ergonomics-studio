-- Once a week the dashboard looks up people at the busiest design firms by itself, inside a monthly cap. Every credit spent
-- is written down here, by hand or automatic, so the cap can be checked and reviewed.
create table portal.people_credits (
  id uuid primary key default gen_random_uuid(),
  firm text not null,
  credits integer not null check (credits >= 0),
  automatic boolean not null,
  ran_by uuid references auth.users on delete set null,
  ran_at timestamptz not null default now()
);
create index on portal.people_credits (ran_at);
create table portal_private.lookup_settings (
  only_one boolean primary key default true check (only_one),
  monthly_cap integer not null default 80 check (monthly_cap between 0 and 10000), -- automatic lookups only
  weekly_cap integer not null default 20 check (weekly_cap between 0 and 10000)
);
insert into portal_private.lookup_settings default values;
create table portal_private.firm_lookups (week date primary key, started_at timestamptz not null default now(), finished_at timestamptz);
alter table portal.people_credits enable row level security;
alter table portal_private.lookup_settings enable row level security;
alter table portal_private.firm_lookups enable row level security;
revoke all on portal.people_credits, portal_private.lookup_settings, portal_private.firm_lookups from public, anon, authenticated;
grant select (id, firm, credits, automatic, ran_at) on portal.people_credits to authenticated;
create policy read on portal.people_credits for select to authenticated using (portal_private.is_staff('rep'));
insert into portal.people_credits (firm, credits, automatic, ran_by, ran_at) select firm, jsonb_array_length(people), false, ran_by, ran_at from portal.people_searches;

-- the lookup's week starts on Monday at 6 AM in California, after the Monday lead search
create function portal_private.lookup_week() returns date language sql stable set search_path = '' as $$
  select date_trunc('week', (now() at time zone 'America/Los_Angeles') - interval '6 hours')::date $$;
create function portal_private.automatic_credits(p_since timestamp) returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(credits), 0)::integer from portal.people_credits where automatic and ran_at >= p_since at time zone 'America/Los_Angeles' $$;
create function portal_private.keep_people(p_key text, p_firm text, p_people jsonb, p_left integer, p_automatic boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  if not portal_private.good_people(p_people) then raise sqlstate 'PT422' using message = 'The search returned something unreadable. Nothing was saved.'; end if;
  insert into portal.people_searches (key, firm, people, credits_left, ran_by) values (p_key, btrim(p_firm), p_people, p_left, me)
    on conflict (key) do update set firm = excluded.firm, people = excluded.people, credits_left = excluded.credits_left, ran_by = excluded.ran_by, ran_at = now();
  insert into portal.people_credits (firm, credits, automatic, ran_by) values (btrim(p_firm), jsonb_array_length(p_people), p_automatic, me);
end $$;
create or replace function portal.save_people_search(p_key text, p_firm text, p_people jsonb, p_left integer) returns void
language sql security definer set search_path = '' as $$ select portal_private.keep_people(p_key, p_firm, p_people, p_left, false) $$;
create function portal.save_firm_people(p_key text, p_firm text, p_people jsonb, p_left integer) returns void
language sql security definer set search_path = '' as $$ select portal_private.keep_people(p_key, p_firm, p_people, p_left, true) $$;

-- How many credits this week's lookup may still use; 0 means there is nothing to do. One lookup runs at a time, and one that
-- stopped half way is picked up again after ten minutes.
create function portal.start_firm_lookup() returns integer
language plpgsql security definer set search_path = '' as $$
declare v_week date := portal_private.lookup_week(); s portal_private.lookup_settings; n integer;
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  perform pg_advisory_xact_lock(hashtextextended('firm_lookup', 0));
  if exists (select 1 from portal_private.firm_lookups where week = v_week and (finished_at is not null or started_at > now() - interval '10 minutes')) then return 0; end if;
  select * into s from portal_private.lookup_settings;
  n := least(s.weekly_cap - portal_private.automatic_credits(v_week + interval '6 hours'), s.monthly_cap - portal_private.automatic_credits(date_trunc('month', now() at time zone 'America/Los_Angeles')));
  if n <= 0 then return 0; end if;
  insert into portal_private.firm_lookups (week) values (v_week) on conflict (week) do update set started_at = now();
  return n;
end $$;
create function portal.finish_firm_lookup() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  update portal_private.firm_lookups set finished_at = now() where week = portal_private.lookup_week() and finished_at is null;
end $$;
create function portal.lookup_usage() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_month timestamp := date_trunc('month', now() at time zone 'America/Los_Angeles');
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  return (select jsonb_build_object('cap', monthly_cap, 'weekly', weekly_cap, 'automatic', portal_private.automatic_credits(v_month),
    'by_hand', (select coalesce(sum(credits), 0) from portal.people_credits where not automatic and ran_at >= v_month at time zone 'America/Los_Angeles'),
    'running', exists (select 1 from portal_private.firm_lookups where week = portal_private.lookup_week() and finished_at is null and started_at > now() - interval '10 minutes'))
    from portal_private.lookup_settings);
end $$;
revoke all on function portal_private.lookup_week(), portal_private.automatic_credits(timestamp), portal_private.keep_people(text, text, jsonb, integer, boolean) from public, anon, authenticated;
revoke all on function portal.save_people_search(text, text, jsonb, integer), portal.save_firm_people(text, text, jsonb, integer), portal.start_firm_lookup(), portal.finish_firm_lookup(), portal.lookup_usage() from public, anon;
grant execute on function portal.save_people_search(text, text, jsonb, integer), portal.save_firm_people(text, text, jsonb, integer), portal.start_firm_lookup(), portal.finish_firm_lookup(), portal.lookup_usage() to authenticated;
