-- Loans of demo products, and warranty or service claims, for every company and answered by the Cal team.
-- Also the manufacturer codes a dealer's own ordering software expects in an order file.
create table portal.service_requests (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity (start with 9001) unique,
  company_id uuid not null references portal.companies on delete cascade,
  kind text not null check (kind in ('loan', 'claim')),
  company_name text not null,
  requested_by uuid not null references auth.users,
  requester_name text not null,
  requester_email text not null,
  product_id text not null check (product_id ~ '^[a-z0-9][a-z0-9-]{0,80}$'),
  label text not null default '' check (length(label) <= 300),
  spec text check (length(spec) <= 600),
  qty integer not null check (qty between 1 and 999),
  details text not null check (length(btrim(details)) between 1 and 4000),
  location text not null check (length(btrim(location)) between 1 and 600),
  needed_by date,                                                     -- loan: when it should arrive
  order_ref text not null default '' check (length(order_ref) <= 120), -- claim: purchase order, or where it was bought
  unsafe boolean not null default false,                              -- claim: someone could be hurt
  due_on date,                                                        -- loan: back by; claim: visit or part
  status text not null default 'requested' check (status in ('requested', 'in_progress', 'out', 'done', 'declined', 'cancelled')),
  version integer not null default 1,
  request_key uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, request_key)
);
create index on portal.service_requests (company_id, created_at);
create table portal.service_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.service_requests on delete cascade,
  author_name text not null,
  from_staff boolean not null,
  status text,
  due_on date,
  body text not null default '' check (length(body) <= 4000),
  created_at timestamptz not null default clock_timestamp()
);
create index on portal.service_events (request_id, created_at);
create table portal.service_work ( -- who on the Cal team has it: staff only
  request_id uuid primary key references portal.service_requests on delete cascade,
  assigned_to uuid references auth.users
);
create table portal.dealer_settings (
  company_id uuid primary key references portal.companies on delete cascade,
  maker_codes jsonb not null default '{}'
);

-- An approval says yes. An order exists only once the rep has placed it with the makers and recorded it here.
create table portal.orders (
  request_id uuid primary key references portal.quote_requests on delete cascade,
  proposal_id uuid not null references portal.proposals,
  reference text not null check (length(btrim(reference)) between 1 and 120),
  placed_on date not null,
  expected_on date,
  delivered_on date,
  note text not null default '' check (length(note) <= 1000), -- the client reads this
  recorded_name text not null,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  check (expected_on >= placed_on), check (delivered_on >= placed_on)
);

