-- Who on the Cal team opened what, for admins; and how the system itself is doing, for the developer.
-- The access log sits beside the audit log: that one says what was changed, this one what was looked at. It names a record
-- by its number and never by its client. The health tables hold page addresses without ids, counts and error codes: no
-- name, no email address, nothing anyone typed.

alter type portal.staff_role add value if not exists 'developer'; -- opens System health and nothing else

create table portal.access_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid not null,
  actor_name text not null,
  page text not null check (length(page) between 1 and 160), -- the page's address, with ID in place of an id
  record_id uuid,
  label text not null default ''
);
create index on portal.access_log (at desc);
create index on portal.access_log (actor_id, page, at desc);
create trigger access_no_change before update or delete on portal.access_log for each row execute function portal_private.audit_is_append_only();
create trigger access_no_truncate before truncate on portal.access_log for each statement execute function portal_private.audit_is_append_only();

-- Called by the server after a page was shown. The same person on the same record within ten minutes is one line.
create function portal.log_access(p_page text, p_record uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not exists (select 1 from portal.staff_roles where user_id = me) then return; end if; -- clients, designers and dealers only ever see their own
  if p_page is null or p_page <> 'sign-in' and p_page !~ '^/portal/(team|executive|admin|website|system)(/[A-Za-z0-9._-]+)*$' or length(p_page) > 160 then raise sqlstate 'PT422' using message = 'Unknown page.'; end if;
  if exists (select 1 from portal.access_log a where a.actor_id = me and a.page = p_page and a.record_id is not distinct from p_record and a.at > now() - interval '10 minutes') then return; end if;
  insert into portal.access_log (actor_id, actor_name, page, record_id, label) values (me, portal_private.my_name(), p_page, p_record, coalesce(
    (select 'Request ' || number from portal.quote_requests where id = p_record), (select 'Project ' || number from portal.deals where id = p_record), (select 'Samples ' || number from portal.design_requests where id = p_record),
    (select initcap(kind::text) || ' ' || number from portal.service_requests where id = p_record), (select 'Dealer quote ' || number from portal.dealer_quotes where id = p_record), ''));
end $$;

create function portal_private.is_developer() returns boolean
language plpgsql stable security definer set search_path = '' as $$ begin return portal_private.is_staff('developer'); end $$;

create table portal.system_pages (
  day date not null, page text not null check (length(page) <= 160),
  shown integer not null, slow integer not null, failed integer not null, total_ms bigint not null, longest_ms integer not null,
  primary key (day, page)
);
create table portal.system_events (
  day date not null, kind text not null check (kind in ('error', 'job', 'start')), place text not null check (length(place) <= 160), what text not null check (length(what) <= 160),
  times integer not null, first_at timestamptz not null default now(), last_at timestamptz not null default now(),
  primary key (day, kind, place, what)
);

-- The server reports for itself, also when nobody is signed in. It proves who it is with the instance id, which only the
-- server and this database know. Counts older than 60 days are dropped.
create function portal.report_system(p_instance text, p_pages jsonb, p_events jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare t date := portal_private.today();
begin
  if not portal.is_instance(p_instance) then perform portal_private.deny(); end if;
  if jsonb_typeof(p_pages) is distinct from 'array' or jsonb_typeof(p_events) is distinct from 'array' or jsonb_array_length(p_pages) > 500 or jsonb_array_length(p_events) > 500 then raise sqlstate 'PT422' using message = 'Unreadable report.'; end if;
  insert into portal.system_pages as s (day, page, shown, slow, failed, total_ms, longest_ms)
    select t, left(x ->> 'page', 160), sum((x ->> 'shown')::integer), sum((x ->> 'slow')::integer), sum((x ->> 'failed')::integer), sum((x ->> 'total')::bigint), max((x ->> 'longest')::integer) from jsonb_array_elements(p_pages) x group by 2
    on conflict (day, page) do update set shown = s.shown + excluded.shown, slow = s.slow + excluded.slow, failed = s.failed + excluded.failed, total_ms = s.total_ms + excluded.total_ms, longest_ms = greatest(s.longest_ms, excluded.longest_ms);
  insert into portal.system_events as e (day, kind, place, what, times)
    select t, x ->> 'kind', left(x ->> 'place', 160), left(x ->> 'what', 160), sum((x ->> 'times')::integer) from jsonb_array_elements(p_events) x group by 2, 3, 4
    on conflict (day, kind, place, what) do update set times = e.times + excluded.times, last_at = now();
  delete from portal.system_pages where day < t - 60; delete from portal.system_events where day < t - 60;
end $$;

-- What the developer checks first. Numbers and switches only.
create function portal.system_checks() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  if not portal_private.is_developer() then perform portal_private.deny(); end if;
  return jsonb_build_object('two_step', portal.two_step_on(), 'size', pg_database_size(current_database()), 'updates', (select count(*) from portal_private.schema_migrations), 'latest', (select max(name) from portal_private.schema_migrations),
    'staff_without_two_step', (select count(distinct r.user_id) from portal.staff_roles r where not exists (select 1 from auth.mfa_factors f where f.user_id = r.user_id and f.status = 'verified')),
    'lead_search', (select max(ran_at) from portal.lead_searches));
end $$;

alter table portal.access_log enable row level security; alter table portal.system_pages enable row level security; alter table portal.system_events enable row level security;
revoke all on portal.access_log, portal.system_pages, portal.system_events from public, anon, authenticated;
grant select on portal.access_log, portal.system_pages, portal.system_events to authenticated;
revoke all on function portal.log_access(text, uuid), portal_private.is_developer(), portal.report_system(text, jsonb, jsonb), portal.system_checks() from public, anon, authenticated;
grant execute on function portal.log_access(text, uuid), portal_private.is_developer(), portal.system_checks() to authenticated;
grant execute on function portal.report_system(text, jsonb, jsonb) to anon;
create policy read on portal.access_log for select to authenticated using ((select portal_private.is_staff('admin')));
create policy read on portal.system_pages for select to authenticated using ((select portal_private.is_developer()));
create policy read on portal.system_events for select to authenticated using ((select portal_private.is_developer()));
