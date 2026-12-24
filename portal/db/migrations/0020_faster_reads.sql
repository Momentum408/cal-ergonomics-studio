-- The same access rules, asked once per read instead of once per row. With about 130 requests an executive's pipeline
-- took longer than the database allows. Nobody sees a row they could not see before, and nobody loses one.
create function portal_private.client_requests() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from portal.quote_requests q join portal.memberships m on m.company_id = q.company_id where m.user_id = (select portal_private.uid())
$$;
create function portal_private.staff_requests() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select q.id from portal.quote_requests q where (select portal_private.is_staff('executive'))
  union all
  select o.request_id from portal.opportunities o where (select portal_private.is_staff('rep')) and (o.assigned_to is null or o.assigned_to = (select portal_private.uid()))
$$;
revoke all on function portal_private.client_requests(), portal_private.staff_requests() from public, anon;
grant execute on function portal_private.client_requests(), portal_private.staff_requests() to authenticated;

alter policy read on portal.quote_requests using (id in (select portal_private.client_requests()) or id in (select portal_private.staff_requests()));
do $$ declare t text; begin
  foreach t in array array['request_items', 'request_updates', 'request_changes', 'proposal_decisions', 'orders', 'order_events'] loop
    execute format('alter policy read on portal.%I using (request_id in (select portal_private.client_requests()) or request_id in (select portal_private.staff_requests()))', t);
  end loop;
end $$;
alter policy read on portal.opportunities using (request_id in (select portal_private.staff_requests()));
alter policy read on portal.internal_notes using (request_id in (select portal_private.staff_requests()));
alter policy read on portal.proposals using (request_id in (select portal_private.staff_requests()) or status <> 'draft' and request_id in (select portal_private.client_requests()));

-- the sales lists, the leads and the email log
alter policy read on portal.deals using ((select portal_private.is_staff('executive')) or (select portal_private.is_staff('rep')) and (owner_id is null or owner_id = (select portal_private.uid())));
alter policy read on portal.accounts using ((select portal_private.is_staff('executive')) or (select portal_private.is_staff('rep')) and (owner_id is null or owner_id = (select portal_private.uid())));
alter policy read on portal.contact_log using ((select portal_private.is_staff('executive')) or deal_id in (select d.id from portal.deals d) or account_id in (select a.id from portal.accounts a));
alter policy read on portal.leads using ((select portal_private.is_staff('rep')));
alter policy read on portal.audit_log using ((select portal_private.is_staff('admin')));
alter policy read on portal.email_log using ((select portal_private.is_staff('rep')) and owner_id = (select portal_private.uid()) or (select portal_private.is_staff('executive')) and handling <> 'private');
alter policy read on portal.email_days using ((select portal_private.is_staff('rep')) and owner_id = (select portal_private.uid()) or (select portal_private.is_staff('executive')));
alter policy read on portal.companies using ((select portal_private.is_staff('admin', 'executive')) or portal_private.is_member(id));
alter policy read on portal.profiles using ((select portal_private.is_staff('admin', 'executive')) or id = (select portal_private.uid()) or portal_private.shares_company(id));
