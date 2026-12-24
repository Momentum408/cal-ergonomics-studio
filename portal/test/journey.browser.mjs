// The first milestone in a real browser, against the running portal: node portal/test/journey.browser.mjs
// Each person has a separate browser profile. Screenshots go to portal/.tmp/shots. Needs Playwright.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {request} from 'node:http';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, mailLink, must, rest, rpc, signIn, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), pw = () => randomBytes(12).toString('hex'), at = p => cfg.origin + p;
const browser = await chromium.launch(), problems = [];
// a request made outside the page, with that person's cookie, so headers can be forged
const raw = async (page, path, headers) => { const cookie = (await page.context().cookies(at('/portal/'))).map(c => `${c.name}=${c.value}`).join('; ');
  return new Promise((done, fail) => request({host: '127.0.0.1', port: 4810, method: 'POST', path, headers: {host: new URL(cfg.origin).host, cookie, ...headers}}, r => { r.resume(); done(r.statusCode); }).on('error', fail).end()); };
let step = 0;
const ok = msg => console.log(`✓ ${String(++step).padStart(2)} ${msg}`);
async function device(size = {width: 1280, height: 900}) {
  const page = await (await browser.newContext({viewport: size, deviceScaleFactor: 2})).newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(`${page.url()}: ${e.message}`));
  page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(`${page.url()}: ${m.text()}`); });
  return page;
}
const shot = (page, name, fullPage = true) => page.screenshot({path: `${shots}${name}.png`, fullPage});
const board = page => page.evaluate(() => JSON.parse(localStorage.getItem('cal-project-board-v1') || '[]'));
const h1 = page => page.locator('h1').innerText();
async function login(page, p, {secret} = {}) {
  await page.goto(at('/portal/login'));
  await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn');
  if (secret) { await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(secret)); await page.click('main .btn'); }
  await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
}

// People who already exist: the second company, and a Cal team with two-step sign-in
const make = (who, name) => createPerson({email: `${who}.${run}@${who === 'sol' ? 'southbay' : 'cal-team'}.test`, password: pw(), name});
let [sol, rae, eli, ada] = await Promise.all([make('sol', 'Sol South'), make('rae', 'Rae Rep'), make('eli', 'Eli Executive'), make('ada', 'Ada Admin')]);
await must(rpc(sol.token, 'create_company', {p_name: 'Southbay Labs'}));
[eli, ada] = await Promise.all([enrolMfa(eli), enrolMfa(ada)]);
for (const [p, r] of [[eli, 'executive'], [ada, 'admin']]) sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${r}')`);

