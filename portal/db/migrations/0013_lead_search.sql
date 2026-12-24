-- A rep can search the city permit lists from the Leads page. The server reads the lists and hands over what it found;
-- this is the only way in, it only adds or refreshes leads, and it never deletes one.
create table portal.lead_searches (
  id uuid primary key default gen_random_uuid(),
  ran_at timestamptz not null default now(),
  ran_by uuid references auth.users on delete set null,
  added uuid[] not null,
  updated integer not null,
  failed text[] not null -- the places that did not answer
);
alter table portal.lead_searches enable row level security;
revoke all on portal.lead_searches from public, anon, authenticated;
grant select (id, ran_at, added, updated, failed) on portal.lead_searches to authenticated;
create policy read on portal.lead_searches for select to authenticated using (portal_private.is_staff('rep'));

create function portal_private.good_lead(l jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(l) = 'object' and length(l::text) < 20000
    and l ->> 'id' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and l ->> 'foundOn' ~ '^\d{4}-\d\d-\d\d$'
    and l ->> 'kind' in ('project', 'designer', 'dealer') and jsonb_typeof(l -> 'sources') = 'array' and jsonb_array_length(l -> 'sources') > 0
    and not exists (select 1 from jsonb_path_query(l, '$.sources[*].url') u where u #>> '{}' !~ '^https://')
    and not exists (select 1 from jsonb_path_query(l, '$.contacts[*].url') u where u #>> '{}' !~ '^https://'), false)
$$;
create function portal.save_found_leads(p_leads jsonb, p_failed text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); fresh uuid[]; n integer;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  perform pg_advisory_xact_lock(hashtextextended('lead_search', 0));
  if exists (select 1 from portal.lead_searches where ran_at > now() - interval '1 minute') then raise sqlstate 'PT409' using message = 'A search just finished. Its leads are on the list.'; end if;
  if jsonb_typeof(p_leads) is distinct from 'array' or jsonb_array_length(p_leads) > 1000 or exists (select 1 from jsonb_array_elements(p_leads) l where not portal_private.good_lead(l)) then
    raise sqlstate 'PT422' using message = 'The search returned something unreadable. Nothing was saved.';
  end if;
  select coalesce(array_agg((l ->> 'id')::uuid), '{}') into fresh from jsonb_array_elements(p_leads) l where not exists (select 1 from portal.leads x where x.id = (l ->> 'id')::uuid);
  insert into portal.leads as t (id, lead, found_on) select (l ->> 'id')::uuid, l, (l ->> 'foundOn')::date from jsonb_array_elements(p_leads) l
    on conflict (id) do update set lead = excluded.lead where t.lead is distinct from excluded.lead;
  get diagnostics n = row_count;
  insert into portal.lead_searches (ran_by, added, updated, failed) values (me, fresh, n - cardinality(fresh), coalesce(p_failed, '{}'));
  perform portal_private.audit('leads.searched', null, null, jsonb_build_object('added', cardinality(fresh)));
end $$;
revoke all on function portal.save_found_leads(jsonb, text[]) from public, anon;
grant execute on function portal.save_found_leads(jsonb, text[]) to authenticated;
revoke all on function portal_private.good_lead(jsonb) from public, anon, authenticated;
