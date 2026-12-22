-- The only ways to change anything. Each function checks the caller itself.

-- ---------- account and company ----------
create function portal.complete_profile(p_full_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  insert into portal.profiles (id, full_name) values (me, btrim(p_full_name))
  on conflict (id) do update set full_name = excluded.full_name;
end $$;

-- A new company is always a plain client company owned by its creator. Typing the name of an existing
-- company never joins it, and trade access only comes from review_trade_application.
create function portal.create_company(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); c uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('company:' || me, 0));
  if (select count(*) from portal.companies where created_by = me) >= 5 then
    raise sqlstate 'PT409' using message = 'You have reached the limit of companies for one account.';
  end if;
  insert into portal.companies (name, created_by) values (btrim(p_name), me) returning id into c;
  insert into portal.memberships (company_id, user_id, role) values (c, me, 'owner');
  perform portal_private.audit('company.created', c, c);
  return c;
end $$;

create function portal.invite_member(p_company uuid, p_email text, p_role portal.member_role default 'member') returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); v uuid; e text := lower(btrim(p_email));
begin
  if not portal_private.is_owner(p_company) then perform portal_private.deny(); end if;
  update portal.invites set revoked_at = now()
    where company_id = p_company and email = e and accepted_at is null and revoked_at is null;
  insert into portal.invites (company_id, email, role, invited_by) values (p_company, e, p_role, me) returning id into v;
  perform portal_private.audit('member.invited', p_company, v, jsonb_build_object('email', e, 'role', p_role));
  return v;
end $$;
create function portal.revoke_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  perform portal_private.require_uid();
  update portal.invites set revoked_at = now()
    where id = p_invite and accepted_at is null and revoked_at is null and portal_private.is_owner(company_id)
    returning company_id into c;
  if c is null then perform portal_private.deny(); end if;
  perform portal_private.audit('invite.revoked', c, p_invite);
