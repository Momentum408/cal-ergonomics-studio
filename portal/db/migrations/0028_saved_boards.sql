-- A visitor who saves a project board to their account becomes a person for the team to reach out to. The board waits in the
-- Inbox like any inquiry until a rep takes it. Nothing is sent to anyone: a rep writes or calls.
alter table portal.deals drop constraint deals_source_check;
alter table portal.deals add constraint deals_source_check check (source in ('phone', 'email', 'walkin', 'referral', 'lead', 'account', 'website', 'board', 'other'));
alter table portal.deals add column project_id uuid unique references portal.projects on delete set null;

-- Clients only: designers and dealers keep boards for their own customers, and those stay theirs.
create function portal_private.board_saved() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c portal.companies; rep uuid; id uuid; n bigint;
begin
  select * into c from portal.companies where companies.id = new.company_id;
  if c.kind <> 'client' then return null; end if;
  -- someone who saves many boards is still one person to call
  if (select count(*) from portal.deals d join portal.projects p on p.id = d.project_id where p.company_id = c.id and d.source = 'board' and d.replied_at is null and d.stage = 'new') >= 5 then return null; end if;
  -- a client who already has a rep stays with that rep
  select o.assigned_to into rep from portal.quote_requests q join portal.opportunities o on o.request_id = q.id
    where q.company_id = c.id and exists (select 1 from portal.staff_roles s where s.user_id = o.assigned_to and s.role = 'rep') order by q.submitted_at desc limit 1;
  insert into portal.deals (name, company_name, contact, source, details, request_key, project_id, owner_id, owned_at)
    select left(new.name, 160), left(c.name, 160), left(concat_ws(', ', nullif(btrim(p.full_name), ''), u.email), 300), 'board', 'Saved a project board on the website. No quote has been asked for yet.',
      gen_random_uuid(), new.id, rep, case when rep is not null then now() end
    from auth.users u left join portal.profiles p on p.id = u.id where u.id = new.created_by returning deals.id, number into id, n;
  if id is not null then perform portal_private.audit('deal.added', new.company_id, id, jsonb_build_object('number', n, 'source', 'board')); end if;
  return null;
end $$;
create trigger board_saved after insert on portal.projects for each row execute function portal_private.board_saved();

-- The client went on to ask for a quote: the request takes over, with the rep who was already in touch.
create function portal_private.board_asked() returns trigger
language plpgsql security definer set search_path = '' as $$
declare d portal.deals; rep uuid;
begin
  select x.* into d from portal.deals x join portal.quote_requests q on q.project_id = x.project_id where q.id = new.request_id and x.source = 'board' and x.stage not in ('won', 'lost', 'moved') for update of x;
  if d.id is null then return null; end if;
  select s.user_id into rep from portal.staff_roles s where s.user_id = d.owner_id and s.role = 'rep';
  if rep is not null then
    update portal.opportunities set stage = 'assigned', assigned_to = rep, assigned_at = now(), first_claimed_at = coalesce(first_claimed_at, now()), value_estimate = d.value, expected_close = d.expected_close, chance = d.chance,
      follow_up_on = d.next_on, follow_up_note = d.next_step, updated_at = now() where request_id = new.request_id;
    update portal.quote_requests set status = 'in_review', updated_at = now() where id = new.request_id;
  end if;
  -- request_id stays free for a call or email a rep joins to the same request; the board's own link is its project
  update portal.deals set stage = 'moved', stage_at = now(), next_step = '', next_on = null, version = version + 1, updated_at = now() where id = d.id;
  return null;
end $$;
create trigger board_asked after insert on portal.opportunities for each row execute function portal_private.board_asked();
revoke all on function portal_private.board_saved(), portal_private.board_asked() from public, anon, authenticated;

-- What is on the board now, for whoever may see its inquiry, and only while that is open.
create function portal.saved_board(p_deal uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := portal_private.require_uid(); d portal.deals;
begin
  select * into d from portal.deals where id = p_deal;
  if d.id is null or not (portal_private.is_staff('executive') or portal_private.is_staff('rep') and (d.owner_id is null or d.owner_id = me)) then perform portal_private.deny(); end if;
  if d.source <> 'board' or d.stage in ('won', 'lost', 'moved') then return null; end if;
  return (select jsonb_build_object('name', p.name, 'version', p.version, 'updated_at', p.updated_at, 'items',
      coalesce((select jsonb_agg(jsonb_build_object('product_id', i.product_id, 'space', i.space, 'zone', i.zone, 'qty', i.qty, 'note', i.note, 'spec', i.spec, 'unit_list', i.unit_list, 'cfg', i.cfg) order by i.line_no) from portal.project_items i where i.project_id = p.id), '[]'))
    from portal.projects p where p.id = d.project_id);
end $$;
revoke all on function portal.saved_board(uuid) from public, anon;
grant execute on function portal.saved_board(uuid) to authenticated;
