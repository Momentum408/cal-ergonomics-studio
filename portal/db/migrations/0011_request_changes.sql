-- A request follows its project. When someone in the client's company saves a change, the open request shows it to the
-- rep at once, with what changed. What was already proposed, approved or ordered keeps the exact lines it was priced for.

alter table portal.quote_requests
  add column items_revision integer not null default 1,
  add column proposal_outdated boolean not null default false; -- the products or quantities differ from the current proposal
-- One set of lines for each revision. A proposal keeps pointing at the set it priced.
alter table portal.request_items add column revision integer not null default 1;
alter table portal.request_items drop constraint request_items_request_id_line_no_key;
alter table portal.request_items add unique (request_id, revision, line_no);

create table portal.request_changes (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references portal.quote_requests on delete cascade,
  revision integer not null,
  author_id uuid not null references auth.users,
  author_name text not null,
  lines jsonb not null, -- [{product, title, spec, space, was, now}]; empty when only notes, areas or order changed
  created_at timestamptz not null default now(),
  unique (request_id, revision)
);
alter table portal.request_changes enable row level security;
revoke all on portal.request_changes from public, anon, authenticated;
grant select (id, request_id, revision, author_name, lines, created_at) on portal.request_changes to authenticated;
create policy read on portal.request_changes for select to authenticated using (portal_private.client_can_read(request_id) or portal_private.staff_can_read(request_id));

-- the same product with the same options, whichever room it is in
create function portal_private.price_key(p_product text, p_spec text, p_cfg jsonb) returns text
language sql immutable set search_path = '' as $$ select md5(jsonb_build_array(p_product, p_spec, p_cfg -> 'opts')::text) $$;

