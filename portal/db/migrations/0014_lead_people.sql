-- People a rep found on LinkedIn and saved to a lead by hand: a name, a role and a public profile link, nothing else.
create table portal.lead_people (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references portal.leads on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  title text not null check (length(title) <= 160),
  firm text not null check (length(firm) <= 160),
  url text not null check (url ~ '^https://www\.linkedin\.com/in/[^/?#[:space:]"<>]{1,200}$'),
  added_by uuid references auth.users on delete set null,
  added_at timestamptz not null default now(),
  unique (lead_id, url)
);
alter table portal.lead_people enable row level security;
revoke all on portal.lead_people from public, anon, authenticated;
grant select (id, lead_id, name, title, firm, url, added_at) on portal.lead_people to authenticated;
create policy read on portal.lead_people for select to authenticated using (portal_private.is_staff('rep'));

-- saving the same profile again corrects it
create function portal.save_lead_person(p_lead uuid, p_name text, p_title text, p_firm text, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  if not exists (select 1 from portal.leads where id = p_lead) then perform portal_private.deny(); end if;
  if (select count(*) from portal.lead_people where lead_id = p_lead) >= 50 then raise sqlstate 'PT422' using message = 'This lead already has 50 people. Remove one first.'; end if;
  insert into portal.lead_people (lead_id, name, title, firm, url, added_by) values (p_lead, btrim(p_name), btrim(p_title), btrim(p_firm), p_url, me)
    on conflict (lead_id, url) do update set name = excluded.name, title = excluded.title, firm = excluded.firm;
end $$;
create function portal.remove_lead_person(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  delete from portal.lead_people where id = p_id;
end $$;
revoke all on function portal.save_lead_person(uuid, text, text, text, text), portal.remove_lead_person(uuid) from public, anon;
grant execute on function portal.save_lead_person(uuid, text, text, text, text), portal.remove_lead_person(uuid) to authenticated;
