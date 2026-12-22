-- One small answer to "has anything about this person's access changed?", so an open private page can ask every few
-- seconds without the page being built again. It covers the live session, memberships, trade approval, staff roles, the
-- dealers a rep looks after, and who a rep's open request belongs to. It is a hash: it names nothing, and null means no
-- live session. It decides nothing either. A changed mark only makes the page ask the full question at once.
create index on portal.dealer_accounts (rep_id);
create function portal.access_mark(p_record uuid) returns text
language sql stable security definer set search_path = '' as $$
  select md5(concat_ws('|', me.id,
    (select string_agg(c.id || ':' || c.kind || ':' || m.role, ',' order by c.id) from portal.memberships m join portal.companies c on c.id = m.company_id where m.user_id = me.id),
    'staff', (select string_agg(r.role::text, ',' order by r.role) from portal.staff_roles r where r.user_id = me.id),
    'dealers', (select string_agg(a.company_id::text, ',' order by a.company_id) from portal.dealer_accounts a where a.rep_id = me.id),
    'record', case when portal_private.is_staff('rep') then concat((select o.assigned_to from portal.opportunities o where o.request_id = p_record), (select w.assigned_to from portal.design_request_work w where w.request_id = p_record)) end))
  from (select portal_private.uid() as id) me where me.id is not null
$$;

revoke all on function portal.access_mark(uuid) from public, anon;
grant execute on function portal.access_mark(uuid) to authenticated;
