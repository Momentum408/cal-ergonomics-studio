// The public site as the portal serves it: node portal/test/public.browser.mjs
// Browse as a guest, configure, sign in, come back to the same thing, save, reopen, ask once, get a proposal, and land on
// the right dashboard. Every role, on a phone and a desktop.
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {cfg, createPerson, enrolMfa, must, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright'), run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, ok = t => console.log('✓ ' + t), shots = new URL('../.tmp/shots/public/', import.meta.url).pathname; mkdirSync(shots, {recursive: true});
const make = async (who, name, company, kind) => { const p = await createPerson({email: `${who}.${run}@public.test`, password: randomBytes(12).toString('hex'), name}); if (company) { p.company = await must(rpc(p.token, 'create_company', {p_name: company})); if (kind) sql(`update portal.companies set kind = '${kind}' where id = '${p.company}'`); } return p; };
const [ana, dee, dan, rae0, eli0, ada0] = await Promise.all([make('ana', 'Ana North', 'Northlight Clinic'), make('dee', 'Dee Alder', 'Alder Studio', 'design'), make('dan', 'Dan Harbor', 'Harbor Supply', 'dealer'), make('rae', 'Rae Rep'), make('eli', 'Eli Executive'), make('ada', 'Ada Admin')]);
const [rae, eli, ada] = await Promise.all([rae0, eli0, ada0].map(enrolMfa)); for (const [p, r] of [[rae, 'rep'], [eli, 'executive'], [ada, 'admin']]) sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${r}')`);
const browser = await chromium.launch(), problems = [];
const device = async (w = 1280, h = 860) => { const c = await browser.newContext({viewport: {width: w, height: h}, acceptDownloads: true}), p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => problems.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /Content Security|Refused/.test(m.text())) problems.push(m.text()); }); return p; };
const fits = async (p, what) => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), what + ' scrolls sideways'), shot = (p, n) => p.screenshot({path: shots + n + '.png'}), path = p => new URL(p.url()).pathname;
const door = p => p.locator('.site-head [data-portal-link]'), knock = async p => { if (!await door(p).isVisible()) await p.click('.sh-menu'); await door(p).click(); };
const signIn = async (p, who) => { await p.waitForURL(/\/portal\/login/); await p.fill('[name=email]', who.email); await p.fill('[name=password]', who.password); await p.click('main .btn'); if (who.secret) { await p.waitForURL('**/portal/mfa*'); await p.fill('[name=code]', totp(who.secret)); await p.click('main .btn'); } };

