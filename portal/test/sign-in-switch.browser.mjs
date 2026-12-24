// The authenticator switch, in a real browser: node portal/test/sign-in-switch.browser.mjs
// Run it on its own: while the switch is off, it is off for everyone on this stack. It is always turned back on.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {cfg, createPerson, enrolMfa, rest, signIn, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright'), run = randomBytes(3).toString('hex'), pw = randomBytes(12).toString('hex'), next = randomBytes(12).toString('hex'), at = p => cfg.origin + p;
const turn = on => sql(`update portal_private.sign_in set two_step = ${on}`), rep = await enrolMfa(await createPerson({email: `rep.${run}@switch.test`, password: pw, name: 'Rae'})), client = await createPerson({email: `client.${run}@switch.test`, password: pw, name: 'Ana'});
sql(`insert into portal.staff_roles (user_id, role) values ('${rep.id}', 'rep')`);
const roles = async () => (await rest((await signIn(rep.email, pw)).access_token, 'staff_roles?select=role')).body.length;
const browser = await chromium.launch(), page = await browser.newPage(); page.setDefaultTimeout(8000);
const login = async password => { await page.context().clearCookies(); await page.goto(at('/portal/login')); await page.fill('[name=email]', rep.email); await page.fill('[name=password]', password); await page.click('main .btn'); await page.waitForURL(u => u.pathname !== '/portal/login'); return new URL(page.url()).pathname; };
try {
  assert.equal(await roles(), 0, 'on: a password alone opens nothing'); assert.equal(await login(pw), '/portal/mfa');
  turn(false);
  assert.equal(await roles(), 1); assert.match(await login(pw), /^\/portal\/team/); assert.equal((await page.goto(at('/portal/team/leads'))).status(), 200);
  await page.goto(at('/portal/security')); assert.match(await page.textContent('main'), /Turned off for this test/);
  assert.equal((await rest(client.token, 'staff_roles?select=role')).body.length, 0, 'a client gains nothing');
  // a stolen password can't change the password
  await page.goto(at('/portal/password')); await page.fill('[name=current]', pw); await page.fill('[name=password]', next); await page.click('main .btn'); await page.waitForURL(u => u.pathname === '/portal/mfa');
  await page.fill('[name=code]', totp(rep.secret, Date.now() + 30000)); await page.click('main .btn'); await page.waitForURL('**/portal/password'); await page.fill('[name=current]', pw); await page.fill('[name=password]', next); await page.click('main .btn'); await page.waitForURL('**/portal/security');
  assert.match(await login(next), /^\/portal\/team/);
  turn(true);
  await page.goto(at('/portal/team/leads')); assert.equal(new URL(page.url()).pathname, '/portal/login', 'on again: that session ends'); assert.equal(await login(next), '/portal/mfa');
  console.log('✓ the authenticator step can be switched off and on, and a password change still needs it');
} finally { turn(true); await browser.close(); }
