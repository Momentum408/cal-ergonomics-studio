-- Lets the server tell "signed out elsewhere" (go to sign-in) from "nothing here" (not found).
create function portal.session_live() returns boolean
language sql stable security definer set search_path = '' as $$ select portal_private.uid() is not null $$;
revoke all on function portal.session_live() from public, anon;
grant execute on function portal.session_live() to authenticated;
