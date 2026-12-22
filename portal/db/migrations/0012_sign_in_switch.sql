-- One switch for the authenticator step. It is on unless the owner of a private test turns it off by hand:
--   update portal_private.sign_in set two_step = false;
-- Turn it back on before real people or data are added. Authenticators stay enrolled, so it works again at once.
create table portal_private.sign_in (only_row boolean primary key default true check (only_row), two_step boolean not null default true);
insert into portal_private.sign_in default values;
revoke all on portal_private.sign_in from public, anon, authenticated;

create function portal.two_step_on() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((select two_step from portal_private.sign_in), true) $$;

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
      or not portal.two_step_on()
      or not exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified'))
$$;
create or replace function portal_private.is_staff(variadic roles portal.staff_role[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select (not portal.two_step_on() or (coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      and exists (select 1 from auth.sessions s where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.aal = 'aal2')))
    and exists (select 1 from portal.staff_roles r where r.user_id = portal_private.uid() and r.role = any (roles))
$$;

revoke all on function portal.two_step_on() from public, anon;
grant execute on function portal.two_step_on() to authenticated;
