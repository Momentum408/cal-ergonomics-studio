// The portal's only configuration source. It fails closed: a missing or unexpected value stops the process.
// Two set-ups exist: the Cal-only local stack, and an invitation-only online test (validateHosted). The general
// environment (SUPABASE_URL, DATABASE_URL, ...) is deliberately never read.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const ENV_FILE = fileURLToPath(new URL('../.env.local', import.meta.url));
export const EXPECTED = Object.freeze({
  CAL_PORTAL_ENV: 'local',
  CAL_PORTAL_ORIGIN: 'http://cal-portal.localhost:4810',
  CAL_REST_URL: 'http://127.0.0.1:4811',
  CAL_AUTH_URL: 'http://127.0.0.1:4812',
  CAL_INBOX_URL: 'http://127.0.0.1:4813',
});
const SECRETS = ['CAL_DB_PASSWORD', 'CAL_JWT_SECRET', 'CAL_COOKIE_KEY', 'CAL_INSTANCE_ID'];

// Optional: without a usable key, "Find people" stays off and everything else works. It never reaches a page or a log.
const peopleKey = env => /^[\x21-\x7e]{16,200}$/.test((env.CAL_PDL_KEY || '').trim()) ? env.CAL_PDL_KEY.trim() : '';

// Optional: the mailbox connections. Each needs its own app registration, made in Cal's own Google or Microsoft account.
// CAL_MAIL_ALLOWED lists whose mailboxes may connect, as domains or whole addresses; without it nobody's can.
const mail = (env, test = '') => {
  const v = k => { const x = (env[k] || '').trim(); return /^[\x21-\x7e]{1,300}$/.test(x) ? x : ''; }, allowed = v('CAL_MAIL_ALLOWED').toLowerCase().split(',').filter(a => /^([^@\s]+@)?[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(a));
  const tenant = /^([\w-]+(\.[\w-]+)*)$/.test(v('CAL_MICROSOFT_TENANT')) ? v('CAL_MICROSOFT_TENANT') : '';
  return Object.freeze({allowed, test, google: v('CAL_GOOGLE_ID') && v('CAL_GOOGLE_SECRET') ? {id: v('CAL_GOOGLE_ID'), secret: v('CAL_GOOGLE_SECRET')} : null,
    microsoft: v('CAL_MICROSOFT_ID') && v('CAL_MICROSOFT_SECRET') && tenant ? {id: v('CAL_MICROSOFT_ID'), secret: v('CAL_MICROSOFT_SECRET'), tenant} : null});
};

export function parseEnv(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

export function validate(env) {
  for (const [key, value] of Object.entries(EXPECTED)) {
    if (env[key] !== value) throw new Error(`Cal portal refused to start: ${key} must be exactly ${value}. Only the Cal-only local stack is supported.`);
  }
  for (const key of SECRETS) {
    if (!/^[A-Za-z0-9_-]{32,}$/.test(env[key] || '')) throw new Error(`Cal portal refused to start: ${key} is missing or too short. Run: node portal/scripts/stack.mjs up`);
  }
  if (new Set(SECRETS.map(k => env[k])).size !== SECRETS.length) throw new Error('Cal portal refused to start: every secret must be different.');
  // the made-up mail service of the tests (test/fake-mail.mjs); only here, and only on this machine
  if (env.CAL_MAIL_TEST && !/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(env.CAL_MAIL_TEST)) throw new Error('Cal portal refused to start: CAL_MAIL_TEST must be an address on this machine.');
  return Object.freeze({
    origin: env.CAL_PORTAL_ORIGIN, host: new URL(env.CAL_PORTAL_ORIGIN).host, port: 4810, listen: '127.0.0.1',
    hosted: false, issuer: 'Cal Ergonomics (local)', banner: 'Local test build. Synthetic people and companies only.',
    peopleKey: peopleKey(env), mail: mail(env, env.CAL_MAIL_TEST), restURL: env.CAL_REST_URL, authURL: env.CAL_AUTH_URL, inboxURL: env.CAL_INBOX_URL,
    cookieKey: env.CAL_COOKIE_KEY, instanceId: env.CAL_INSTANCE_ID,
  });
}

// The online test. One Supabase project named by its ref, so the data and sign-in addresses can't point at two different
// ones; the instance id is then checked against that database before the server starts. No privileged key is accepted.
export function validateHosted(env) {
  const stop = why => { throw new Error(`Cal portal refused to start: ${why}`); };
  let origin;
  try { origin = new URL(env.CAL_PORTAL_ORIGIN || env.RENDER_EXTERNAL_URL); } catch { stop('CAL_PORTAL_ORIGIN is missing.'); }
  if (origin.protocol !== 'https:' || origin.port || origin.username || origin.pathname !== '/' || origin.search || origin.hash) stop('CAL_PORTAL_ORIGIN must be a plain https address.');
  if (!/^[a-z]{20}$/.test(env.CAL_SUPABASE_REF || '')) stop('CAL_SUPABASE_REF is missing or is not a project ref.');
  if (!/^sb_publishable_[\w-]{20,}$/.test(env.CAL_SUPABASE_PUBLISHABLE_KEY || '')) stop('CAL_SUPABASE_PUBLISHABLE_KEY must be a publishable key, never a secret one.');
  if (!/^[A-Za-z0-9_-]{32,}$/.test(env.CAL_INSTANCE_ID || '')) stop('CAL_INSTANCE_ID is missing or too short.');
  if (!/^[A-Za-z0-9_+/=-]{32,}$/.test(env.CAL_COOKIE_KEY || '')) stop('CAL_COOKIE_KEY is missing or too short.'); // the host generates it, in base64
  if (env.CAL_COOKIE_KEY === env.CAL_INSTANCE_ID) stop('every secret must be different.');
  const port = Number(env.PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) stop('PORT is missing.');
  const api = `https://${env.CAL_SUPABASE_REF}.supabase.co`;
  return Object.freeze({
    origin: origin.origin, host: origin.host, port, listen: '0.0.0.0',
    hosted: true, issuer: 'Cal Ergonomics (test)', banner: 'Private test. Leads are real; everything else is made up.',
    peopleKey: peopleKey(env), mail: mail(env), restURL: api + '/rest/v1', authURL: api + '/auth/v1', apiKey: env.CAL_SUPABASE_PUBLISHABLE_KEY,
    cookieKey: env.CAL_COOKIE_KEY, instanceId: env.CAL_INSTANCE_ID,
  });
}

export function loadConfig(file = ENV_FILE) {
  if (process.env.CAL_PORTAL_ENV === 'hosted-test') return validateHosted(process.env);
  let text;
  try { text = readFileSync(file, 'utf8'); }
  catch { throw new Error('Cal portal refused to start: portal/.env.local is missing. Run: node portal/scripts/stack.mjs up'); }
  return validate(parseEnv(text));
}
