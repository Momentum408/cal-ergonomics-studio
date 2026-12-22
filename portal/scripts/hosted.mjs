// Prints the SQL that prepares the online test's own database. It connects to nothing and holds no keys:
// a person reads what it prints, then runs it in the one Supabase project meant for Cal.
//   node portal/scripts/hosted.mjs setup  <instance id>              an empty project becomes a portal
//   node portal/scripts/hosted.mjs invite <email> <origin> [role,…]  one person, with a link to set their password
import {randomBytes, randomUUID} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const migrations = fileURLToPath(new URL('../db/migrations/', import.meta.url)), ROLES = ['rep', 'executive', 'admin'];

export function setupSQL(instance) {
  if (!/^[A-Za-z0-9_-]{32,}$/.test(instance || '')) throw new Error('Give an instance id of 32 or more letters and numbers.');
  const files = readdirSync(migrations).filter(f => /^\d{4}_[\w-]+\.sql$/.test(f)).sort();
  return `begin;
do $$ begin
  if exists (select 1 from pg_namespace where nspname in ('portal', 'portal_private')) or exists (select 1 from auth.users) then
    raise exception 'Refused: this project is not empty. Nothing was changed.';
  end if;
end $$;
create schema portal_private;
create table portal_private.schema_migrations (name text primary key, applied_at timestamptz not null default now());
create table portal_private.instance (only_row boolean primary key default true check (only_row), id text not null);
insert into portal_private.instance (id) values ('${instance}');
${files.map(f => `-- ${f}\n${readFileSync(migrations + f, 'utf8')}\ninsert into portal_private.schema_migrations (name) values ('${f}');`).join('\n')}
-- Invitation only, whatever the project's own sign-up setting says.
create table portal_private.invited (email text primary key check (email = lower(email)));
create function portal_private.only_invited() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from portal_private.invited where email = lower(new.email)) then raise exception 'Accounts are by invitation.'; end if;
  return new;
end $$;
revoke all on function portal_private.only_invited() from public, anon, authenticated;
revoke all on portal_private.invited, portal_private.instance, portal_private.schema_migrations from public, anon, authenticated;
create trigger only_invited before insert or update of email on auth.users for each row execute function portal_private.only_invited();
commit;
`;
}

// The link opens the portal's own "set your password" page. It works once, for an hour.
export function invite(email, origin, roles = []) {
  email = String(email || '').toLowerCase();
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) throw new Error('Give a plain email address.');
  if (new URL(origin).origin !== origin) throw new Error('Give the portal address without a path.');
  if (roles.some(r => !ROLES.includes(r))) throw new Error('Roles are ' + ROLES.join(', '));
  const id = randomUUID(), hash = randomBytes(32).toString('hex');
  return {
    link: `${origin}/portal/confirm?type=recovery&token_hash=${hash}`,
    sql: `begin;
insert into portal_private.invited (email) values ('${email}');
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, recovery_token, recovery_sent_at, confirmation_token, email_change, email_change_token_new, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values ('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', '${email}', '', now(), '${hash}', now(), '', '', '', '{"provider":"email","providers":["email"]}', '{}', now(), now());
insert into auth.identities (id, user_id, provider, provider_id, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), '${id}', 'email', '${id}', jsonb_build_object('sub', '${id}', 'email', '${email}', 'email_verified', true), now(), now(), now());
insert into auth.one_time_tokens (id, user_id, token_type, token_hash, relates_to, created_at, updated_at)
  values (gen_random_uuid(), '${id}', 'recovery_token', '${hash}', '${email}', now(), now());
${roles.map(r => `insert into portal.staff_roles (user_id, role) values ('${id}', '${r}');`).join('\n')}
commit;
`,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [what, a, b, c] = process.argv.slice(2);
  if (what === 'setup') process.stdout.write(setupSQL(a));
  else if (what === 'invite') { const i = invite(a, b, c?.split(',')); process.stdout.write(i.sql); console.error('Private link, works once within an hour of running the SQL:\n' + i.link); }
  else { console.error('Use: hosted.mjs setup <instance id> | invite <email> <origin> [rep,executive,admin]'); process.exit(1); }
}
