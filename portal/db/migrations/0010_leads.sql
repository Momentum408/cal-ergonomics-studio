-- Leads from the weekly search (leads/ in this repository). The portal shows them to reps and changes nothing:
-- scripts/leads.mjs loads the finder's file, and there is no function that writes here.
create table portal.leads (
  id uuid primary key,
  lead jsonb not null check (jsonb_typeof(lead) = 'object'),
  found_on date not null
);
alter table portal.leads enable row level security;
revoke all on portal.leads from public, anon, authenticated;
grant select on portal.leads to authenticated;
create policy read on portal.leads for select to authenticated using (portal_private.is_staff('rep'));
