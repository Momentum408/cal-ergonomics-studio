-- Cal Ergonomics portal: identity, companies, saved boards, quote requests, opportunities, proposals, audit.
--
-- The rule everywhere: signed-in people can only SELECT, through row policies. Every change goes through a
-- named function that checks who is asking, so there are no insert/update/delete grants on any table.
-- `portal` is exposed by the data API. `portal_private` is not: it holds helpers only.
create schema portal;
revoke all on schema portal, portal_private from public;
grant usage on schema portal to anon, authenticated;
grant usage on schema portal_private to authenticated;
revoke all on all tables in schema portal_private from public;

create type portal.company_kind as enum ('client', 'design', 'dealer');
create type portal.member_role as enum ('owner', 'member');
create type portal.staff_role as enum ('rep', 'executive', 'admin');
create type portal.request_status as enum ('submitted', 'in_review', 'proposal_ready', 'closed');
create type portal.stage as enum ('new', 'assigned', 'proposal', 'won', 'lost');
create type portal.proposal_status as enum ('draft', 'sent', 'superseded');
create type portal.review_status as enum ('pending', 'approved', 'declined');

create table portal.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null check (length(btrim(full_name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create table portal.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  kind portal.company_kind not null default 'client',
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now()
);
create table portal.memberships (
  company_id uuid not null references portal.companies on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role portal.member_role not null,
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index on portal.memberships (user_id);
create table portal.invites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references portal.companies on delete cascade,
  email text not null check (email = lower(btrim(email)) and email ~ '^[^@\s]+@[^@\s]+$' and length(email) <= 254),
  role portal.member_role not null default 'member',
  invited_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  accepted_at timestamptz,
  revoked_at timestamptz
);
create unique index on portal.invites (company_id, email) where accepted_at is null and revoked_at is null;
create table portal.staff_roles (
  user_id uuid not null references auth.users on delete cascade,
  role portal.staff_role not null,
  granted_by uuid references auth.users,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);
create table portal.trade_applications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references portal.companies on delete cascade,
  kind portal.company_kind not null check (kind <> 'client'),
  details text not null check (length(details) between 1 and 2000),
  requested_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  status portal.review_status not null default 'pending',
  reviewed_by uuid references auth.users,
  reviewed_at timestamptz,
  review_note text check (length(review_note) <= 1000)
);
create unique index on portal.trade_applications (company_id) where status = 'pending';

-- A project is the account copy of the site's project board. Every board line stays its own row.
create table portal.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references portal.companies on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  version integer not null default 1,
  content_hash text not null,
  save_key uuid not null,
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  updated_by uuid not null references auth.users,
  updated_at timestamptz not null default now(),
  unique (company_id, save_key),
  unique (id, company_id)
);
create table portal.project_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references portal.projects on delete cascade,
  line_no integer not null,
  product_id text not null check (product_id ~ '^[a-z0-9][a-z0-9-]{0,80}$'),
  space text not null,
  zone text not null,
  qty integer not null check (qty between 1 and 99999),
  note text not null,
  spec text,                       -- configuration reference; null when only a family was chosen
  unit_list numeric(12,2) check (unit_list >= 0), -- null means price on request, never zero
  cfg jsonb,                       -- the cleaned configuration, exactly what the board needs to reopen it
  unique (project_id, line_no)
);

