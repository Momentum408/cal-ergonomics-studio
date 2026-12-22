-- Once a person has two-step sign-in, a password alone no longer opens anything: not their company's
-- projects, not their staff role, not through the data API. Before this, only staff rights needed it.
create or replace function portal_private.uid() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u join auth.sessions s on s.user_id = u.id
  where u.id = nullif(auth.jwt() ->> 'sub', '')::uuid
    and s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid
    and (s.not_after is null or s.not_after > now())
    and u.email_confirmed_at is not null
    and u.deleted_at is null and not u.is_anonymous
    and (u.banned_until is null or u.banned_until < now())
    and ((auth.jwt() ->> 'aal' = 'aal2' and s.aal = 'aal2')
      or not exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified'))
$$;
