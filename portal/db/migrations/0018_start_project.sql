-- "Start a Project" on the public website: a visitor without an account leaves a project for the team. It waits in the
-- Inbox like a logged call, without a rep. Nothing can be read back, and nothing else is open to people who aren't signed in.
alter table portal.deals drop constraint deals_source_check;
alter table portal.deals add constraint deals_source_check check (source in ('phone', 'email', 'walkin', 'referral', 'lead', 'account', 'website', 'other'));

create function portal.start_project(p_name text, p_company_name text, p_contact text, p_details text, p_key uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint; id uuid;
begin
  if p_key is null then raise sqlstate 'PT422' using message = 'Open the form again to continue.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('start_project', 0));
  -- the same form sent twice is one project
  select d.number into n from portal.deals d where d.request_key = p_key and d.source = 'website';
  if n is not null then return n; end if;
  if btrim(coalesce(p_name, '')) = '' or btrim(coalesce(p_contact, '')) = '' or btrim(coalesce(p_details, '')) = '' then raise sqlstate 'PT422' using message = 'Tell us about the project and how to reach you.'; end if;
  if length(p_name) > 160 or length(p_company_name) > 160 or length(p_contact) > 300 or length(p_details) > 4000 then raise sqlstate 'PT422' using message = 'That is too long. Please shorten it.'; end if;
  -- a flood of made-up requests stops here, whoever sends it
  if (select count(*) from portal.deals d where d.source = 'website' and d.created_at > now() - interval '1 hour') >= 30 then
    raise sqlstate 'PT429' using message = 'We are getting more requests than usual. Please call or email us instead.';
  end if;
  insert into portal.deals (name, company_name, contact, source, details, request_key)
    values (btrim(p_name), btrim(coalesce(p_company_name, '')), btrim(p_contact), 'website', btrim(p_details), p_key) returning deals.id, number into id, n;
  perform portal_private.audit('deal.added', null, id, jsonb_build_object('number', n, 'source', 'website'));
  return n;
end $$;
revoke all on function portal.start_project(text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function portal.start_project(text, text, text, text, uuid) to anon;
