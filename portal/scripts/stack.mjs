// Local Cal-only stack: up | migrate | seed | down | reset | status
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {ENV_FILE, EXPECTED, parseEnv, validate} from '../server/config.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const secret = () => randomBytes(32).toString('hex');

function ensureEnv() {
  if (!existsSync(ENV_FILE)) {
    const env = {...EXPECTED, CAL_DB_PASSWORD: secret(), CAL_JWT_SECRET: secret(), CAL_COOKIE_KEY: secret(), CAL_INSTANCE_ID: secret()};
    writeFileSync(ENV_FILE, '# Generated for this machine only. Never commit, never reuse.\n' + Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n', {mode: 0o600});
    console.log('Created portal/.env.local with fresh local secrets');
  }
  const env = parseEnv(readFileSync(ENV_FILE, 'utf8'));
  validate(env);
  return env;
}
// Only PATH, HOME and Docker's own settings reach compose, so no other project's variables can leak in.
const cleanEnv = Object.fromEntries(['PATH', 'HOME', 'DOCKER_HOST', 'DOCKER_CONFIG', 'DOCKER_CONTEXT', 'XDG_RUNTIME_DIR'].filter(k => process.env[k]).map(k => [k, process.env[k]]));
const compose = (args, opts = {}) => execFileSync('docker', ['compose', '--project-directory', root, '-f', root + 'compose.yml', '--env-file', ENV_FILE, ...args], {stdio: 'inherit', env: cleanEnv, ...opts});

export function sql(text, {tuples = false} = {}) {
  const args = ['exec', '-T', 'db', 'psql', '-U', 'postgres', '-h', '127.0.0.1', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', ...(tuples ? ['-At'] : [])];
  const env = parseEnv(readFileSync(ENV_FILE, 'utf8'));
  args.splice(2, 0, '-e', 'PGPASSWORD=' + env.CAL_DB_PASSWORD);
  return compose(args, {input: text, stdio: ['pipe', 'pipe', 'inherit'], encoding: 'utf8'}).trim();
}

async function waitFor(name, check) {
  for (let i = 0; i < 120; i++) {
    try { if (await check()) return; } catch {}
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error(`${name} did not become ready. See: docker compose -p cal-portal-local logs`);
}

export async function migrate(env) {
  sql(`create schema if not exists portal_private;
    create table if not exists portal_private.schema_migrations (name text primary key, applied_at timestamptz not null default now());
    create table if not exists portal_private.instance (only_row boolean primary key default true check (only_row), id text not null);
    insert into portal_private.instance (id) values ('${env.CAL_INSTANCE_ID}') on conflict do nothing;`);
  if (sql('select id from portal_private.instance', {tuples: true}) !== env.CAL_INSTANCE_ID) throw new Error('This database belongs to a different Cal portal instance. Stopping.');
  const done = new Set(sql('select name from portal_private.schema_migrations', {tuples: true}).split('\n'));
  for (const name of readdirSync(root + 'db/migrations').filter(f => /^\d{4}_[\w-]+\.sql$/.test(f)).sort()) {
    if (done.has(name)) continue;
    sql(`begin;\n${readFileSync(root + 'db/migrations/' + name, 'utf8')}\ninsert into portal_private.schema_migrations (name) values ('${name}');\nnotify pgrst, 'reload schema';\ncommit;`);
    console.log('Applied', name);
  }
}

async function up() {
  const env = ensureEnv();
  compose(['up', '-d', '--quiet-pull']);
  await waitFor('Auth', async () => (await fetch(env.CAL_AUTH_URL + '/health')).ok);
  await migrate(env);
  await waitFor('Data API', async () => (await fetch(env.CAL_REST_URL + '/')).status < 500);
  console.log('Cal portal stack is up (loopback ports 4811-4814).');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const cmd = process.argv[2];
  if (cmd === 'up') await up();
  else if (cmd === 'migrate') await migrate(ensureEnv());
  else if (cmd === 'seed') { ensureEnv(); await (await import('./seed.mjs')).seed(); }
  else if (cmd === 'status') compose(['ps']);
  else if (cmd === 'down') compose(['down']);
  else if (cmd === 'reset') { ensureEnv(); compose(['down', '--volumes']); await up(); }
  else { console.error('Usage: node portal/scripts/stack.mjs up|migrate|seed|status|down|reset'); process.exit(2); }
}