create function portal_private.sync_request(p_project uuid, p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare p portal.projects; q portal.quote_requests; rid uuid; n integer; diff jsonb; same boolean; d uuid; carried jsonb;
begin
  select * into p from portal.projects where id = p_project;
  select id into rid from portal.quote_requests where project_id = p.id and status <> 'closed';
  if rid is null then return; end if;
  -- the same order as the rep's own actions, so the two can meet without a deadlock
  perform 1 from portal.opportunities where request_id = rid for update;
  select id into d from portal.proposals where request_id = rid and status = 'draft' for update;
  select * into q from portal.quote_requests where id = rid for update;
  if q.status = 'closed' or q.project_version >= p.version then return; end if;

  select (select string_agg(jsonb_build_array(product_id, spec, cfg -> 'opts', space, zone, qty, note)::text, ',' order by line_no) from portal.request_items where request_id = q.id and revision = q.items_revision)
    is not distinct from (select string_agg(jsonb_build_array(product_id, spec, cfg -> 'opts', space, zone, qty, note)::text, ',' order by line_no) from portal.project_items where project_id = p.id) into same;
  if same then update portal.quote_requests set project_version = p.version, project_name = p.name where id = q.id; return; end if;

  with a as (select portal_private.price_key(product_id, spec, cfg) k, space, min(product_id) product, min(cfg ->> 'title') title, min(spec) spec, sum(qty) qty, min(line_no) n
      from portal.request_items where request_id = q.id and revision = q.items_revision group by 1, 2),
    b as (select portal_private.price_key(product_id, spec, cfg) k, space, min(product_id) product, min(cfg ->> 'title') title, min(spec) spec, sum(qty) qty, min(line_no) n
      from portal.project_items where project_id = p.id group by 1, 2)
  select coalesce(jsonb_agg(jsonb_build_object('product', coalesce(b.product, a.product), 'title', coalesce(b.title, a.title), 'spec', coalesce(b.spec, a.spec), 'space', space, 'was', a.qty, 'now', b.qty) order by coalesce(b.n, a.n)), '[]')
    into diff from a full join b using (k, space) where a.qty is distinct from b.qty;

  n := q.items_revision + 1;
  insert into portal.request_items (request_id, revision, line_no, product_id, space, zone, qty, note, spec, unit_list, cfg)
    select q.id, n, line_no, product_id, space, zone, qty, note, spec, unit_list, cfg from portal.project_items where project_id = p.id;
  insert into portal.request_changes (request_id, revision, author_id, author_name, lines)
    values (q.id, n, p_actor, coalesce((select full_name from portal.profiles where id = p_actor), 'Cal Ergonomics user'), diff);

  -- a draft moves to the new lines and keeps the price of every product that is still there
  if d is not null then
    with old as (select i.space, i.line_no, portal_private.price_key(i.product_id, i.spec, i.cfg) k, x.unit_net, x.note from portal.proposal_items x join portal.request_items i on i.id = x.request_item_id where x.proposal_id = d)
    select jsonb_agg(jsonb_build_object('item', i.id, 'unit_net', o.unit_net, 'note', coalesce(o.note, ''))) into carried from portal.request_items i
      left join lateral (select old.unit_net, old.note from old where old.k = portal_private.price_key(i.product_id, i.spec, i.cfg) order by old.space = i.space desc, abs(old.line_no - i.line_no) limit 1) o on true
      where i.request_id = q.id and i.revision = n;
    delete from portal.proposal_items where proposal_id = d;
    insert into portal.proposal_items (proposal_id, request_id, request_item_id, unit_net, note)
      select d, q.id, (c ->> 'item')::uuid, (c ->> 'unit_net')::numeric, c ->> 'note' from jsonb_array_elements(carried) c;
    update portal.proposals set version = version + 1, updated_at = now() where id = d;
  end if;

  -- room, note or order alone does not outdate a price; products, options and quantities do
  update portal.quote_requests set items_revision = n, project_version = p.version, project_name = p.name, updated_at = now(),
    proposal_outdated = exists (select 1 from portal.proposals where request_id = q.id and status = 'sent') and exists (
      select 1 from (select portal_private.price_key(i.product_id, i.spec, i.cfg) k, sum(i.qty) qty from portal.proposals s join portal.proposal_items x on x.proposal_id = s.id join portal.request_items i on i.id = x.request_item_id where s.request_id = q.id and s.status = 'sent' group by 1) a
      full join (select portal_private.price_key(product_id, spec, cfg) k, sum(qty) qty from portal.project_items where project_id = p.id group by 1) b using (k) where a.qty is distinct from b.qty)
    where id = q.id;
  -- older sets that no proposal points at are not needed again
  delete from portal.request_items i where i.request_id = q.id and i.revision < n - 1 and not exists (select 1 from portal.proposal_items x where x.request_item_id = i.id);
  perform portal_private.audit('request.changed', q.company_id, q.id, jsonb_build_object('number', q.number, 'version', p.version));
end $$;

create or replace function portal.save_board(p_company uuid, p_project uuid, p_name text, p_items jsonb, p_expected_version integer, p_save_key uuid)
returns portal.save_result language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); p portal.projects; items jsonb; h text; nm text := btrim(coalesce(p_name, ''));
begin
  if not portal_private.is_member(p_company) then perform portal_private.deny(); end if;
  if nm = '' then nm := 'Project board'; end if;
  if length(nm) > 120 then raise sqlstate 'PT422' using message = 'Project names can have up to 120 characters.'; end if;
  items := portal_private.clean_items(p_items);
  h := encode(sha256(convert_to(nm || items::text, 'UTF8')), 'hex');
  if p_project is null then
    if p_save_key is null then raise sqlstate 'PT422' using message = 'Missing save key.'; end if;
    insert into portal.projects (company_id, name, content_hash, save_key, created_by, updated_by)
      values (p_company, nm, h, p_save_key, me, me) on conflict (company_id, save_key) do nothing returning * into p;
    if p.id is null then -- the same save arrived twice (double click, retry): return the first one
      select * into p from portal.projects where company_id = p_company and save_key = p_save_key;
      return (p.id, p.version, false)::portal.save_result;
    end if;
    perform portal_private.audit('project.created', p_company, p.id);
  else
    select * into p from portal.projects where id = p_project and company_id = p_company for update;
    if p.id is null then perform portal_private.deny(); end if;
    if p.content_hash = h then return (p.id, p.version, false)::portal.save_result; end if;
    if p.version is distinct from p_expected_version then
      raise sqlstate 'PT409' using message = 'This project was changed on another device. Open the latest version before saving.';
    end if;
    update portal.projects set name = nm, content_hash = h, version = version + 1, updated_by = me, updated_at = now() where id = p.id returning * into p;
    delete from portal.project_items where project_id = p.id;
    perform portal_private.audit('project.saved', p_company, p.id, jsonb_build_object('version', p.version));
  end if;
  insert into portal.project_items (project_id, line_no, product_id, space, zone, qty, note, spec, unit_list, cfg)
    select p.id, n, i ->> 'id', i ->> 'space', i ->> 'zone', (i ->> 'qty')::integer, i ->> 'note',
      i -> 'cfg' ->> 'spec', (i -> 'cfg' ->> 'unit')::numeric, nullif(i -> 'cfg', 'null')
    from jsonb_array_elements(items) with ordinality as t(i, n);
  if p.version > 1 then perform portal_private.sync_request(p.id, me); end if;
  return (p.id, p.version, true)::portal.save_result;
end $$;

