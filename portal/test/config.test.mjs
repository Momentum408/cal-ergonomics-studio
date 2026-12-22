import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EXPECTED, loadConfig, validate} from '../server/config.mjs';

const good = {...EXPECTED, CAL_DB_PASSWORD: 'a'.repeat(40), CAL_JWT_SECRET: 'b'.repeat(40), CAL_COOKIE_KEY: 'c'.repeat(40), CAL_INSTANCE_ID: 'd'.repeat(40)};
test('a complete Cal-only config is accepted', () => assert.equal(validate(good).port, 4810));
test('every missing value stops the start', () => {
  for (const key of Object.keys(good)) assert.throws(() => validate({...good, [key]: undefined}), new RegExp(key));
});
test('any cloud or foreign address stops the start', () => {
  assert.throws(() => validate({...good, CAL_AUTH_URL: 'https://example.supabase.co/auth/v1'}), /CAL_AUTH_URL/);
  assert.throws(() => validate({...good, CAL_REST_URL: 'http://127.0.0.1:54321'}), /CAL_REST_URL/);
  assert.throws(() => validate({...good, CAL_PORTAL_ENV: 'production'}), /CAL_PORTAL_ENV/);
});
test('reused secrets and a missing file stop the start', () => {
  assert.throws(() => validate({...good, CAL_COOKIE_KEY: good.CAL_JWT_SECRET}), /different/);
  assert.throws(() => loadConfig('/nonexistent/.env.local'), /missing/);
});
