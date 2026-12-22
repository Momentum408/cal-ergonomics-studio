-- What each side needs to know next: when and where a project is needed, the client's answer to a proposal, a rep's own
-- follow-ups, handing work to a colleague, and what a person has already looked at. Everything the dashboards show comes
-- from these records and the ones before them.

-- ---------- when and where ----------
alter table portal.quote_requests
  add column needed_by date,
  add column deliver_to text not null default '' check (length(deliver_to) <= 400),
  add column delivery text not null default '' check (delivery in ('', 'dock', 'inside', 'installed'));

drop function portal.submit_quote_request(uuid, integer, text, uuid);
create function portal.submit_quote_request(p_project uuid, p_expected_version integer, p_message text, p_key uuid, p_needed_by date default null, p_deliver_to text default '', p_delivery text default '')
returns portal.submit_result language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); p portal.projects; q portal.quote_requests;
begin
  select * into p from portal.projects where id = p_project and portal_private.is_member(company_id) for update;
  if p.id is null then perform portal_private.deny(); end if;
  select * into q from portal.quote_requests where project_id = p.id and (project_version = p.version or request_key = p_key) limit 1;
  if q.id is not null then return (q.id, q.number, false)::portal.submit_result; end if;
  if p.version is distinct from p_expected_version then
    raise sqlstate 'PT409' using message = 'This project changed since you opened it. Review the latest version, then submit.';
  end if;
  if exists (select 1 from portal.quote_requests where project_id = p.id and status <> 'closed') then
    raise sqlstate 'PT409' using message = 'This project already has an open request. Message your rep there about changes.';
  end if;
  if p_needed_by < portal_private.today() then raise sqlstate 'PT422' using message = 'The date you need it by has passed.'; end if;
  insert into portal.quote_requests (company_id, project_id, project_version, project_name, company_name, requested_by, requester_name, requester_email, message, request_key, needed_by, deliver_to, delivery)
    values (p.company_id, p.id, p.version, p.name, (select name from portal.companies where id = p.company_id), me, portal_private.my_name(),
      (select email from auth.users where id = me), btrim(coalesce(p_message, '')), p_key, p_needed_by, btrim(coalesce(p_deliver_to, '')), coalesce(p_delivery, '')) returning * into q;
  insert into portal.request_items (request_id, line_no, product_id, space, zone, qty, note, spec, unit_list, cfg)
    select q.id, line_no, product_id, space, zone, qty, note, spec, unit_list, cfg from portal.project_items where project_id = p.id;
  insert into portal.opportunities (request_id) values (q.id);
  perform portal_private.audit('request.submitted', p.company_id, q.id, jsonb_build_object('number', q.number, 'version', p.version));
  return (q.id, q.number, true)::portal.submit_result;
end $$;

-- ---------- the client's answer ----------
-- Every answer is kept. The newest one on the current proposal counts. An approval is final for that revision.
create table portal.proposal_decisions (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null,
  request_id uuid not null,
  decision text not null check (decision in ('approved', 'changes', 'declined')),
  po_number text not null default '' check (length(po_number) <= 60),
  note text not null default '' check (length(note) <= 2000),
  decided_by uuid not null references auth.users,
  decided_name text not null,
  decided_at timestamptz not null default clock_timestamp(),
  foreign key (proposal_id, request_id) references portal.proposals (id, request_id) on delete cascade,
  check (po_number = '' or decision = 'approved')
);
create index on portal.proposal_decisions (request_id, decided_at);
create unique index one_approval_per_proposal on portal.proposal_decisions (proposal_id) where decision = 'approved';

create function portal.decide_proposal(p_proposal uuid, p_decision text, p_po text, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); p portal.proposals; q portal.quote_requests; t text := btrim(coalesce(p_note, ''));
begin
  select * into p from portal.proposals where id = p_proposal;
  select * into q from portal.quote_requests where id = p.request_id and portal_private.is_member(company_id);
  if q.id is null or p.status = 'draft' then perform portal_private.deny(); end if;
  if exists (select 1 from portal.staff_roles where user_id = me) then raise sqlstate 'PT403' using message = 'Someone on the Cal team cannot answer a Cal proposal.'; end if;
  -- the same order as sending a revision, so the two can meet without a deadlock
  select * into p from portal.proposals where id = p_proposal for update;
  select * into q from portal.quote_requests where id = p.request_id for update;
  if q.status = 'closed' then raise sqlstate 'PT409' using message = 'This request is closed.'; end if;
  if p.status <> 'sent' then raise sqlstate 'PT409' using message = 'A newer proposal has replaced this one. Review the latest, then answer.'; end if;
  if p_decision is null or p_decision not in ('approved', 'changes', 'declined') then raise sqlstate 'PT422' using message = 'Choose an answer.'; end if;
  if exists (select 1 from portal.proposal_decisions where proposal_id = p.id and decision = 'approved') then
    if p_decision = 'approved' then return; end if;
    raise sqlstate 'PT409' using message = 'This proposal is already approved. Message your rep to change it.';
  end if;
  if p_decision = 'approved' then
    if p.valid_until < portal_private.today() then raise sqlstate 'PT409' using message = 'This proposal has expired. Ask your rep to renew it.'; end if;
    if exists (select 1 from portal.proposal_items where proposal_id = p.id and unit_net is null) then raise sqlstate 'PT409' using message = 'Some lines have no price yet. Ask your rep to price them, then approve.'; end if;
  elsif p_decision = 'changes' and t = '' then raise sqlstate 'PT422' using message = 'Say what should change.'; end if;
  insert into portal.proposal_decisions (proposal_id, request_id, decision, po_number, note, decided_by, decided_name)
    values (p.id, q.id, p_decision, case when p_decision = 'approved' then btrim(coalesce(p_po, '')) else '' end, t, me, portal_private.my_name());
  update portal.quote_requests set updated_at = now() where id = q.id;
  perform portal_private.audit('proposal.' || p_decision, q.company_id, p.id, jsonb_build_object('revision', p.revision, 'number', q.number));