create table portal.quote_requests (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 1001) unique,
  company_id uuid not null references portal.companies,
  project_id uuid not null,
  project_version integer not null,
  project_name text not null,
  company_name text not null,
  requested_by uuid not null references auth.users,
  requester_name text not null,
  requester_email text not null,
  message text not null check (length(message) <= 4000),
  request_key uuid not null,
  status portal.request_status not null default 'submitted',
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (project_id, company_id) references portal.projects (id, company_id),
  unique (project_id, project_version),
  unique (company_id, request_key),
  unique (id, company_id)
);
create unique index one_open_request_per_project on portal.quote_requests (project_id) where status <> 'closed';
-- What was asked for, frozen at submit. Later board edits never change it.
create table portal.request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.quote_requests on delete cascade,
  line_no integer not null,
  product_id text not null,
  space text not null,
  zone text not null,
  qty integer not null,
  note text not null,
  spec text,
  unit_list numeric(12,2),
  cfg jsonb,
  unique (request_id, line_no),
  unique (id, request_id)
);
-- Messages the client can see.
create table portal.request_updates (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.quote_requests on delete cascade,
  author_id uuid not null references auth.users,
  author_name text not null,
  from_staff boolean not null,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on portal.request_updates (request_id, created_at);

-- Staff only from here: the client never sees the stage, the assignment or internal notes.
create table portal.opportunities (
  request_id uuid primary key references portal.quote_requests on delete cascade,
  stage portal.stage not null default 'new',
  assigned_to uuid references auth.users,
  assigned_at timestamptz,
  closed_at timestamptz,
  outcome_note text check (length(outcome_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- when a rep leaves, open work returns to the queue; one with a proposal out keeps its stage
  check (case stage when 'new' then assigned_to is null when 'assigned' then assigned_to is not null else true end)
);
create table portal.internal_notes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.quote_requests on delete cascade,
  author_id uuid not null references auth.users,
  author_name text not null,
  body text not null check (length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create table portal.proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.quote_requests on delete cascade,
  revision integer not null,
  status portal.proposal_status not null default 'draft',
  intro text not null default '' check (length(intro) <= 4000),
  valid_until date,
  version integer not null default 1,
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (request_id, revision),
  unique (id, request_id),
  check ((status = 'draft') = (sent_at is null))
);
create unique index one_draft_per_request on portal.proposals (request_id) where status = 'draft';
create unique index one_current_per_request on portal.proposals (request_id) where status = 'sent';
create table portal.proposal_items (
  proposal_id uuid not null,
  request_id uuid not null,
  request_item_id uuid not null,
  unit_net numeric(12,2) check (unit_net >= 0), -- null stays price on request
  note text not null default '' check (length(note) <= 2000),
  primary key (proposal_id, request_item_id),
  foreign key (proposal_id, request_id) references portal.proposals (id, request_id) on delete cascade,
  foreign key (request_item_id, request_id) references portal.request_items (id, request_id)
);

create table portal.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  action text not null,
  company_id uuid,
  entity_id uuid,
  detail jsonb not null default '{}'
);
create index on portal.audit_log (at desc);

-- ---------- helpers ----------

-- The signed-in person, or null. Checks the live session as well as the token, so signing out or
-- being removed takes effect at once instead of when the token expires.
create function portal_private.uid() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u join auth.sessions s on s.user_id = u.id
  where u.id = nullif(auth.jwt() ->> 'sub', '')::uuid
    and s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
    and (s.not_after is null or s.not_after > now())
    and u.email_confirmed_at is not null
    and u.deleted_at is null and not u.is_anonymous
    and (u.banned_until is null or u.banned_until < now())
$$;
-- A staff role only counts in a session that passed the second factor.
create function portal_private.is_staff(variadic roles portal.staff_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (select 1 from auth.sessions s where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.aal = 'aal2')
    and exists (select 1 from portal.staff_roles r where r.user_id = portal_private.uid() and r.role = any (roles))
$$;
create function portal_private.is_member(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from portal.memberships m where m.company_id = p_company and m.user_id = portal_private.uid())
$$;
create function portal_private.is_owner(p_company uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from portal.memberships m where m.company_id = p_company and m.user_id = portal_private.uid() and m.role = 'owner')
$$;
create function portal_private.shares_company(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from portal.memberships a join portal.memberships b using (company_id)
                 where a.user_id = portal_private.uid() and b.user_id = p_user)
$$;
-- Reps work the open queue and their own assignments, not each other's. Executives read everything.
create function portal_private.staff_can_read(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.is_staff('executive') or (portal_private.is_staff('rep') and exists (
    select 1 from portal.opportunities o where o.request_id = p_request
      and (o.assigned_to is null or o.assigned_to = portal_private.uid())))
$$;
create function portal_private.client_can_read(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from portal.quote_requests q where q.id = p_request and portal_private.is_member(q.company_id))
$$;

create function portal_private.require_uid() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare v uuid := portal_private.uid();
begin
  if v is null then raise sqlstate 'PT401' using message = 'Sign in to continue.'; end if;
  return v;
end $$;
-- One answer for "does not exist" and "not yours", so ids can't be probed.
create function portal_private.deny() returns void
language plpgsql set search_path = '' as $$
begin raise sqlstate 'PT404' using message = 'Not found, or you do not have access.'; end $$;
create function portal_private.audit(p_action text, p_company uuid, p_entity uuid, p_detail jsonb default '{}') returns void
language sql security definer set search_path = '' as $$
  insert into portal.audit_log (actor_id, actor_email, action, company_id, entity_id, detail)
  values (portal_private.uid(), (select email from auth.users where id = portal_private.uid()), p_action, p_company, p_entity, p_detail)
$$;
create function portal_private.audit_is_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'The audit log is append-only.'; end $$;
create trigger audit_no_change before update or delete on portal.audit_log
  for each row execute function portal_private.audit_is_append_only();
create trigger audit_no_truncate before truncate on portal.audit_log
  for each statement execute function portal_private.audit_is_append_only();

create function portal_private.my_name() returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select full_name from portal.profiles where id = portal_private.uid()), 'Cal Ergonomics user')
$$;

-- ---------- row policies: read only, by relationship ----------

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'portal' loop
    execute format('alter table portal.%I enable row level security', t);
    execute format('revoke all on portal.%I from public, anon, authenticated', t);
    execute format('grant select on portal.%I to authenticated', t);
  end loop;
end $$;

create policy read on portal.profiles for select to authenticated
  using (id = portal_private.uid() or portal_private.shares_company(id) or portal_private.is_staff('admin', 'executive'));
create policy read on portal.companies for select to authenticated
  using (portal_private.is_member(id) or portal_private.is_staff('admin', 'executive'));
create policy read on portal.memberships for select to authenticated
  using (portal_private.is_member(company_id) or portal_private.is_staff('admin'));
create policy read on portal.invites for select to authenticated
  using (portal_private.is_owner(company_id));
create policy read on portal.staff_roles for select to authenticated
  using (user_id = portal_private.uid() or portal_private.is_staff('admin', 'executive'));
create policy read on portal.trade_applications for select to authenticated
  using (portal_private.is_member(company_id) or portal_private.is_staff('admin'));
-- Staff have no policy on live boards: they see what was submitted, not work in progress.
create policy read on portal.projects for select to authenticated using (portal_private.is_member(company_id));
create policy read on portal.project_items for select to authenticated
  using (exists (select 1 from portal.projects p where p.id = project_id));
create policy read on portal.quote_requests for select to authenticated
  using (portal_private.is_member(company_id) or portal_private.staff_can_read(id));
create policy read on portal.request_items for select to authenticated
  using (portal_private.client_can_read(request_id) or portal_private.staff_can_read(request_id));
create policy read on portal.request_updates for select to authenticated
  using (portal_private.client_can_read(request_id) or portal_private.staff_can_read(request_id));
create policy read on portal.opportunities for select to authenticated using (portal_private.staff_can_read(request_id));
create policy read on portal.internal_notes for select to authenticated using (portal_private.staff_can_read(request_id));
create policy read on portal.proposals for select to authenticated
  using (portal_private.staff_can_read(request_id) or (status <> 'draft' and portal_private.client_can_read(request_id)));
create policy read on portal.proposal_items for select to authenticated
  using (exists (select 1 from portal.proposals p where p.id = proposal_id));
create policy read on portal.audit_log for select to authenticated using (portal_private.is_staff('admin'));

-- Clients must not learn staff user ids or addresses through these columns.
revoke select on portal.request_updates, portal.proposals, portal.trade_applications from authenticated;
grant select (id, request_id, author_name, from_staff, body, created_at) on portal.request_updates to authenticated;
grant select (id, request_id, revision, status, intro, valid_until, version, created_at, updated_at, sent_at) on portal.proposals to authenticated;
grant select (id, company_id, kind, details, created_at, status, reviewed_at, review_note) on portal.trade_applications to authenticated;
