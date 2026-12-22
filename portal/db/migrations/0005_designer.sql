-- The approved designer's workspace: saved specifications, spec boards by room, comparisons, and requests for samples
-- or files. Nothing here ever holds a price. Reads and writes both need an approved design company, today.
alter type portal.review_status add value 'ended';

create function portal_private.is_trade(p_company uuid, p_kind portal.company_kind) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.is_member(p_company) and exists (select 1 from portal.companies c where c.id = p_company and c.kind = p_kind)
$$;
create function portal_private.require_trade(p_company uuid, p_kind portal.company_kind) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_trade(p_company, p_kind) then perform portal_private.deny(); end if;
  return me;
end $$;

-- How a design studio or dealer presents itself on what it gives its own clients.
create table portal.company_brands (
  company_id uuid primary key references portal.companies on delete cascade,
  display_name text not null default '' check (length(display_name) <= 120),
  tagline text not null default '' check (length(tagline) <= 200),
  contact text not null default '' check (length(contact) <= 400),
  accent text not null default 'forest' check (accent in ('forest', 'ink', 'navy', 'plum', 'rust', 'slate')),
  logo text check (length(logo) <= 270000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$'),
  updated_at timestamptz not null default now()
);

create table portal.saved_specs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references portal.companies on delete cascade,
  product_id text not null check (product_id ~ '^[a-z0-9][a-z0-9-]{0,80}$'),
  spec text not null,             -- two configurations of one product are two saved specs
  label text not null check (length(btrim(label)) between 1 and 160),
  note text not null default '' check (length(note) <= 2000),
  cfg jsonb not null,
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (company_id, product_id, spec)
);

create table portal.spec_boards (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references portal.companies on delete cascade,
  project_id uuid,
  name text not null check (length(btrim(name)) between 1 and 120),
  client_name text not null default '' check (length(client_name) <= 160),
  intro text not null default '' check (length(intro) <= 3000),
  version integer not null default 1,
  save_key uuid not null,
  created_by uuid not null references auth.users,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  foreign key (project_id, company_id) references portal.projects (id, company_id),
  unique (company_id, save_key),
  unique (id, company_id)
);
create table portal.spec_rooms (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references portal.spec_boards on delete cascade,
  position integer not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  unique (board_id, position),
  unique (id, board_id)
);
create table portal.spec_lines (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references portal.spec_boards on delete cascade,
  room_id uuid not null,
  position integer not null,
  ref text not null default '' check (length(ref) <= 30),
  product_id text not null,
  spec text,                      -- null: the product is chosen, its model and options are not
  cfg jsonb,
  qty integer not null check (qty between 1 and 99999),
  choice text not null default 'selected' check (choice in ('selected', 'alternate')),
  note text not null default '',  -- the client sees this
  memo text not null default '' check (length(memo) <= 2000), -- the studio only
  foreign key (room_id, board_id) references portal.spec_rooms (id, board_id) on delete cascade,
  unique (room_id, position)
);
create index on portal.spec_lines (board_id);

create table portal.comparisons (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references portal.companies on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  note text not null default '' check (length(note) <= 2000),
  entries jsonb not null,         -- two to four of {product, label, cfg}, copied so a later change to the library doesn't alter it
  created_at timestamptz not null default now()
);

-- Samples, and files a manufacturer does not publish. Cal's team answers; nothing is promised automatically.
create table portal.design_requests (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 5001) unique,
  company_id uuid not null references portal.companies on delete cascade,
  kind text not null check (kind in ('sample', 'file')),
  board_id uuid references portal.spec_boards on delete set null,
  project_label text not null default '' check (length(project_label) <= 160),
  company_name text not null,
  requested_by uuid not null references auth.users,
  requester_name text not null,
  requester_email text not null,
  ship_to text not null default '' check (length(ship_to) <= 600),
  needed_by date,
  status text not null default 'requested' check (status in ('requested', 'in_progress', 'sent', 'done', 'declined', 'cancelled')),
  version integer not null default 1,
  request_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, request_key),
  check (kind = 'file' or length(btrim(ship_to)) > 0)
);
create table portal.design_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.design_requests on delete cascade,
  line_no integer not null,
  product_id text not null check (product_id ~ '^[a-z0-9][a-z0-9-]{0,80}$'),
  label text not null default '' check (length(label) <= 300),
  spec text check (length(spec) <= 600),
  what text not null check (length(btrim(what)) between 1 and 400),
  unique (request_id, line_no)
);
create table portal.design_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.design_requests on delete cascade,
  author_name text not null,
  from_staff boolean not null,
  status text,                    -- set when this entry changed it
  body text not null default '' check (length(body) <= 4000),
  created_at timestamptz not null default clock_timestamp()
);
create index on portal.design_request_events (request_id, created_at);
-- who on the Cal team has it: staff only
create table portal.design_request_work (
  request_id uuid primary key references portal.design_requests on delete cascade,
  assigned_to uuid references auth.users
);