create function portal_private.rep_can_read_service(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.is_staff('rep') and exists (select 1 from portal.service_work w where w.request_id = p_request and (w.assigned_to is null or w.assigned_to = portal_private.uid()))
$$;
create function portal_private.can_read_service(p_request uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal_private.rep_can_read_service(p_request) or exists (select 1 from portal.service_requests s where s.id = p_request and portal_private.is_member(s.company_id))
$$;

do $$ declare t text; begin
  foreach t in array array['orders', 'service_requests', 'service_events', 'service_work', 'dealer_settings'] loop
    execute format('alter table portal.%I enable row level security', t);
    execute format('revoke all on portal.%I from public, anon, authenticated', t);
    execute format('grant select on portal.%I to authenticated', t);
  end loop;
end $$;
create policy read on portal.orders for select to authenticated using (portal_private.client_can_read(request_id) or portal_private.staff_can_read(request_id));
create policy read on portal.service_requests for select to authenticated using (portal_private.can_read_service(id));
create policy read on portal.service_events for select to authenticated using (portal_private.can_read_service(request_id));
create policy read on portal.service_work for select to authenticated using (portal_private.rep_can_read_service(request_id));
create policy read on portal.dealer_settings for select to authenticated using (portal_private.is_trade(company_id, 'dealer'));

create function portal.ask_service(p_company uuid, p_kind text, p_product text, p_label text, p_spec text, p_qty integer, p_details text, p_location text, p_needed_by date, p_order_ref text, p_unsafe boolean, p_key uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); s portal.service_requests;
begin
  if not portal_private.is_member(p_company) then perform portal_private.deny(); end if;
  perform 1 from portal.companies where id = p_company for update; -- one at a time per company, so a double click finds the first
  select * into s from portal.service_requests where company_id = p_company and request_key = p_key;
  if s.id is not null then return s.id; end if;
  if p_kind is null or p_kind not in ('loan', 'claim') then raise sqlstate 'PT422' using message = 'Choose a loan or a claim.'; end if;
  if btrim(coalesce(p_details, '')) = '' then raise sqlstate 'PT422' using message = case when p_kind = 'loan' then 'Say who will try it and what you want to find out.' else 'Describe what is wrong.' end; end if;
  if btrim(coalesce(p_location, '')) = '' then raise sqlstate 'PT422' using message = 'Say where it is, or where it should go.'; end if;
  if p_qty is null or p_qty not between 1 and 999 then raise sqlstate 'PT422' using message = 'Quantities must be whole numbers from 1 to 999.'; end if;
  if p_kind = 'loan' and p_needed_by < portal_private.today() then raise sqlstate 'PT422' using message = 'The date you need it by has passed.'; end if;
  if p_kind = 'claim' and btrim(coalesce(p_order_ref, '')) = '' then raise sqlstate 'PT422' using message = 'Add the order number, or where and when it was bought. The maker asks for it.'; end if;
  insert into portal.service_requests (company_id, kind, company_name, requested_by, requester_name, requester_email, product_id, label, spec, qty, details, location, needed_by, order_ref, unsafe, request_key)
    values (p_company, p_kind, (select name from portal.companies where id = p_company), me, portal_private.my_name(), (select email from auth.users where id = me), p_product, btrim(coalesce(p_label, '')), nullif(btrim(coalesce(p_spec, '')), ''), p_qty,
      btrim(p_details), btrim(p_location), case when p_kind = 'loan' then p_needed_by end, case when p_kind = 'claim' then btrim(p_order_ref) else '' end, p_kind = 'claim' and coalesce(p_unsafe, false), p_key) returning * into s;
  insert into portal.service_work (request_id) values (s.id);
  insert into portal.service_events (request_id, author_name, from_staff, status) values (s.id, portal_private.my_name(), false, 'requested');
  perform portal_private.audit('service.requested', p_company, s.id, jsonb_build_object('number', s.number, 'kind', s.kind));
  return s.id;
end $$;

create function portal.answer_service(p_request uuid, p_status text, p_due_on date, p_body text, p_expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); s portal.service_requests; w portal.service_work; staff boolean; t text := btrim(coalesce(p_body, ''));
begin
  select * into s from portal.service_requests where id = p_request for update;
  if s.id is null then perform portal_private.deny(); end if;
  staff := not portal_private.is_member(s.company_id);
  if staff and not portal_private.rep_can_read_service(s.id) then perform portal_private.deny(); end if;
  if not staff then p_due_on := null; end if;
  if p_status = s.status then p_status := null; end if;
  if p_due_on = s.due_on then p_due_on := null; end if;
  if p_status is null and p_due_on is null and t = '' then raise sqlstate 'PT422' using message = 'Write a message, or change the status or date.'; end if;
  if s.status in ('done', 'declined', 'cancelled') then raise sqlstate 'PT409' using message = 'This request is closed. Start a new one if you need more.'; end if;
  if p_status is not null or p_due_on is not null then
    if s.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This request changed since you opened it. Review it, then try again.'; end if;
    if not staff and (p_status <> 'cancelled' or s.status not in ('requested', 'in_progress')) then raise sqlstate 'PT409' using message = 'This can no longer be cancelled here. Send a message to your rep.'; end if;
    if staff and p_status not in ('in_progress', 'out', 'done', 'declined') then raise sqlstate 'PT422' using message = 'Choose a status.'; end if;
    if p_due_on < portal_private.today() then raise sqlstate 'PT422' using message = 'Choose today or a later day.'; end if;
    if p_status = 'out' and coalesce(p_due_on, s.due_on) is null then raise sqlstate 'PT422' using message = case when s.kind = 'loan' then 'Set the day the loan is due back.' else 'Set the day of the visit, or when the part arrives.' end; end if;
    if s.kind = 'loan' and p_status = 'done' and s.status <> 'out' then raise sqlstate 'PT409' using message = 'Only a loan that is out can be returned. Decline it if it will not go ahead.'; end if;
    if staff and (p_status = 'declined' or p_status = 'done' and s.kind = 'claim') and t = '' then raise sqlstate 'PT422' using message = 'Tell the company how this was settled.'; end if;
  end if;
  if staff then
    select * into w from portal.service_work where request_id = s.id for update;
    if w.assigned_to is not null and w.assigned_to <> me then perform portal_private.deny(); end if;
    update portal.service_work set assigned_to = me where request_id = s.id;
    if p_status is null and s.status = 'requested' then p_status := 'in_progress'; end if;
  end if;
  insert into portal.service_events (request_id, author_name, from_staff, status, due_on, body) values (s.id, portal_private.my_name(), staff, p_status, p_due_on, t);
  update portal.service_requests set status = coalesce(p_status, status), due_on = coalesce(p_due_on, due_on), version = version + (p_status is not null or p_due_on is not null)::integer, updated_at = now() where id = s.id;
  if p_status is not null then perform portal_private.audit('service.' || p_status, s.company_id, s.id, jsonb_build_object('number', s.number, 'kind', s.kind)); end if;
end $$;
-- when someone stops being a rep, their open requests go back to the queue, keeping their status and dates
create function portal_private.release_service_work() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'rep' then update portal.service_work w set assigned_to = null from portal.service_requests s where s.id = w.request_id and w.assigned_to = old.user_id and s.status not in ('done', 'declined', 'cancelled'); end if;
  return old;
end $$;
create trigger release_service_work after delete on portal.staff_roles for each row execute function portal_private.release_service_work();

create function portal.record_order(p_request uuid, p_reference text, p_placed_on date, p_expected_on date, p_delivered_on date, p_note text, p_expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); o portal.opportunities; r portal.orders; p uuid;
begin
  -- also after the opportunity is closed as won: deliveries come later
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into o from portal.opportunities where request_id = p_request for update;
  if o.request_id is null or o.assigned_to is distinct from me then perform portal_private.deny(); end if;
  if o.stage = 'lost' then raise sqlstate 'PT409' using message = 'This opportunity was lost.'; end if;
  select * into r from portal.orders where request_id = p_request;
  select x.id into p from portal.proposals x join portal.proposal_decisions d on d.proposal_id = x.id and d.decision = 'approved' where x.request_id = p_request order by x.revision desc limit 1;
  if p is null then raise sqlstate 'PT409' using message = 'The client has not approved a proposal yet.'; end if;
  if r.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This order changed since you opened it. Review it, then try again.'; end if;
  if btrim(coalesce(p_reference, '')) = '' then raise sqlstate 'PT422' using message = 'Add the order number the maker or dealer gave you.'; end if;
  if p_placed_on is null or p_placed_on > portal_private.today() then raise sqlstate 'PT422' using message = 'Add the day the order was placed. It cannot be in the future.'; end if;
  if p_expected_on < p_placed_on or p_delivered_on < p_placed_on then raise sqlstate 'PT422' using message = 'Delivery cannot come before the order.'; end if;
  if p_delivered_on > portal_private.today() then raise sqlstate 'PT422' using message = 'The delivery day cannot be in the future. Use the expected date.'; end if;
  insert into portal.orders (request_id, proposal_id, reference, placed_on, expected_on, delivered_on, note, recorded_name)
    values (p_request, p, btrim(p_reference), p_placed_on, p_expected_on, p_delivered_on, btrim(coalesce(p_note, '')), portal_private.my_name())
    on conflict (request_id) do update set proposal_id = p, reference = excluded.reference, placed_on = excluded.placed_on, expected_on = excluded.expected_on, delivered_on = excluded.delivered_on, note = excluded.note, recorded_name = excluded.recorded_name, version = portal.orders.version + 1, updated_at = now();
  perform portal_private.audit(case when p_delivered_on is not null then 'order.delivered' when r.request_id is null then 'order.placed' else 'order.updated' end, (select company_id from portal.quote_requests where id = p_request), p_request, jsonb_build_object('reference', btrim(p_reference)));
end $$;

create function portal.save_maker_codes(p_company uuid, p_codes jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.require_uid();
  if not portal_private.is_trade(p_company, 'dealer') then perform portal_private.deny(); end if;
  if jsonb_typeof(p_codes) is distinct from 'object' or pg_column_size(p_codes) > 8000 then raise sqlstate 'PT422' using message = 'Unreadable codes.'; end if;
  if exists (select 1 from jsonb_each_text(p_codes) where value !~ '^[A-Z0-9]{1,5}$' or length(key) > 120) then raise sqlstate 'PT422' using message = 'A manufacturer code is one to five letters or numbers.'; end if;
  insert into portal.dealer_settings values (p_company, p_codes) on conflict (company_id) do update set maker_codes = portal.dealer_settings.maker_codes || excluded.maker_codes;
end $$;

create or replace function portal.mark_seen(p_record uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not (portal_private.client_can_read(p_record) or portal_private.staff_can_read(p_record) or portal_private.can_read_design(p_record) or portal_private.message_can_read(p_record) or portal_private.can_read_service(p_record)) then perform portal_private.deny(); end if;
  insert into portal.record_seen (user_id, record_id) values (me, p_record) on conflict (user_id, record_id) do update set seen_at = now();
end $$;
create or replace function portal.access_mark(p_record uuid) returns text
language sql stable security definer set search_path = '' as $$
  select md5(concat_ws('|', me.id,
    (select string_agg(c.id || ':' || c.kind || ':' || m.role, ',' order by c.id) from portal.memberships m join portal.companies c on c.id = m.company_id where m.user_id = me.id),
    'staff', (select string_agg(r.role::text, ',' order by r.role) from portal.staff_roles r where r.user_id = me.id),
    'dealers', (select string_agg(a.company_id::text, ',' order by a.company_id) from portal.dealer_accounts a where a.rep_id = me.id),
    'record', case when portal_private.is_staff('rep') then concat((select o.assigned_to from portal.opportunities o where o.request_id = p_record), (select w.assigned_to from portal.design_request_work w where w.request_id = p_record), (select w.assigned_to from portal.service_work w where w.request_id = p_record)) end))
  from (select portal_private.uid() as id) me where me.id is not null
$$;

revoke all on all functions in schema portal, portal_private from public, anon;
grant execute on function portal.is_instance(text) to anon;
grant execute on all functions in schema portal to authenticated;
grant execute on function portal_private.rep_can_read_service(uuid), portal_private.can_read_service(uuid) to authenticated;