try {
  // ---------- guest to proposal, on a phone ----------
  const phone = await device(390, 844); await phone.goto(at('/')); await phone.click('.sh-menu'); assert.equal(await door(phone).textContent(), 'Sign in'); await shot(phone, '01-menu'); await phone.click('.site-head nav a:text-is("Product Library")'); await phone.waitForURL('**/products/index.html');
  await phone.goto(at('/products/truly/index.html?m=TY608&qty=4')); await phone.waitForFunction(() => window.calBoard && document.querySelector('[data-portal-link]')); const before = await phone.evaluate(() => location.pathname + location.search + location.hash); assert.equal((await phone.context().cookies()).length, 0, 'guests get no cookie');
  await knock(phone); assert.match(await phone.locator('main').innerText(), /back to the page you were on/); await fits(phone, 'sign in'); await signIn(phone, ana); await phone.waitForURL('**/products/truly/**'); assert.equal(await phone.evaluate(() => location.pathname + location.search + location.hash), before, 'back at the same configuration');
  await phone.waitForFunction(() => document.querySelector('[data-portal-link]').textContent === 'Dashboard'); assert.match(await phone.locator('main').innerText(), /TY608/); ok('a guest signs in from a configured product and comes back to the same model and quantity');
  await phone.goto(at('/products/om5-active/index.html#builder')); await phone.waitForFunction(() => window.calBoard); await phone.fill('#bld-qty', '6'); await phone.click('[data-bld-add]'); await phone.waitForFunction(() => window.calBoard.items.length === 1);
  await phone.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await phone.click('.sh-board'); await phone.fill('.board-project input', 'Level 3'); await phone.click('[data-portal-save]'); await phone.waitForURL('**/portal/save'); await phone.waitForSelector('[data-save-form]:not([hidden])'); await phone.click('[data-save-form] .btn'); await phone.waitForURL(/\/p\/[0-9a-f-]{36}/); const project = path(phone); await shot(phone, '02-project');
  await phone.goto(at('/')); await knock(phone); await phone.waitForURL(`**/portal/c/${ana.company}`); assert.match(await phone.locator('main').innerText(), /Level 3/); await fits(phone, 'client home'); await shot(phone, '03-home');
  await phone.goto(at(project)); await phone.click('[data-open-project]'); await phone.waitForURL('**/products/index.html*'); await phone.waitForFunction(() => window.calBoard?.items[0]?.qty === 6); ok('save from the header board, find it on the dashboard, and open it again on the site');
  await phone.goto(at(project)); await fits(phone, 'project'); await phone.click('text=Submit quote request'); await phone.waitForURL(/\/r\/[0-9a-f-]{36}/); const rid = path(phone).split('/').pop();
  await must(rpc(rae.token, 'claim_request', {p_request: rid})); const rep = await device(); await rep.goto(at('/')); await knock(rep); await signIn(rep, rae); await rep.waitForURL('**/portal/team'); await rep.goto(at(`/portal/team/r/${rid}`)); await rep.locator('[name^=net_]').first().fill('610'); await rep.click('main button:has-text("Save draft")'); await rep.click('main button:has-text("Send proposal to client")'); await rep.waitForSelector('text=Prepare a new revision');
  await phone.goto(at('/products/index.html')); await knock(phone); await phone.waitForURL(`**/portal/c/${ana.company}`); assert.match(await phone.locator('main').innerText(), /Answer the proposal for “Level 3”[\s\S]*\$3,660/); await phone.click('text=Review and answer'); await phone.waitForSelector('.answer'); await fits(phone, 'proposal'); await shot(phone, '04-proposal'); ok('one request, a proposal from the rep, and the client reaches it from any public page');

  // ---------- each account goes to its own home ----------
  for (const [who, to, see] of [[dee, `/portal/c/${dee.company}`, 'Spec boards'], [dan, `/portal/c/${dan.company}`, 'Customer quotes'], [eli, '/portal/executive', 'Pipeline'], [ada, '/portal/admin', 'People and access']]) {
    const p = await device(who === dan ? 390 : 1280, 844); await p.goto(at('/resources/index.html')); await p.waitForFunction(() => document.querySelector('[data-portal-link]')); await knock(p); await signIn(p, who); await p.waitForURL('**' + to); assert.ok((await p.locator('body').innerText()).includes(see), see);
    await p.click('.who summary'); await p.click('.who-menu a:text-is("3D Studio")'); await p.waitForURL('**/catalogue/index.html*', {waitUntil: 'commit'}); await p.waitForFunction(() => document.querySelector('[data-portal-link]')?.textContent === 'Dashboard'); await fits(p, 'studio'); await knock(p); await p.waitForURL('**' + to); await p.context().close();
  } ok('designer, dealer, executive and admin land on their own home, and move between it and the 3D Studio');

  // ---------- nothing leads off the site, and rates stay apart ----------
  const p = await device(); for (const bad of ['//evil.test/', 'https://evil.test/', '/\\evil.test', '/products/truly/../../portal/logout', '/portal/login?next=//evil.test', '/products/truly/?board=abc', '/tools/', '/products//evil.test/', '/%2f%2fevil.test/']) { await p.goto(at('/portal/login?next=' + encodeURIComponent(bad))); assert.equal(await p.locator('[name=next]').count(), 0, bad); }
  for (const f of ['/products/truly/index.html', '/spaces/index.html', '/']) { const html = await phone.evaluate(f => fetch(f).then(r => r.text()), f); assert.doesNotMatch(html, /3,660|Level 3|Ana North/, f); } const guest = await device(); await guest.goto(at('/products/index.html')); assert.equal(await guest.evaluate(() => (window.calBoard?.items || []).length), 0); ok('sign-in only returns to this site, and public pages carry nobody’s name, project or price');

  // ---------- print ----------
  await phone.goto(at(`/portal/c/${ana.company}/r/${rid}`)); await phone.emulateMedia({media: 'print'}); assert.equal(await phone.locator('header.top').isVisible(), false); assert.match(await phone.locator('main').innerText(), /3,660/); await phone.goto(at('/products/truly/index.html')); assert.equal(await phone.locator('.site-head').isVisible(), false); ok('printed pages leave the menus out');
  assert.deepEqual(problems, []); ok('no page errors and no content policy violations');
} catch (e) { console.error(e.message.slice(0, 1200), '\n', e.stack.split('\n').find(l => l.includes('public.browser')), '\npage problems:', problems); let n = 0; for (const c of browser.contexts()) for (const p of c.pages()) await shot(p, 'failed-' + n++).catch(() => {}); process.exitCode = 1; }
await browser.close();