create or replace function portal.save_proposal(p_request uuid, p_intro text, p_valid_until date, p_lines jsonb, p_expected_version integer)
returns portal.proposal_result language plpgsql security definer set search_path = '' as $$
declare p portal.proposals; n integer;
begin
  perform portal_private.my_open_opportunity(p_request);
  select items_revision into n from portal.quote_requests where id = p_request;
  if jsonb_typeof(p_lines) = 'array' and exists (select 1 from jsonb_array_elements(p_lines) l join portal.request_items i on i.id::text = l ->> 'item' where i.request_id = p_request and i.revision <> n) then
    raise sqlstate 'PT409' using message = 'The client changed this request while you were pricing it. Check the new lines, then save.';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array'
     or (select count(distinct l ->> 'item') from jsonb_array_elements(p_lines) l) <> jsonb_array_length(p_lines)
     or (select array_agg(l ->> 'item' order by l ->> 'item') from jsonb_array_elements(p_lines) l)
        is distinct from (select array_agg(id::text order by id::text) from portal.request_items where request_id = p_request and revision = n) then
    raise sqlstate 'PT422' using message = 'A proposal must cover every requested line exactly once.';
  end if;
  select * into p from portal.proposals where request_id = p_request and status = 'draft' for update;
  if p.id is null then
    if p_expected_version is not null then raise sqlstate 'PT409' using message = 'This draft was already sent or replaced. Reload the request.'; end if;
    insert into portal.proposals (request_id, revision, intro, valid_until, created_by)
      values (p_request, (select coalesce(max(revision), 0) + 1 from portal.proposals where request_id = p_request), btrim(coalesce(p_intro, '')), p_valid_until, portal_private.uid())
      returning * into p;
  else
    if p.version is distinct from p_expected_version then raise sqlstate 'PT409' using message = 'This draft changed in another window. Reload before saving.'; end if;
    update portal.proposals set intro = btrim(coalesce(p_intro, '')), valid_until = p_valid_until, version = version + 1, updated_at = now() where id = p.id returning * into p;
    delete from portal.proposal_items where proposal_id = p.id;
  end if;
  insert into portal.proposal_items (proposal_id, request_id, request_item_id, unit_net, note)
    select p.id, p_request, (l ->> 'item')::uuid, (l ->> 'unit_net')::numeric, btrim(coalesce(l ->> 'note', '')) from jsonb_array_elements(p_lines) l;
  perform portal_private.audit('proposal.saved', (select company_id from portal.quote_requests where id = p_request), p.id, jsonb_build_object('revision', p.revision));
  return (p.id, p.version)::portal.proposal_result;
end $$;

create or replace function portal.send_proposal(p_proposal uuid, p_expected_version integer) returns void
language plpgsql security definer set search_path = '' as $$
declare p portal.proposals;
begin
  select * into p from portal.proposals where id = p_proposal;
  if p.id is null then perform portal_private.deny(); end if;
  perform portal_private.my_open_opportunity(p.request_id);
  select * into p from portal.proposals where id = p_proposal for update;
  if p.status = 'sent' then return; end if;
  if p.status <> 'draft' or p.version is distinct from p_expected_version then
    raise sqlstate 'PT409' using message = 'This draft changed since you opened it. Review it again before sending.';
  end if;
  if p.valid_until is not null and p.valid_until < current_date then raise sqlstate 'PT422' using message = 'The valid-until date has passed.'; end if;
  update portal.proposals set status = 'superseded' where request_id = p.request_id and status = 'sent';
  update portal.proposals set status = 'sent', sent_at = now(), updated_at = now() where id = p.id;
  update portal.opportunities set stage = 'proposal', updated_at = now() where request_id = p.request_id;
  update portal.quote_requests set status = 'proposal_ready', proposal_outdated = false, updated_at = now() where id = p.request_id;
  perform portal_private.audit('proposal.sent', (select company_id from portal.quote_requests where id = p.request_id), p.id, jsonb_build_object('revision', p.revision));
end $$;

create or replace function portal.decide_proposal(p_proposal uuid, p_decision text, p_po text, p_note text) returns void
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
    if q.proposal_outdated then raise sqlstate 'PT409' using message = 'This project changed after the proposal was sent. Your rep will send a new one.'; end if;
    if p.valid_until < portal_private.today() then raise sqlstate 'PT409' using message = 'This proposal has expired. Ask your rep to renew it.'; end if;
    if exists (select 1 from portal.proposal_items where proposal_id = p.id and unit_net is null) then raise sqlstate 'PT409' using message = 'Some lines have no price yet. Ask your rep to price them, then approve.'; end if;
  elsif p_decision = 'changes' and t = '' then raise sqlstate 'PT422' using message = 'Say what should change.'; end if;
  insert into portal.proposal_decisions (proposal_id, request_id, decision, po_number, note, decided_by, decided_name)
    values (p.id, q.id, p_decision, case when p_decision = 'approved' then btrim(coalesce(p_po, '')) else '' end, t, me, portal_private.my_name());
  update portal.quote_requests set updated_at = now() where id = q.id;
  perform portal_private.audit('proposal.' || p_decision, q.company_id, p.id, jsonb_build_object('revision', p.revision, 'number', q.number));
end $$;

-- requests that were already behind their project
do $$ declare x record; begin
  for x in select p.id, p.updated_by from portal.projects p join portal.quote_requests q on q.project_id = p.id where q.status <> 'closed' and q.project_version < p.version loop
    perform portal_private.sync_request(x.id, x.updated_by);
  end loop;
end $$;

revoke all on all functions in schema portal, portal_private from public, anon;
grant execute on function portal.is_instance(text) to anon;
grant execute on all functions in schema portal to authenticated;
