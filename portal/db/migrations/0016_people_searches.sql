-- What "Find people" found, so one company with the same job titles is only paid for once. Searching again replaces it.
create table portal.people_searches (
  key text primary key check (key ~ '^[0-9a-f]{64}$'), -- a digest of the company and the job titles
  firm text not null check (length(btrim(firm)) between 1 and 160),
  people jsonb not null,
  credits_left integer check (credits_left >= 0),
  ran_by uuid references auth.users on delete set null,
  ran_at timestamptz not null default now()
);
alter table portal.people_searches enable row level security;
revoke all on portal.people_searches from public, anon, authenticated;
grant select (key, firm, people, credits_left, ran_at) on portal.people_searches to authenticated;
create policy read on portal.people_searches for select to authenticated using (portal_private.is_staff('rep'));

create function portal_private.good_people(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(case when jsonb_typeof(p) = 'array' then jsonb_array_length(p) <= 5 and length(p::text) < 5000 and not exists (
    select 1 from jsonb_array_elements(p) x where jsonb_typeof(x) <> 'object' or length(coalesce(x ->> 'name', '')) not between 1 and 200
      or coalesce(x ->> 'url', '-') !~ '^(https://www\.linkedin\.com/in/[^/?#[:space:]"<>]{1,200})?$') end, false)
$$;
create function portal.save_people_search(p_key text, p_firm text, p_people jsonb, p_left integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  if not portal_private.good_people(p_people) then raise sqlstate 'PT422' using message = 'The search returned something unreadable. Nothing was saved.'; end if;
  insert into portal.people_searches (key, firm, people, credits_left, ran_by) values (p_key, btrim(p_firm), p_people, p_left, me)
    on conflict (key) do update set firm = excluded.firm, people = excluded.people, credits_left = excluded.credits_left, ran_by = excluded.ran_by, ran_at = now();
end $$;
revoke all on function portal.save_people_search(text, text, jsonb, integer) from public, anon;
grant execute on function portal.save_people_search(text, text, jsonb, integer) to authenticated;
revoke all on function portal_private.good_people(jsonb) from public, anon, authenticated;
