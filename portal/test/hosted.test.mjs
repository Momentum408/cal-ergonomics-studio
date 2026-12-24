import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateHosted} from '../server/config.mjs';
import {backend} from '../server/backend.mjs';
import {invite, setupSQL} from '../scripts/hosted.mjs';

const good = {CAL_PORTAL_ORIGIN: 'https://portal.example', CAL_SUPABASE_REF: 'a'.repeat(20), CAL_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + 'x'.repeat(30), CAL_COOKIE_KEY: 'c'.repeat(40), CAL_INSTANCE_ID: 'd'.repeat(40), PORT: '10000'};
test('the online test takes one project and an https address', () => {
  const cfg = validateHosted(good);
  assert.equal(cfg.restURL, `https://${good.CAL_SUPABASE_REF}.supabase.co/rest/v1`);
  assert.equal(cfg.host, 'portal.example');
});
test('every missing value stops the online test', () => { for (const key of Object.keys(good)) assert.throws(() => validateHosted({...good, [key]: undefined}), /refused/); });
test('secret keys, plain http and paths are refused', () => {
  for (const bad of [{CAL_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_' + 'x'.repeat(30)}, {CAL_PORTAL_ORIGIN: 'http://portal.example'}, {CAL_PORTAL_ORIGIN: 'https://portal.example/a'}, {CAL_SUPABASE_REF: 'evil.example/aaaaaaaa'}, {CAL_COOKIE_KEY: good.CAL_INSTANCE_ID}])
    assert.throws(() => validateHosted({...good, ...bad}), /refused/);
});
test('hosted calls carry the public key and our schema', async t => {
  let sent; t.mock.method(globalThis, 'fetch', async (url, o) => { sent = {url, ...o}; return new Response('true'); });
  await backend(validateHosted(good)).rpc(null, 'is_instance', {});
  assert.equal(sent.headers.apikey, good.CAL_SUPABASE_PUBLISHABLE_KEY); assert.equal(sent.headers['content-profile'], 'portal'); assert.equal(sent.headers.authorization, undefined);
});
test('set-up and invitations refuse anything that could change the SQL', () => {
  assert.throws(() => setupSQL("x'; drop")); assert.throws(() => invite("a'b@c.test", 'https://portal.example')); assert.throws(() => invite('a@c.test', 'https://portal.example', ['owner']));
  assert.match(setupSQL('d'.repeat(40)), /0010_leads\.sql/);
});