end $$;

-- ---------- the rep's day ----------
alter table portal.opportunities
  add column first_claimed_at timestamptz,
  add column follow_up_on date,
  add column follow_up_note text not null default '' check (length(follow_up_note) <= 300);
update portal.opportunities set first_claimed_at = assigned_at;

create or replace function portal.claim_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); o portal.opportunities;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into o from portal.opportunities where request_id = p_request for update;
  if o.request_id is null then perform portal_private.deny(); end if;
  if o.assigned_to = me then return; end if;
  if o.assigned_to is not null then raise sqlstate 'PT409' using message = 'Another rep already took this request.'; end if;
  if o.stage in ('won', 'lost') then raise sqlstate 'PT409' using message = 'This opportunity is closed.'; end if;
  update portal.opportunities set stage = case when stage = 'new' then 'assigned' else stage end, assigned_to = me, assigned_at = now(), first_claimed_at = coalesce(first_claimed_at, now()), updated_at = now() where request_id = p_request;
  update portal.quote_requests set status = 'in_review', updated_at = now() where id = p_request and status = 'submitted';
  perform portal_private.audit('request.claimed', (select company_id from portal.quote_requests where id = p_request), p_request);
end $$;

create function portal.set_follow_up(p_request uuid, p_on date, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal_private.my_open_opportunity(p_request);
  if p_on < portal_private.today() then raise sqlstate 'PT422' using message = 'Choose today or a later day.'; end if;
  update portal.opportunities set follow_up_on = p_on, follow_up_note = case when p_on is null then '' else btrim(coalesce(p_note, '')) end, updated_at = now() where request_id = p_request;
end $$;

-- Who a rep can hand work to. Names only.
create function portal.rep_colleagues() returns table (user_id uuid, full_name text)
language sql stable security definer set search_path = '' as $$
  select r.user_id, coalesce(p.full_name, 'Name not set') from portal.staff_roles r left join portal.profiles p on p.id = r.user_id
  where r.role = 'rep' and r.user_id <> portal_private.uid() and portal_private.is_staff('rep') order by 2
$$;
-- To a colleague, or back to the queue when p_to is null. The reason stays with the Cal team.
create function portal.hand_over_request(p_request uuid, p_to uuid, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); o portal.opportunities; t text := btrim(coalesce(p_note, '')); c uuid;
begin
  o := portal_private.my_open_opportunity(p_request);
  select company_id into c from portal.quote_requests where id = p_request;
  if p_to = me then raise sqlstate 'PT422' using message = 'You already have this request.'; end if;
  if p_to is not null and not exists (select 1 from portal.staff_roles where user_id = p_to and role = 'rep') then raise sqlstate 'PT422' using message = 'Choose someone with the rep role.'; end if;
  if p_to is not null and exists (select 1 from portal.memberships where company_id = c and user_id = p_to) then raise sqlstate 'PT403' using message = 'Someone in the client’s company cannot be its rep.'; end if;
  if t = '' then raise sqlstate 'PT422' using message = 'Say where things stand, so the next rep can pick it up.'; end if;
  insert into portal.internal_notes (request_id, author_id, author_name, body) values (p_request, me, portal_private.my_name(), 'Handed over. ' || t);
  update portal.opportunities set assigned_to = p_to, assigned_at = case when p_to is null then null else now() end,
    stage = case when p_to is null and stage = 'assigned' then 'new' else stage end, updated_at = now() where request_id = p_request;
  if p_to is null then update portal.quote_requests set status = 'submitted', updated_at = now() where id = p_request and status = 'in_review'; end if;
  perform portal_private.audit('request.handed_over', c, p_request, jsonb_build_object('to', case when p_to is null then 'queue' else 'rep' end));
end $$;
-- The name of the rep on each of my company's requests: nothing else about the Cal side.
create function portal.my_reps() returns table (request_id uuid, rep_name text)
language sql stable security definer set search_path = '' as $$
  select o.request_id, coalesce(p.full_name, 'Cal Ergonomics') from portal.opportunities o join portal.quote_requests q on q.id = o.request_id left join portal.profiles p on p.id = o.assigned_to
  where o.assigned_to is not null and portal_private.is_member(q.company_id)
$$;

-- ---------- already looked at ----------
create table portal.record_seen (
  user_id uuid not null references auth.users on delete cascade,
  record_id uuid not null,
  seen_at timestamptz not null default now(),
  primary key (user_id, record_id)
);
create function portal.mark_seen(p_record uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not (portal_private.client_can_read(p_record) or portal_private.staff_can_read(p_record) or portal_private.can_read_design(p_record) or portal_private.message_can_read(p_record)) then perform portal_private.deny(); end if;
  insert into portal.record_seen (user_id, record_id) values (me, p_record) on conflict (user_id, record_id) do update set seen_at = now();
end $$;

do $$ declare t text; begin
  foreach t in array array['proposal_decisions', 'record_seen'] loop
    execute format('alter table portal.%I enable row level security', t);
    execute format('revoke all on portal.%I from public, anon, authenticated', t);
    execute format('grant select on portal.%I to authenticated', t);
  end loop;
end $$;
create policy read on portal.proposal_decisions for select to authenticated using (portal_private.client_can_read(request_id) or portal_private.staff_can_read(request_id));
create policy read on portal.record_seen for select to authenticated using (user_id = portal_private.uid());

revoke all on all functions in schema portal, portal_private from public, anon;
grant execute on function portal.is_instance(text) to anon;
grant execute on all functions in schema portal to authenticated;