create function portal_private.rep_can_read_design(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.is_staff('rep') and exists (select 1 from portal.design_request_work w
    where w.request_id = p_request and (w.assigned_to is null or w.assigned_to = portal_private.uid()))
$$;
create function portal_private.can_read_design(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.rep_can_read_design(p_request)
    or exists (select 1 from portal.design_requests d where d.id = p_request and portal_private.is_trade(d.company_id, 'design'))
$$;

do $$ declare t text; begin
  foreach t in array array['company_brands', 'saved_specs', 'spec_boards', 'spec_rooms', 'spec_lines', 'comparisons', 'design_requests', 'design_request_items', 'design_request_events', 'design_request_work'] loop
    execute format('alter table portal.%I enable row level security', t);
    execute format('revoke all on portal.%I from public, anon, authenticated', t);
    execute format('grant select on portal.%I to authenticated', t);
  end loop;
end $$;
create policy read on portal.company_brands for select to authenticated using (portal_private.is_member(company_id));
create policy read on portal.saved_specs for select to authenticated using (portal_private.is_trade(company_id, 'design'));
create policy read on portal.spec_boards for select to authenticated using (portal_private.is_trade(company_id, 'design'));
create policy read on portal.spec_rooms for select to authenticated using (exists (select 1 from portal.spec_boards b where b.id = board_id));
create policy read on portal.spec_lines for select to authenticated using (exists (select 1 from portal.spec_boards b where b.id = board_id));
create policy read on portal.comparisons for select to authenticated using (portal_private.is_trade(company_id, 'design'));
create policy read on portal.design_requests for select to authenticated using (portal_private.can_read_design(id));
create policy read on portal.design_request_items for select to authenticated using (portal_private.can_read_design(request_id));
create policy read on portal.design_request_events for select to authenticated using (portal_private.can_read_design(request_id));
create policy read on portal.design_request_work for select to authenticated using (portal_private.rep_can_read_design(request_id));

-- ---------- actions ----------
create function portal.save_brand(p_company uuid, p_name text, p_tagline text, p_contact text, p_accent text, p_logo text, p_keep_logo boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_owner(p_company) or not exists (select 1 from portal.companies where id = p_company and kind <> 'client') then perform portal_private.deny(); end if;
  insert into portal.company_brands as b (company_id, display_name, tagline, contact, accent, logo)
    values (p_company, btrim(coalesce(p_name, '')), btrim(coalesce(p_tagline, '')), btrim(coalesce(p_contact, '')), p_accent, p_logo)
    on conflict (company_id) do update set display_name = excluded.display_name, tagline = excluded.tagline, contact = excluded.contact, accent = excluded.accent,
      logo = case when p_keep_logo then b.logo else excluded.logo end, updated_at = now();
  perform portal_private.audit('brand.saved', p_company, p_company);
end $$;

-- A configuration as designers keep it: cleaned like a board line, without any price the browser attached.
create function portal_private.design_cfg(p_line jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select nullif(portal_private.clean_items(jsonb_build_array(p_line)) -> 0 -> 'cfg', 'null') - 'unit' - 'pv' - 'at'
$$;
create function portal.save_specs(p_company uuid, p_items jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_trade(p_company, 'design'); i jsonb; c jsonb; n integer := 0; k integer;
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 300 then raise sqlstate 'PT422' using message = 'Choose at least one configuration to save.'; end if;
  for i in select value from jsonb_array_elements(p_items) loop
    c := portal_private.design_cfg(i || '{"qty": 1}');
    if c is null then raise sqlstate 'PT422' using message = 'Choose a model or options first. Only a configured product can be saved to the library.'; end if;
    insert into portal.saved_specs as s (company_id, product_id, spec, label, cfg, created_by)
      values (p_company, i ->> 'id', c ->> 'spec', left(coalesce(nullif(btrim(i ->> 'label'), ''), c ->> 'title', i ->> 'id'), 160), c, me)
      on conflict (company_id, product_id, spec) do update set archived_at = null where s.archived_at is not null;
    get diagnostics k = row_count; n := n + k;
  end loop;
  if n > 0 then perform portal_private.audit('spec.saved', p_company, null, jsonb_build_object('count', n)); end if;
  return n;
end $$;
create function portal.update_spec(p_spec uuid, p_label text, p_note text, p_archive boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.saved_specs;
begin
  select * into s from portal.saved_specs where id = p_spec for update;
  if s.id is null then perform portal_private.require_uid(); perform portal_private.deny(); end if;
  perform portal_private.require_trade(s.company_id, 'design');
  update portal.saved_specs set label = btrim(p_label), note = btrim(coalesce(p_note, '')), archived_at = case when p_archive then now() end where id = s.id;
  if p_archive then perform portal_private.audit('spec.removed', s.company_id, s.id); end if;
end $$;

-- Saves a whole spec board in one step, like save_board: nothing is overwritten if a colleague saved since.
-- p_doc: {name, client, intro, rooms: [{name, lines: [{id, cfg, qty, ref, choice, note, memo}]}]}
create function portal.save_spec_board(p_company uuid, p_board uuid, p_project uuid, p_doc jsonb, p_expected_version integer, p_key uuid)
returns table (board_id uuid, version integer) language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_trade(p_company, 'design'); b portal.spec_boards; r jsonb; l jsonb; i jsonb; rid uuid; rn bigint; ln bigint;
begin
  if jsonb_typeof(p_doc -> 'rooms') is distinct from 'array' or jsonb_array_length(p_doc -> 'rooms') not between 1 and 60 then raise sqlstate 'PT422' using message = 'A spec board needs between 1 and 60 rooms.'; end if;
  if p_board is null then
    if p_key is null then raise sqlstate 'PT422' using message = 'Missing save key.'; end if;
    if p_project is not null and not exists (select 1 from portal.projects where id = p_project and company_id = p_company) then perform portal_private.deny(); end if;
    insert into portal.spec_boards (company_id, project_id, name, client_name, intro, save_key, created_by)
      values (p_company, p_project, btrim(p_doc ->> 'name'), btrim(coalesce(p_doc ->> 'client', '')), btrim(coalesce(p_doc ->> 'intro', '')), p_key, me)
      on conflict (company_id, save_key) do nothing returning * into b;
    if b.id is null then select * into b from portal.spec_boards x where x.company_id = p_company and x.save_key = p_key; return query select b.id, b.version; return; end if;
    perform portal_private.audit('board.created', p_company, b.id);
  else
    select * into b from portal.spec_boards x where x.id = p_board and x.company_id = p_company and x.archived_at is null for update;
    if b.id is null then perform portal_private.deny(); end if;
    if b.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'A colleague changed this board since you opened it. Your changes were not saved. Review the latest version, then make them again.'; end if;
    update portal.spec_boards x set name = btrim(p_doc ->> 'name'), client_name = btrim(coalesce(p_doc ->> 'client', '')), intro = btrim(coalesce(p_doc ->> 'intro', '')), version = x.version + 1, updated_at = now() where x.id = b.id returning * into b;
    delete from portal.spec_rooms x where x.board_id = b.id;
    perform portal_private.audit('board.saved', p_company, b.id, jsonb_build_object('version', b.version));
  end if;
  for r, rn in select value, ordinality from jsonb_array_elements(p_doc -> 'rooms') with ordinality loop
    insert into portal.spec_rooms (board_id, position, name) values (b.id, rn, btrim(r ->> 'name')) returning id into rid;
    if jsonb_typeof(r -> 'lines') is distinct from 'array' or jsonb_array_length(r -> 'lines') > 200 then raise sqlstate 'PT422' using message = 'A room can hold up to 200 lines.'; end if;
    for l, ln in select value, ordinality from jsonb_array_elements(r -> 'lines') with ordinality loop
      i := portal_private.clean_items(jsonb_build_array(l)) -> 0;
      insert into portal.spec_lines (board_id, room_id, position, ref, product_id, spec, cfg, qty, choice, note, memo)
        values (b.id, rid, ln, btrim(coalesce(l ->> 'ref', '')), i ->> 'id', i -> 'cfg' ->> 'spec', portal_private.design_cfg(l), (i ->> 'qty')::integer, coalesce(l ->> 'choice', 'selected'), btrim(i ->> 'note'), btrim(coalesce(l ->> 'memo', '')));
    end loop;
  end loop;
  return query select b.id, b.version;
end $$;
create function portal.archive_spec_board(p_board uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  perform portal_private.require_uid();
  update portal.spec_boards set archived_at = now() where id = p_board and archived_at is null and portal_private.is_trade(company_id, 'design') returning company_id into c;
  if c is null then perform portal_private.deny(); end if;
  perform portal_private.audit('board.removed', c, p_board);
end $$;

create function portal.save_comparison(p_company uuid, p_name text, p_note text, p_entries jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; e jsonb; clean jsonb := '[]';
begin
  perform portal_private.require_trade(p_company, 'design');
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) not between 2 and 4 then raise sqlstate 'PT422' using message = 'Compare between two and four products.'; end if;
  for e in select value from jsonb_array_elements(p_entries) loop
    clean := clean || jsonb_build_array(jsonb_build_object('product', portal_private.clean_items(jsonb_build_array(e || '{"qty": 1}')) -> 0 ->> 'id', 'label', left(coalesce(e ->> 'label', ''), 160), 'cfg', portal_private.design_cfg(e || '{"qty": 1}')));
  end loop;
  insert into portal.comparisons (company_id, name, note, entries) values (p_company, btrim(p_name), btrim(coalesce(p_note, '')), clean) returning id into v;
  return v;
end $$;
create function portal.delete_comparison(p_comparison uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  delete from portal.comparisons where id = p_comparison and portal_private.is_trade(company_id, 'design');
  if not found then perform portal_private.deny(); end if;
end $$;

create function portal.ask_cal(p_company uuid, p_kind text, p_board uuid, p_ship_to text, p_needed_by date, p_message text, p_items jsonb, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_trade(p_company, 'design'); d portal.design_requests; label text := '';
begin
  if p_board is not null then
    select name into label from portal.spec_boards where id = p_board and company_id = p_company;
    if label is null then perform portal_private.deny(); end if;
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 40 then raise sqlstate 'PT422' using message = 'Say what you need for at least one product, and at most 40.'; end if;
  if p_kind = 'sample' and btrim(coalesce(p_ship_to, '')) = '' then raise sqlstate 'PT422' using message = 'Add the address for the samples.'; end if;
  if p_needed_by < current_date then raise sqlstate 'PT422' using message = 'The date you need them by has passed.'; end if;
  insert into portal.design_requests (company_id, kind, board_id, project_label, company_name, requested_by, requester_name, requester_email, ship_to, needed_by, request_key)
    values (p_company, p_kind, p_board, label, (select name from portal.companies where id = p_company), me, portal_private.my_name(), (select email from auth.users where id = me),
      case when p_kind = 'sample' then btrim(p_ship_to) else '' end, p_needed_by, p_key)
    on conflict (company_id, request_key) do nothing returning * into d;
  if d.id is null then return (select id from portal.design_requests where company_id = p_company and request_key = p_key); end if;
  insert into portal.design_request_items (request_id, line_no, product_id, label, spec, what)
    select d.id, n, i ->> 'id', left(coalesce(i ->> 'label', ''), 300), i ->> 'spec', btrim(i ->> 'what') from jsonb_array_elements(p_items) with ordinality t(i, n);
  insert into portal.design_request_events (request_id, author_name, from_staff, status, body) values (d.id, d.requester_name, false, 'requested', btrim(coalesce(p_message, '')));
  insert into portal.design_request_work (request_id) values (d.id);
  perform portal_private.audit('design.requested', p_company, d.id, jsonb_build_object('number', d.number, 'kind', p_kind));
  return d.id;
end $$;

-- One entry in the shared history. The studio can write and cancel; the rep who has it moves it along. Taking it assigns it.
create function portal.answer_design_request(p_request uuid, p_status text, p_body text, p_expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); d portal.design_requests; w portal.design_request_work; staff boolean; t text := btrim(coalesce(p_body, ''));
begin
  select * into d from portal.design_requests where id = p_request for update;
  if d.id is null then perform portal_private.deny(); end if;
  staff := not portal_private.is_trade(d.company_id, 'design');
  if staff and not portal_private.rep_can_read_design(d.id) then perform portal_private.deny(); end if;
  if p_status is not null and p_status = d.status then p_status := null; end if;
  if p_status is null and t = '' then raise sqlstate 'PT422' using message = 'Write a message or choose a new status.'; end if;
  if d.status in ('done', 'declined', 'cancelled') then raise sqlstate 'PT409' using message = 'This request is closed. Start a new one if you need more.'; end if;
  if p_status is not null then
    if d.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This request changed since you opened it. Review it, then try again.'; end if;
    if not staff and (p_status <> 'cancelled' or d.status not in ('requested', 'in_progress')) then raise sqlstate 'PT409' using message = 'This can no longer be cancelled here. Send a message to your rep.'; end if;
    if staff and p_status not in ('in_progress', 'sent', 'done', 'declined') then raise sqlstate 'PT422' using message = 'Choose a status.'; end if;
    if p_status = 'sent' and d.kind <> 'sample' then raise sqlstate 'PT422' using message = 'Only samples are shipped.'; end if;
    if staff and p_status in ('sent', 'declined') and t = '' then raise sqlstate 'PT422' using message = 'Tell the studio what was sent and how, or why it is not available.'; end if;
    if staff and p_status = 'done' and d.kind = 'file' and t = '' then raise sqlstate 'PT422' using message = 'Tell the studio where to find the file.'; end if;
  end if;
  if staff then
    select * into w from portal.design_request_work where request_id = d.id for update;
    if w.assigned_to is not null and w.assigned_to <> me then perform portal_private.deny(); end if;
    update portal.design_request_work set assigned_to = me where request_id = d.id;
    if p_status is null and d.status = 'requested' then p_status := 'in_progress'; end if;
  end if;
  insert into portal.design_request_events (request_id, author_name, from_staff, status, body) values (d.id, portal_private.my_name(), staff, p_status, t);
  update portal.design_requests set status = coalesce(p_status, status), version = version + (p_status is not null)::integer, updated_at = now() where id = d.id;
  if p_status is not null then perform portal_private.audit('design.' || p_status, d.company_id, d.id, jsonb_build_object('number', d.number)); end if;
end $$;
-- when someone stops being a rep, their open sample and file requests go back to the queue
create function portal_private.release_design_work() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'rep' then
    update portal.design_requests set status = 'requested', version = version + 1 where status = 'in_progress' and id in (select request_id from portal.design_request_work where assigned_to = old.user_id);
    update portal.design_request_work set assigned_to = null where assigned_to = old.user_id;
  end if;
  return old;
end $$;
create trigger release_design_work after delete on portal.staff_roles for each row execute function portal_private.release_design_work();

-- Ends designer or dealer access at once. Their work is kept, out of reach, in case access is approved again.
create function portal.end_trade_access(p_company uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); k portal.company_kind;
begin
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if portal_private.is_member(p_company) then raise sqlstate 'PT403' using message = 'You cannot change your own company.'; end if;
  select kind into k from portal.companies where id = p_company for update;
  if k is null or k = 'client' then raise sqlstate 'PT409' using message = 'This company has no trade access.'; end if;
  update portal.companies set kind = 'client' where id = p_company;
  update portal.trade_applications set status = 'ended', reviewed_by = me, reviewed_at = now(), review_note = nullif(btrim(coalesce(p_note, '')), '') where company_id = p_company and status = 'approved';
  perform portal_private.audit('trade.ended', p_company, p_company, jsonb_build_object('kind', k));
end $$;

revoke all on all functions in schema portal, portal_private from public, anon;
grant execute on function portal.is_instance(text) to anon;
grant execute on all functions in schema portal to authenticated;
grant execute on function portal_private.is_trade(uuid, portal.company_kind), portal_private.can_read_design(uuid), portal_private.rep_can_read_design(uuid) to authenticated;