end $$;
-- Invitations addressed to my own confirmed email.
create function portal.my_invites() returns table (id uuid, company_name text, role portal.member_role, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select i.id, c.name, i.role, i.expires_at from portal.invites i join portal.companies c on c.id = i.company_id
  where i.email = (select lower(u.email) from auth.users u where u.id = portal_private.uid())
    and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()
$$;
create function portal.accept_invite(p_invite uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); i portal.invites;
begin
  select * into i from portal.invites where id = p_invite and accepted_at is null and revoked_at is null and expires_at > now()
    and email = (select lower(u.email) from auth.users u where u.id = me) for update;
  if i.id is null then perform portal_private.deny(); end if;
  insert into portal.memberships (company_id, user_id, role) values (i.company_id, me, i.role) on conflict do nothing;
  update portal.invites set accepted_at = now() where id = i.id;
  perform portal_private.audit('member.joined', i.company_id, me);
  return i.company_id;
end $$;
create function portal.remove_member(p_company uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); r portal.member_role;
begin
  if not (portal_private.is_owner(p_company) or (p_user = me and portal_private.is_member(p_company))) then perform portal_private.deny(); end if;
  perform 1 from portal.companies where id = p_company for update;
  select role into r from portal.memberships where company_id = p_company and user_id = p_user;
  if r is null then perform portal_private.deny(); end if;
  if r = 'owner' and (select count(*) from portal.memberships where company_id = p_company and role = 'owner') = 1 then
    raise sqlstate 'PT409' using message = 'A company needs at least one owner.';
  end if;
  delete from portal.memberships where company_id = p_company and user_id = p_user;
  perform portal_private.audit('member.removed', p_company, p_user);
end $$;

create function portal.apply_for_trade(p_company uuid, p_kind portal.company_kind, p_details text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); v uuid;
begin
  if not portal_private.is_owner(p_company) then perform portal_private.deny(); end if;
  insert into portal.trade_applications (company_id, kind, details, requested_by) values (p_company, p_kind, btrim(p_details), me) returning id into v;
  perform portal_private.audit('trade.applied', p_company, v, jsonb_build_object('kind', p_kind));
  return v;
exception when unique_violation then
  raise sqlstate 'PT409' using message = 'An application is already waiting for review.';
end $$;

-- ---------- boards ----------

-- Rebuilds a board line from known fields only, with size and shape limits. Unknown keys are dropped.
create function portal_private.clean_cfg(c jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare o jsonb := '{}'; k text; lim integer; opt jsonb; opts jsonb := '[]'; v text;
begin
  if c is null or jsonb_typeof(c) = 'null' then return null; end if;
  if jsonb_typeof(c) <> 'object' or jsonb_typeof(c -> 'spec') is distinct from 'string' or btrim(c ->> 'spec') = '' then
    raise sqlstate 'PT422' using message = 'A configured product is missing its configuration reference.';
  end if;
  for k, lim in values ('spec', 600), ('title', 300), ('head', 600), ('pv', 200), ('at', 40) loop
    if c ? k and jsonb_typeof(c -> k) <> 'null' then
      if jsonb_typeof(c -> k) <> 'string' or length(c ->> k) > lim then raise sqlstate 'PT422' using message = 'A configured product has an unreadable ' || k || '.'; end if;
      o := o || jsonb_build_object(k, c ->> k);
    end if;
  end loop;
  if c ? 'unit' then
    if jsonb_typeof(c -> 'unit') = 'null' then o := o || '{"unit": null}';
    elsif jsonb_typeof(c -> 'unit') = 'number' and (c ->> 'unit')::numeric between 0 and 9999999 then o := o || jsonb_build_object('unit', c -> 'unit');
    else raise sqlstate 'PT422' using message = 'A configured product has an unreadable price.'; end if;
  end if;
  if c ? 'opts' then
    if jsonb_typeof(c -> 'opts') <> 'array' or jsonb_array_length(c -> 'opts') > 80 then raise sqlstate 'PT422' using message = 'A configured product has unreadable options.'; end if;
    for opt in select value from jsonb_array_elements(c -> 'opts') loop
      if jsonb_typeof(opt) <> 'array' or jsonb_array_length(opt) <> 2 or jsonb_typeof(opt -> 0) <> 'string' or jsonb_typeof(opt -> 1) <> 'string'
         or length(opt ->> 0) > 200 or length(opt ->> 1) > 600 then raise sqlstate 'PT422' using message = 'A configured product has unreadable options.'; end if;
      opts := opts || jsonb_build_array(opt);
    end loop;
    o := o || jsonb_build_object('opts', opts);
  end if;
  -- links are kept as a path on this site, so a stored board can never point anywhere else
  v := regexp_replace(regexp_replace(coalesce(c ->> 'link', ''), '^https?://[^/?#]+', ''), '^/cal-ergonomics-studio/', '/');
  if v ~ '^/(catalogue|products|spaces)/' and v !~ '[\s\\<>"]' and v !~ '\.\.' and length(v) <= 4000 then o := o || jsonb_build_object('link', v); end if;
  v := regexp_replace(coalesce(c ->> 'img', ''), '^/cal-ergonomics-studio/', '/');
  if v ~ '^/products/media/[A-Za-z0-9_/.-]+\.webp$' and v !~ '\.\.' and length(v) <= 300 then o := o || jsonb_build_object('img', v); end if;
  v := coalesce(c ->> 'thumb', '');
  if v ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' and length(v) <= 60000 then o := o || jsonb_build_object('thumb', v); end if;
  return o;
end $$;

create function portal_private.clean_items(p_items jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare i jsonb; out jsonb := '[]';
begin
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 300 then
    raise sqlstate 'PT422' using message = 'A board needs between 1 and 300 product lines.';
  end if;
  for i in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(i) <> 'object' or coalesce(i ->> 'id', '') !~ '^[a-z0-9][a-z0-9-]{0,80}$'
       or jsonb_typeof(i -> 'qty') is distinct from 'number' or (i ->> 'qty')::numeric not between 1 and 99999 or (i ->> 'qty')::numeric % 1 <> 0
       or length(coalesce(i ->> 'space', '')) > 80 or length(coalesce(i ->> 'zone', '')) > 200 or length(coalesce(i ->> 'note', '')) > 2000 then
      raise sqlstate 'PT422' using message = 'A board line could not be read. Check its quantity and note.';
    end if;
    out := out || jsonb_build_array(jsonb_build_object('id', i ->> 'id', 'space', coalesce(i ->> 'space', ''), 'zone', coalesce(i ->> 'zone', ''),
      'qty', (i ->> 'qty')::integer, 'note', coalesce(i ->> 'note', ''), 'cfg', portal_private.clean_cfg(i -> 'cfg')));
  end loop;
  return out;
end $$;

create type portal.save_result as (project_id uuid, version integer, changed boolean);
-- Saves the whole board in one step. p_expected_version is the version this device last saw: if someone
-- else saved since, nothing is overwritten and the caller gets a conflict.
create function portal.save_board(p_company uuid, p_project uuid, p_name text, p_items jsonb, p_expected_version integer, p_save_key uuid)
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
  return (p.id, p.version, true)::portal.save_result;
end $$;

create type portal.submit_result as (request_id uuid, number bigint, created boolean);
create function portal.submit_quote_request(p_project uuid, p_expected_version integer, p_message text, p_key uuid)
returns portal.submit_result language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); p portal.projects; q portal.quote_requests;
begin
  select * into p from portal.projects where id = p_project and portal_private.is_member(company_id) for update;
  if p.id is null then perform portal_private.deny(); end if;
  -- the project row is locked, so two simultaneous submits run one after the other
  select * into q from portal.quote_requests where project_id = p.id and (project_version = p.version or request_key = p_key) limit 1;
  if q.id is not null then return (q.id, q.number, false)::portal.submit_result; end if;
  if p.version is distinct from p_expected_version then
    raise sqlstate 'PT409' using message = 'This project changed since you opened it. Review the latest version, then submit.';
  end if;
  if exists (select 1 from portal.quote_requests where project_id = p.id and status <> 'closed') then
    raise sqlstate 'PT409' using message = 'This project already has an open request. Message your rep there about changes.';
  end if;
  insert into portal.quote_requests (company_id, project_id, project_version, project_name, company_name, requested_by, requester_name, requester_email, message, request_key)
    values (p.company_id, p.id, p.version, p.name, (select name from portal.companies where id = p.company_id), me, portal_private.my_name(),
      (select email from auth.users where id = me), btrim(coalesce(p_message, '')), p_key) returning * into q;
  insert into portal.request_items (request_id, line_no, product_id, space, zone, qty, note, spec, unit_list, cfg)
    select q.id, line_no, product_id, space, zone, qty, note, spec, unit_list, cfg from portal.project_items where project_id = p.id;
  insert into portal.opportunities (request_id) values (q.id);
  perform portal_private.audit('request.submitted', p.company_id, q.id, jsonb_build_object('number', q.number, 'version', p.version));
  return (q.id, q.number, true)::portal.submit_result;
end $$;

-- ---------- Cal Ergonomics team ----------
create function portal.claim_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); o portal.opportunities;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into o from portal.opportunities where request_id = p_request for update;
  if o.request_id is null then perform portal_private.deny(); end if;
  if o.assigned_to = me then return; end if;
  if o.assigned_to is not null then raise sqlstate 'PT409' using message = 'Another rep already took this request.'; end if;
  if o.stage in ('won', 'lost') then raise sqlstate 'PT409' using message = 'This opportunity is closed.'; end if;
  update portal.opportunities set stage = case when stage = 'new' then 'assigned' else stage end, assigned_to = me, assigned_at = now(), updated_at = now() where request_id = p_request;
  update portal.quote_requests set status = 'in_review', updated_at = now() where id = p_request and status = 'submitted';
  perform portal_private.audit('request.claimed', (select company_id from portal.quote_requests where id = p_request), p_request);
end $$;

-- Locks and returns the opportunity if I am the assigned rep; otherwise denies.
create function portal_private.my_open_opportunity(p_request uuid) returns portal.opportunities
language plpgsql security definer set search_path = '' as $$
declare o portal.opportunities;
begin
  if not portal_private.is_staff('rep') then perform portal_private.deny(); end if;
  select * into o from portal.opportunities where request_id = p_request and assigned_to = portal_private.uid() for update;
  if o.request_id is null then perform portal_private.deny(); end if;
  if o.stage in ('won', 'lost') then raise sqlstate 'PT409' using message = 'This opportunity is closed.'; end if;
  return o;
end $$;

-- A message both sides can read: from the client's company, or from the assigned rep.
create function portal.post_update(p_request uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); v uuid; staff boolean := false;
begin
  if not portal_private.client_can_read(p_request) then
    perform portal_private.my_open_opportunity(p_request);
    staff := true;
  end if;
  insert into portal.request_updates (request_id, author_id, author_name, from_staff, body)
    values (p_request, me, portal_private.my_name(), staff, btrim(p_body)) returning id into v;
  update portal.quote_requests set updated_at = now() where id = p_request;
  perform portal_private.audit('update.posted', (select company_id from portal.quote_requests where id = p_request), p_request, jsonb_build_object('from_staff', staff));
  return v;
end $$;
create function portal.add_internal_note(p_request uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform portal_private.my_open_opportunity(p_request);
  insert into portal.internal_notes (request_id, author_id, author_name, body)
    values (p_request, portal_private.uid(), portal_private.my_name(), btrim(p_body)) returning id into v;
  perform portal_private.audit('note.added', (select company_id from portal.quote_requests where id = p_request), p_request);
  return v;
end $$;

create type portal.proposal_result as (proposal_id uuid, version integer);
-- p_lines: [{"item": uuid, "unit_net": number|null, "note": text}], one per request line. Null stays price on request.
create function portal.save_proposal(p_request uuid, p_intro text, p_valid_until date, p_lines jsonb, p_expected_version integer)
returns portal.proposal_result language plpgsql security definer set search_path = '' as $$
declare p portal.proposals;
begin
  perform portal_private.my_open_opportunity(p_request);
  if jsonb_typeof(p_lines) is distinct from 'array'
     or (select count(distinct l ->> 'item') from jsonb_array_elements(p_lines) l) <> jsonb_array_length(p_lines)
     or (select array_agg(l ->> 'item' order by l ->> 'item') from jsonb_array_elements(p_lines) l)
        is distinct from (select array_agg(id::text order by id::text) from portal.request_items where request_id = p_request) then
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
-- Sending freezes the proposal. Sending the same one again does nothing.
create function portal.send_proposal(p_proposal uuid, p_expected_version integer) returns void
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
  update portal.quote_requests set status = 'proposal_ready', updated_at = now() where id = p.request_id;
  perform portal_private.audit('proposal.sent', (select company_id from portal.quote_requests where id = p.request_id), p.id, jsonb_build_object('revision', p.revision));
end $$;
create function portal.close_opportunity(p_request uuid, p_won boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.stage := case when p_won then 'won' else 'lost' end;
begin
  perform portal_private.my_open_opportunity(p_request);
  if p_won is null then raise sqlstate 'PT422' using message = 'Choose won or lost.'; end if;
  if p_won and not exists (select 1 from portal.proposals where request_id = p_request and status = 'sent') then
    raise sqlstate 'PT409' using message = 'Send a proposal before marking this won.';
  end if;
  update portal.opportunities set stage = s, closed_at = now(), outcome_note = nullif(btrim(coalesce(p_note, '')), ''), updated_at = now() where request_id = p_request;
  update portal.quote_requests set status = 'closed', updated_at = now() where id = p_request;
  perform portal_private.audit('opportunity.closed', (select company_id from portal.quote_requests where id = p_request), p_request, jsonb_build_object('stage', s));
end $$;

-- ---------- administration (separate from executive reporting) ----------
create function portal.admin_people() returns table (user_id uuid, email text, full_name text, confirmed boolean, has_mfa boolean, roles portal.staff_role[], created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  return query select u.id, u.email::text, p.full_name, u.email_confirmed_at is not null,
    exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified'),
    coalesce((select array_agg(r.role order by r.role) from portal.staff_roles r where r.user_id = u.id), '{}'), u.created_at
    from auth.users u left join portal.profiles p on p.id = u.id where u.deleted_at is null order by u.created_at;
end $$;
-- The person must already have a verified second factor, so a stolen password alone can never enrol one on a staff account.
create function portal.grant_staff_role(p_user uuid, p_role portal.staff_role) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if p_user = me then raise sqlstate 'PT403' using message = 'You cannot change your own staff access. Ask another admin.'; end if;
  if not exists (select 1 from auth.users u join auth.mfa_factors f on f.user_id = u.id and f.status = 'verified' where u.id = p_user and u.email_confirmed_at is not null) then
    raise sqlstate 'PT409' using message = 'This person must confirm their email and set up two-step sign-in first.';
  end if;
  insert into portal.staff_roles (user_id, role, granted_by) values (p_user, p_role, me) on conflict do nothing;
  if found then perform portal_private.audit('staff.granted', null, p_user, jsonb_build_object('role', p_role)); end if;
end $$;
create function portal.revoke_staff_role(p_user uuid, p_role portal.staff_role) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid();
begin
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  -- admins cannot change themselves, so at least one admin always remains, one change at a time
  perform pg_advisory_xact_lock(hashtextextended('staff_roles', 0));
  if p_user = me then raise sqlstate 'PT403' using message = 'You cannot change your own staff access. Ask another admin.'; end if;
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  delete from portal.staff_roles where user_id = p_user and role = p_role;
  if not found then return; end if;
  if p_role = 'rep' then -- open work returns to the queue instead of being stranded
    update portal.quote_requests set status = 'submitted', updated_at = now()
      where id in (select request_id from portal.opportunities where assigned_to = p_user and stage = 'assigned');
    update portal.opportunities set stage = case when stage = 'assigned' then 'new' else stage end, assigned_to = null, assigned_at = null, updated_at = now()
      where assigned_to = p_user and stage in ('assigned', 'proposal');
  end if;
  perform portal_private.audit('staff.revoked', null, p_user, jsonb_build_object('role', p_role));
end $$;
create function portal.review_trade_application(p_application uuid, p_approve boolean, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); a portal.trade_applications;
begin
  if not portal_private.is_staff('admin') then perform portal_private.deny(); end if;
  if p_approve is null then raise sqlstate 'PT422' using message = 'Choose approve or decline.'; end if;
  select * into a from portal.trade_applications where id = p_application for update;
  if a.id is null then perform portal_private.deny(); end if;
  if a.status <> 'pending' then raise sqlstate 'PT409' using message = 'This application was already reviewed.'; end if;
  if portal_private.is_member(a.company_id) then raise sqlstate 'PT403' using message = 'You cannot review your own company.'; end if;
  update portal.trade_applications set status = case when p_approve then 'approved' else 'declined' end::portal.review_status,
    reviewed_by = me, reviewed_at = now(), review_note = nullif(btrim(coalesce(p_note, '')), '') where id = a.id;
  if p_approve then update portal.companies set kind = a.kind where id = a.company_id; end if;
  perform portal_private.audit(case when p_approve then 'trade.approved' else 'trade.declined' end, a.company_id, a.id, jsonb_build_object('kind', a.kind));
end $$;

-- The server asks this before it starts, so it can never run against some other database.
create function portal.is_instance(p_id text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from portal_private.instance where id = p_id)
$$;

-- ---------- who may call what ----------
revoke all on all functions in schema portal, portal_private from public, anon;
grant execute on all functions in schema portal to authenticated;
grant execute on function portal.is_instance(text) to anon;
-- the row policies call these; nothing else in portal_private is callable
grant execute on function portal_private.uid(), portal_private.is_staff(portal.staff_role[]), portal_private.is_member(uuid),
  portal_private.is_owner(uuid), portal_private.shares_company(uuid), portal_private.staff_can_read(uuid), portal_private.client_can_read(uuid) to authenticated;
