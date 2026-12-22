// The portal's only configuration source. It fails closed: a missing value, or any value that is not
// this Cal-only local stack, stops the process. There are no defaults and no fallbacks, and the general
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
  return Object.freeze({
    origin: env.CAL_PORTAL_ORIGIN, host: new URL(env.CAL_PORTAL_ORIGIN).host, port: 4810,
    restURL: env.CAL_REST_URL, authURL: env.CAL_AUTH_URL, inboxURL: env.CAL_INBOX_URL,
    cookieKey: env.CAL_COOKIE_KEY, instanceId: env.CAL_INSTANCE_ID,
  });
}

export function loadConfig(file = ENV_FILE) {
  let text;
  try { text = readFileSync(file, 'utf8'); }
  catch { throw new Error('Cal portal refused to start: portal/.env.local is missing. Run: node portal/scripts/stack.mjs up'); }
  return validate(parseEnv(text));
}