try {
  // ---------- guest ----------
  const laptop = await device();
  await laptop.goto(at('/catalogue/index.html#truly/inspect'));
  const add = async (tile, qtyLabel) => {
    await laptop.click(`.tile[data-index="${tile}"]`); await laptop.selectOption('#board-space', 'corporate'); await laptop.click('#board-add-btn');
    await laptop.waitForFunction(n => JSON.parse(localStorage.getItem('cal-project-board-v1') || '[]').length === n, qtyLabel);
  };
  await laptop.waitForSelector('.tile[data-index="0"]'); await add(0, 1); await add(4, 2);
  await laptop.goto(at('/products/om5-active/index.html#builder'));
  await laptop.fill('#bld-qty', '40'); await laptop.click('[data-bld-add]');
  await laptop.evaluate(() => window.calBoard.open());
  await laptop.fill('.board-project input', 'Second floor');
  await laptop.locator('.board-qty input').first().fill('12'); await laptop.locator('.board-qty input').first().press('Tab');
  await laptop.locator('.board-note-d summary').first().click(); await laptop.locator('.board-note').first().fill('Tag L2-A <b>near window</b>'); await laptop.locator('.board-note').first().press('Tab');
  const guestBoard = await board(laptop);
  assert.equal(guestBoard.length, 3); assert.notEqual(guestBoard[0].cfg.spec, guestBoard[1].cfg.spec); assert.deepEqual(guestBoard.map(i => i.qty), [12, 1, 40]);
  assert.ok(guestBoard[0].cfg.unit > 0); assert.equal(guestBoard[2].cfg.unit, null);
  assert.equal((await laptop.context().cookies()).length, 0, 'guests get no cookie');
  await shot(laptop, '01-guest-board', false);
  ok('a guest configures two different Truly chairs and an OM5 Active, with no login and no cookie');

  // ---------- account ----------
  const ana = {email: `ana.${run}@northlight.test`, password: pw()};
  assert.equal(await laptop.textContent('[data-portal-save]'), 'Create an account to save'); assert.match(await laptop.textContent('.board-head p'), /Not saved yet/);
  await laptop.click('[data-portal-save]'); await laptop.waitForURL('**/portal/signup?next=/portal/save'); await shot(laptop, '02-sign-up');
  await laptop.fill('[name=email]', ana.email); await laptop.fill('[name=password]', ana.password); await laptop.click('main .btn');
  assert.equal(await h1(laptop), 'Check your email');
  const early = await device(); await early.goto(at('/portal/login')); await early.fill('[name=email]', ana.email); await early.fill('[name=password]', ana.password); await early.click('main .btn');
  assert.match(await early.locator('.error').innerText(), /Confirm your email/);
  const mail = await mailLink(ana.email); await laptop.goto(mail.link); await laptop.goto(mail.link); await laptop.click('main .btn');
  await laptop.waitForURL('**/portal/welcome');
  await laptop.fill('[name=name]', 'Ana North'); await laptop.fill('[name=company]', 'Northlight Clinic'); await laptop.click('main .form .btn');
  await laptop.waitForURL('**/portal/save'); await laptop.waitForSelector('[data-save-form]:not([hidden])'); assert.match(await laptop.locator('main').innerText(), /team can see it[\s\S]*may reach out/);
  await laptop.goto(at('/portal/')); await laptop.waitForURL('**/portal/c/*'); const studio = new URL(laptop.url()).pathname;
  await laptop.locator('[data-local-board]').waitFor(); assert.match(await laptop.locator('main').innerText(), /Start your first project/, 'nothing is saved without asking');
  await early.goto(mail.link); await early.click('main .btn'); assert.match(await early.locator('.error').innerText(), /expired or was already used/);
  ok('sign-up needs the emailed link; opening it does not spend it, using it does');

  // ---------- save, second device ----------
  await laptop.click('[data-local-board] a'); await shot(laptop, '03-save-board');
  await laptop.dblclick('[data-save-form] .btn'); await laptop.waitForURL('**/p/*'); const project = new URL(laptop.url()).pathname;
  assert.equal(await laptop.locator('main .line').count(), 3); assert.equal(await laptop.locator('.line .line-note b').count(), 1, 'the note stays text, not markup');
  await shot(laptop, '04-saved-project');
  await laptop.goto(at(studio)); assert.equal(await laptop.locator('.cards > li').count(), 1, 'a double click saves one project');
  const phone = await device({width: 390, height: 844});
  await login(phone, ana); await phone.goto(at(project)); await shot(phone, '05-phone-project');
  await phone.click('[data-open-project]'); await phone.waitForURL('**/products/index.html*');
  await phone.waitForFunction(() => window.calBoard?.items.length === 3); // the board appears once the account is confirmed
  assert.deepEqual(await board(phone), guestBoard);
  await phone.waitForSelector('dialog.board[open]'); await phone.waitForFunction(() => /Saved to your dashboard/.test(document.querySelector('.board-head p').textContent)); await shot(phone, '06-phone-board', false);
  ok('the board saves on request and opens on a second device exactly as it was');

  await phone.locator('.board-qty input').nth(1).fill('3'); await phone.locator('.board-qty input').nth(1).press('Tab'); await phone.click('[data-portal-save]');
  await phone.waitForFunction(() => /Version 2/.test(document.querySelector('[data-portal-save]').parentElement.textContent));
  await laptop.goto(at('/products/index.html')); await laptop.waitForFunction(() => window.calBoard?.items.length === 3); await laptop.evaluate(() => window.calBoard.open());
  await laptop.locator('.board-qty input').nth(1).fill('9'); await laptop.locator('.board-qty input').nth(1).press('Tab'); await laptop.click('[data-portal-save]');
  await laptop.waitForFunction(() => /changed on another device/.test(document.querySelector('[data-portal-save]').parentElement.textContent));
  assert.equal((await board(laptop))[1].qty, 9, 'the refused change is still on screen');
  ok('a stale laptop cannot overwrite the newer version saved from the phone');

  // ---------- one request ----------
  await laptop.goto(at(project)); await laptop.fill('[name=message]', 'We move in March.'); await laptop.dblclick('form[data-once] .btn'); await laptop.waitForURL('**/r/*');
  const requestPath = new URL(laptop.url()).pathname, rid = requestPath.split('/').pop();
  await laptop.goto(at(studio + '/projects')); assert.equal(await laptop.locator('tbody tr').count(), 1);
  await phone.goto(at(project)); assert.equal(await phone.locator('[name=message]').count(), 0, 'no second submit from the other device');
  ok('a double click and a second device still make one quote request');

  // ---------- other company ----------
  const other = await device(); await login(other, sol);
  for (const path of [studio, studio + '/projects', project, requestPath, studio + '/people', '/portal/team', `/portal/team/r/${rid}`, '/portal/executive', '/portal/executive/pipeline.csv', '/portal/team/requests', `/portal/executive/r/${rid}`, '/portal/admin', '/portal/admin/audit', `/portal/api/projects/${project.split('/').pop()}`]) {
    const r = await other.goto(at(path)); assert.equal(r.status(), 404, path); assert.doesNotMatch(await other.content(), /Northlight|Second floor|Ana North/, path);
  }
  const forged = await other.evaluate(async ([c, p]) => (await fetch('/portal/api/save', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({company: c, project: p, version: 2, name: 'x', items: [{id: 'truly', qty: 1}]})})).status, [studio.split('/').pop(), project.split('/').pop()]);
  assert.equal(forged, 404); await other.goto(at(requestPath)); await shot(other, '07-other-company-denied');
  for (const [headers, status] of [[{origin: 'http://evil.test'}, 403], [{}, 403], [{origin: cfg.origin, 'sec-fetch-site': 'cross-site'}, 403], [{origin: cfg.origin, host: '127.0.0.1:4810'}, 421]]) assert.equal(await raw(other, '/portal/logout', headers), status, 'changes need this exact origin and host');
  ok('the second company is refused on every client, staff, executive, admin and API address');
  await laptop.goto(at('/portal/team')); assert.equal(await h1(laptop), 'We could not find that'); ok('the client is refused on staff pages');

  // ---------- staff access ----------
  const repDesk = await device(); await login(repDesk, rae); await repDesk.goto(at('/portal/security')); await repDesk.click('main form .btn');
  const secret = await repDesk.locator('[data-secret]').innerText(); assert.ok(await repDesk.locator('.qr').evaluate(i => i.complete && i.naturalWidth > 0)); await repDesk.screenshot({path: `${shots}08-two-step-setup.png`, mask: [repDesk.locator('.qr'), repDesk.locator('[data-secret]')]});
  await repDesk.fill('[name=code]', totp(secret)); await repDesk.click('main .form .btn'); await repDesk.waitForSelector('.badge.won');
  const adminDesk = await device(); await login(adminDesk, ada, {secret: ada.secret}); await adminDesk.waitForURL('**/portal/admin');
  const row = adminDesk.locator('tr', {hasText: rae.email}); await row.locator('select').selectOption('rep'); await row.locator('.btn').click(); await adminDesk.waitForSelector(`tr:has-text("${rae.email}") .badge:text-is("Rep")`);
  assert.equal(await adminDesk.locator('tr', {hasText: ada.email}).locator('button').count(), 0, 'no controls on your own row'); await shot(adminDesk, '09-admin', false);
  ok('a new rep sets up two-step sign-in, then an admin gives them access');

  // ---------- rep ----------
  await repDesk.goto(at('/portal/')); await repDesk.waitForURL('**/portal/team');
  await repDesk.goto(at(`/portal/team/r/${rid}`)); await repDesk.click('text=Take this request'); await repDesk.waitForSelector('[name=intro]');
  await repDesk.locator('.internal textarea').fill('Margin is tight on the green ones'); await repDesk.click('main button:has-text("Save note")'); await repDesk.waitForSelector('.internal .thread');
  await repDesk.fill('[name=intro]', 'Thanks Ana. Pricing for the two Truly builds is below.'); const nets = repDesk.locator('[name^=net_]'); await nets.nth(0).fill('905.50'); await nets.nth(1).fill('930');
  await repDesk.locator('[name^=note_]').nth(2).fill('Waiting on the factory'); await repDesk.click('main button:has-text("Save draft")'); await repDesk.waitForSelector('.proposal');
  await laptop.goto(at(requestPath)); assert.equal(await laptop.locator('main .line').count(), 3); assert.doesNotMatch(await laptop.content(), /905\.50|Margin is tight|Proposal, revision/, 'drafts and notes stay inside');
  await shot(repDesk, '10-rep-draft'); await repDesk.click('main button:has-text("Send proposal to client")'); await repDesk.waitForSelector('text=Prepare a new revision');
  await repDesk.locator('[action$="/update"] textarea').fill('Your proposal is ready. OM5 pricing follows this week.'); await repDesk.click('main button:has-text("Post update")'); await repDesk.waitForSelector('.thread .mine');
  ok('the rep takes the request, keeps a private note, drafts, sends and updates the client');

  // ---------- client and executive ----------
  await laptop.goto(at(requestPath)); const text = await laptop.locator('main').innerText();
  assert.match(text, /\$13,656/); assert.match(text, /1 line still price on request/); assert.match(text, /OM5 pricing follows this week/); assert.doesNotMatch(await laptop.content(), /Margin is tight/); await shot(laptop, '11-client-proposal');
  await phone.goto(at(requestPath)); await shot(phone, '12-phone-proposal');
  ok('the client sees the proposal ($13,656 for the priced lines, OM5 still on request) and the update');
  const boss = await device(); await login(boss, eli, {secret: eli.secret}); await boss.waitForURL('**/portal/executive'); await shot(boss, '13-executive');
  assert.ok(await boss.locator('tr', {hasText: 'Northlight Clinic'}).count()); await boss.goto(at(`/portal/executive/r/${rid}`)); assert.equal(await boss.locator('main form').count(), 0, 'nothing to press'); await shot(boss, '14-executive-request');
  assert.equal((await boss.goto(at('/portal/admin'))).status(), 404); ok('the executive sees the opportunity, read-only, and has no admin access');

  // ---------- a change saved after the request ----------
  await phone.goto(at('/products/index.html')); await phone.waitForFunction(() => window.calBoard?.items.length === 3); await phone.evaluate(() => window.calBoard.open());
  await phone.locator('.board-qty input').nth(0).fill('18'); await phone.locator('.board-qty input').nth(0).press('Tab'); await phone.click('[data-portal-save]');
  await phone.waitForFunction(() => /Version 3 is in your dashboard\. Request \d+ is updated for your rep\./.test(document.querySelector('[data-portal-save]').parentElement.textContent)); await shot(phone, '14b-phone-board-saved', false);
  await repDesk.goto(at('/portal/team')); assert.match(await repDesk.locator('main').innerText(), /Send a new proposal for request \d+[\s\S]*12 to 18/); await shot(repDesk, '14c-rep-day');
  await repDesk.goto(at(`/portal/team/r/${rid}`)); assert.match(await repDesk.locator('#changes').innerText(), /12 to 18[\s\S]*/); assert.equal(await repDesk.locator('[name^=net_]').nth(0).inputValue(), '905.5', 'the price carries over'); assert.match(await repDesk.locator('.proposal').innerText(), /\$13,656/, 'the sent proposal is as it was sent'); await shot(repDesk, '14d-rep-change');
  await phone.goto(at(requestPath)); assert.match(await phone.locator('#changes').innerText(), /12 to 18/); assert.equal(await phone.locator('[value=approved]').count(), 0, 'no approving the old quantity'); await shot(phone, '14e-phone-change');
  await laptop.goto(at(project)); assert.match(await laptop.locator('main aside').innerText(), /Your rep can see the change/); await shot(laptop, '14f-project-changed');
  // the rep has the form open while the client saves again: the typed price is kept, nothing is saved for the wrong quantity
  await repDesk.locator('[name^=net_]').nth(0).fill('899'); await phone.goto(at('/products/index.html')); await phone.waitForFunction(() => window.calBoard?.items.length === 3); await phone.evaluate(() => window.calBoard.open());
  await phone.locator('.board-qty input').nth(0).fill('20'); await phone.locator('.board-qty input').nth(0).press('Tab'); await phone.click('[data-portal-save]'); await phone.waitForFunction(() => /Version 4/.test(document.querySelector('[data-portal-save]').parentElement.textContent));
  await repDesk.click('main button:has-text("Save draft")'); await repDesk.waitForSelector('.error'); assert.match(await repDesk.locator('.error').innerText(), /changed this request while you were pricing/); assert.equal(await repDesk.locator('[name^=net_]').nth(0).inputValue(), '899');
  await repDesk.click('main button:has-text("Save draft")'); await repDesk.click('main button:has-text("Send proposal to client")'); await repDesk.waitForSelector('text=Prepare a new revision');
  await laptop.goto(at(requestPath)); assert.match(await laptop.locator('.proposal').first().innerText(), /\$20,770/); assert.equal(await laptop.locator('[action$="/answer"]').count() > 0, true);
  ok('a new quantity reaches the rep at once, the sent proposal keeps its price, and a new revision covers the change');

  // ---------- recovery, switching, signing out ----------
  const lost = await device(); await lost.goto(at('/portal/recover')); const since = Date.now() - 1500; await lost.fill('[name=email]', ana.email); await lost.click('main .btn');
  const reset = await mailLink(ana.email, since); assert.match(reset.subject, /Reset/); await lost.goto(reset.link); await lost.click('main .btn'); await lost.waitForURL('**/portal/password');
  await lost.goto(at(project)); assert.match(lost.url(), /password$/, 'a reset link opens nothing else first'); ana.password = pw(); await lost.fill('[name=password]', ana.password); await lost.click('main .btn'); await lost.waitForURL('**/portal/security');
  await laptop.goto(at(project)); assert.match(laptop.url(), /login/, 'other devices are signed out'); ok('password recovery works once and signs out other devices');
  await phone.goto(at('/portal/login')); await login(phone, sol); await phone.goto(at('/products/index.html')); await phone.waitForSelector('[data-portal-link]', {state: 'attached'}); assert.deepEqual(await board(phone), [], "the next person does not see Ana's board");
  await login(phone, ana); await phone.goto(at(project)); await phone.click('[data-open-project]'); await phone.waitForFunction(() => window.calBoard?.items.length === 3);
  const tab = await phone.context().newPage(); await tab.goto(at('/products/index.html')); await tab.waitForFunction(() => window.calBoard?.items.length === 3);
  await phone.goto(at(project)); const mine = await phone.evaluate(() => document.body.dataset.owner); await phone.click('.who summary'); await phone.click('[data-logout] button'); await phone.waitForURL('**/signed-out');
  // what the other tab writes as a guest, and Sol's own locked entry, may be there; nothing of Ana's may
  assert.deepEqual(await phone.evaluate(o => Object.keys(localStorage).filter(k => k.includes(o) || /board|spec|portal-for|portal-held/.test(k)), mine), []); await tab.waitForFunction(() => window.calBoard?.items.length === 0); assert.equal(await tab.evaluate(() => window.calBoard.items.length), 0, 'other tabs forget it too');
  assert.equal((await phone.context().cookies()).length, 0); await phone.goBack(); assert.doesNotMatch(await phone.content(), /Second floor/); await shot(phone, '15-signed-out', false);
  ok('switching accounts and signing out leave no board, page or cookie behind');
  const rows = await must(rest((await signIn(ana.email, ana.password)).access_token, 'quote_requests?select=number')); assert.equal(rows.length, 1);
  assert.deepEqual(problems, []); ok('no page errors and no content policy violations');
} catch (e) {
  for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await p.screenshot({path: `${shots}failed-${i}.png`}).catch(() => {});
  console.error(e.message, e.stack.split('\n').find(l => l.includes('journey.browser'))); console.error('page problems:', problems); process.exitCode = 1;
} finally { await browser.close(); }
