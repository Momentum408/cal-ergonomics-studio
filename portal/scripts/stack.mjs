// Local Cal-only stack: up | migrate | seed | down | reset | status
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {ENV_FILE, EXPECTED, parseEnv, validate} from '../server/config.mjs';
import {PROJECT, checkOwnership, dockerCli, existing, instanceLabel, localSocket} from './docker-guard.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const secret = () => randomBytes(32).toString('hex');

// Local socket, then identity, then (only for a brand new stack) fresh secrets. Nothing is written before both checks pass.
let ready;
function guard({create = false} = {}) {
  if (ready) return ready;
  const docker = dockerCli(localSocket());
  let env = null;
  if (existsSync(ENV_FILE)) { env = parseEnv(readFileSync(ENV_FILE, 'utf8')); validate(env); }
  checkOwnership(existing(docker), env?.CAL_INSTANCE_ID);
  if (!env) {
    if (!create) throw new Error('Refused: portal/.env.local is missing. Run: node portal/scripts/stack.mjs up');
    env = {...EXPECTED, CAL_DB_PASSWORD: secret(), CAL_JWT_SECRET: secret(), CAL_COOKIE_KEY: secret(), CAL_INSTANCE_ID: secret()};
    writeFileSync(ENV_FILE, '# Generated for this machine only. Never commit, never reuse.\n' + Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', {mode: 0o600, flag: 'wx'});
    console.log('Created portal/.env.local with fresh local secrets');
  }
  const compose = (args, opts = {}) => docker(['compose', '--project-name', PROJECT, '--project-directory', root, '-f', root + 'compose.yml', '--env-file', ENV_FILE, ...args],
    {stdio: 'inherit', ...opts, env: {PATH: process.env.PATH, HOME: process.env.HOME, CAL_INSTANCE_LABEL: instanceLabel(env.CAL_INSTANCE_ID)}});
  return ready = {env, compose};
}

// The password is expanded inside the container, so it never appears in a command line on this machine.
export function sql(text, {tuples = false} = {}) {
  const psql = `PGPASSWORD="$POSTGRES_PASSWORD" exec psql -U postgres -h 127.0.0.1 -d postgres -v ON_ERROR_STOP=1 -q${tuples ? ' -At' : ''}`;
  return guard().compose(['exec', '-T', 'db', 'sh', '-c', psql], {input: text, stdio: ['pipe', 'pipe', 'inherit'], encoding: 'utf8'}).trim();
}

async function waitFor(name, check) {
  for (let i = 0; i < 120; i++) {
    try { if (await check()) return; } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error(`${name} did not become ready. See: docker compose -p cal-portal-local logs`);
}

function migrate(env) {
  // look before writing: a database that already holds a portal must say it is this one
  const known = sql("select to_regclass('portal_private.instance') is not null, exists (select 1 from pg_namespace where nspname in ('portal', 'portal_private'))", {tuples: true});
  if (known === 'f|t') throw new Error('Refused: this database has a portal schema without an identity. Nothing was changed.');
  if (known === 't|t' && sql('select id from portal_private.instance', {tuples: true}) !== env.CAL_INSTANCE_ID) throw new Error('Refused: this database belongs to a different Cal portal instance. Nothing was changed.');
  if (known === 'f|f') sql(`begin; create schema portal_private;
    create table portal_private.schema_migrations (name text primary key, applied_at timestamptz not null default now());
    create table portal_private.instance (only_row boolean primary key default true check (only_row), id text not null);
    insert into portal_private.instance (id) values ('${env.CAL_INSTANCE_ID}'); commit;`);
  const done = new Set(sql('select name from portal_private.schema_migrations', {tuples: true}).split('\n'));
  for (const name of readdirSync(root + 'db/migrations').filter(f => /^\d{4}_[\w-]+\.sql$/.test(f)).sort()) {
    if (done.has(name)) continue;
    sql(`begin;\n${readFileSync(root + 'db/migrations/' + name, 'utf8')}\ninsert into portal_private.schema_migrations (name) values ('${name}');\nnotify pgrst, 'reload schema';\ncommit;`);
    console.log('Applied', name);
  }
}

async function up() {
  const {env, compose} = guard({create: true});
  compose(['up', '-d', '--quiet-pull']);
  await waitFor('Auth', async () => (await fetch(env.CAL_AUTH_URL + '/health')).ok);
  migrate(env);
  await waitFor('Data API', async () => (await fetch(env.CAL_REST_URL + '/')).status < 500);
  console.log('Cal portal stack is up (loopback ports 4811-4814).');
}

async function main() {
  const cmd = process.argv[2];
  try {
    if (cmd === 'up') await up();
    else if (cmd === 'migrate') migrate(guard().env);
    else if (cmd === 'seed') { guard(); await (await import('./seed.mjs')).seed(); }
    else if (cmd === 'status') guard().compose(['ps']);
    else if (cmd === 'down') guard().compose(['down']);
    else if (cmd === 'reset') { guard().compose(['down', '--volumes']); await up(); }
    else { console.error('Usage: node portal/scripts/stack.mjs up|migrate|seed|status|down|reset'); process.exit(2); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
// not awaited at the top level: the seed imports this file, which must finish loading first
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
