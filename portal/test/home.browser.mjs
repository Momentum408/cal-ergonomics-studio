// The dashboards as five people use them, end to end: node portal/test/home.browser.mjs
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/home.
import assert from 'node:assert/strict';
import {mkdirSync, readFileSync} from 'node:fs';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, must, rest, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/home/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [];
let step = 0; const ok = m => console.log(`✓ ${String(++step).padStart(2)} ${m}`);
const make = async (who, name, company) => { const p = await createPerson({email: `${who}.${run}@home.test`, password: randomBytes(12).toString('hex'), name}); if (company) p.company = await must(rpc(p.token, 'create_company', {p_name: company})); return p; };
async function device(size = {width: 1280, height: 900}) {
  const page = await (await browser.newContext({viewport: size, deviceScaleFactor: 2, reducedMotion: 'reduce'})).newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(`${page.url()}: ${e.message}`)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); return page;
}
async function login(page, p, to) {
  await page.goto(at(to || '/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn');
  if (p.secret) { await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); } await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
}
const path = page => new URL(page.url()).pathname, shot = (page, name) => page.screenshot({path: `${shots}${name}.png`, fullPage: true}), next = page => page.locator('.next li b').allInnerTexts();
const fits = async (page, name) => { for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 800}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${name} at ${width}`); } };

const [ana, dee, dan, rae0, rio0, eli0, ada0] = await Promise.all([make('ana', 'Ana North', 'Northlight Clinic'), make('dee', 'Dee Alder', 'Alder Studio'), make('dan', 'Dan Harbor', 'Harbor Supply'), make('rae', 'Rae Rep'), make('rio', 'Rio Rep'), make('eli', 'Eli Executive'), make('ada', 'Ada Admin')]);
const [rae, rio, eli, ada] = await Promise.all([rae0, rio0, eli0, ada0].map(enrolMfa));
sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'), ('${eli.id}', 'executive'), ('${ada.id}', 'admin'); update portal.companies set kind = 'design' where id = '${dee.company}'; update portal.companies set kind = 'dealer' where id = '${dan.company}'`);
const A = `/portal/c/${ana.company}`, name = 'Second floor ' + run;

try {
  // ---------- signed out, then empty ----------
  const desk = await device(), rep = await device(), rep2 = await device(), all = [[dee, `/portal/c/${dee.company}`], [dan, `/portal/c/${dan.company}`], [eli, '/portal/executive'], [ada, '/portal/admin']];
  for (const p of [A, A + '/projects', '/portal/team', '/portal/team/requests', '/portal/executive', '/portal/executive/pipeline.csv', '/portal/admin']) { await desk.goto(at(p)); assert.equal(path(desk), '/portal/login', p); assert.doesNotMatch(await desk.content(), /Northlight|Your day|Pipeline/); }
  ok('every dashboard is behind the sign-in page');
  await login(desk, ana, A + '/projects'); assert.equal(path(desk), A + '/projects', 'back to the page that was asked for'); await desk.goto(at('/portal/')); await desk.waitForURL('**' + A);
  assert.match(await desk.locator('main').innerText(), /Start your first project/); assert.doesNotMatch(await desk.locator('main').innerText(), /\$|\b0\b/); await shot(desk, '01-client-new'); ok('a new client sees how to start, with no zeros and no invented numbers');
  await Promise.all(all.map(async ([p, home]) => { const page = await device(); await login(page, p); await page.goto(at('/portal/')); await page.waitForURL('**' + home); await fits(page, home); await shot(page, '02-' + p.name.split(' ')[0].toLowerCase()); if (home.startsWith('/portal/c/')) for (const other of ['/portal/team', '/portal/executive', '/portal/admin', A]) assert.equal((await page.goto(at(other))).status(), 404, other); p.page = page; }));
  ok('designer, dealer, executive and admin each land on their own home, and it fits 320, 390 and 1280');

  // ---------- a project, a request, a rep ----------
  const items = [{id: 'truly', space: 'healthcare', zone: 'Reception', qty: 4, note: '', cfg: {spec: 'TY64a8|BK', title: 'Truly TY64a8', opts: [['Model', 'TY64a8']], unit: 995.5, pv: 'OM 2026 list', at: '2026-12-21', link: cfg.origin + '/products/truly/index.html?m=TY64a8#builder'}}];
  const saved = await must(rpc(ana.token, 'save_board', {p_company: ana.company, p_project: null, p_name: name, p_items: items, p_expected_version: null, p_save_key: randomUUID()}));
  await desk.goto(at(A)); assert.deepEqual(await next(desk), [`Request a quote for “${name}”`]); assert.match(await desk.locator('.configs').innerText(), /Truly TY64a8[\s\S]*Open in configurator/);
  await desk.click('.configs >> text=Open in configurator'); await desk.waitForURL('**/products/truly/**m=TY64a8**'); await desk.goto(at(A)); await desk.click('.next a'); await desk.waitForURL(`**/p/${saved.project_id}`);
  const by = new Date(Date.now() + 40 * 864e5).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'}); await desk.fill('[name=needed_by]', by); await desk.fill('[name=deliver_to]', '40 Example Ave'); await desk.selectOption('[name=delivery]', 'installed'); await desk.click('text=Submit quote request'); await desk.waitForURL('**/r/*');
  const rid = path(desk).split('/').pop(), R = `/portal/team/r/${rid}`; ok('home shows the saved configuration, opens it again, and leads to one quote request with date and delivery');
  await desk.goto(at(A)); assert.match(await desk.locator('.next').innerText(), /Nothing needs you right now/); assert.match(await desk.locator('main').innerText(), /Open requests[\s\S]*Submitted/);
  await login(rep, rae, R); assert.equal(path(rep), R, 'two-step sign-in returns to the request'); assert.match(await rep.locator('main').innerText(), /Delivered and installed/);
  await rep.goto(at('/portal/')); await rep.waitForURL('**/portal/team'); assert.ok(await rep.locator(`.next a[href="${R}"]`).count() || await rep.locator('.next details').count()); await rep.goto(at(R)); await rep.click('text=Take this request'); await rep.waitForSelector('[name=intro]');
  await rep.locator('[action$="/update"] textarea').fill('I have this. Pricing tomorrow.'); await rep.click('main button:has-text("Post update")'); await rep.waitForSelector('.thread .mine');
  await desk.goto(at(A)); assert.deepEqual(await next(desk), [`Rae Rep wrote about “${name}”`]); await desk.click('.next a'); await desk.waitForURL('**/r/*'); assert.match(await desk.locator('aside').innerText(), /Your rep is Rae Rep/); await desk.goto(at(A)); assert.match(await desk.locator('.next').innerText(), /Nothing needs you/); ok('a message from the rep shows once, until it is opened');

  // ---------- hand over ----------
  await rep.goto(at(R)); await rep.locator('[action$="/follow"] [name=on]').fill(new Date().toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'})); await rep.locator('[action$="/follow"] [name=note]').fill('Call about fabric'); await rep.locator('[action$="/follow"] .btn').click(); await rep.waitForSelector('text=Done, remove it');
  await rep.goto(at('/portal/team')); assert.ok((await next(rep)).some(t => /^Follow up on request/.test(t))); await shot(rep, '03-rep');
  const watching = await rep.context().newPage(); await watching.goto(at(R)); await watching.waitForSelector('[name=intro]');
  await rep.goto(at(R)); await rep.click('summary:has-text("Hand over")'); await rep.locator('[name=to]').selectOption(rio.id); await rep.locator('[action$="/hand-over"] textarea').fill('Wants grey fabric'); await rep.locator('[action$="/hand-over"] .btn').click(); await rep.waitForURL('**/portal/team');
  assert.equal(await rep.locator(`a[href="${R}"]`).count(), 0); assert.equal((await rep.goto(at(R))).status(), 404); await watching.waitForSelector('text=You no longer have access to this page', {timeout: 12000}); assert.doesNotMatch(await watching.content(), /Northlight/);
  await login(rep2, rio); await rep2.goto(at(R)); assert.match(await rep2.locator('.internal').innerText(), /Handed over\. Wants grey fabric/); await desk.goto(at(A)); assert.match(await desk.locator('main').innerText(), /with Rio Rep/); ok('handing over moves the request, closes the first rep’s open page, and the client sees the new name');

  // ---------- proposal, changes, approval ----------
  await rep2.locator('[name^=net_]').fill('850'); await rep2.fill('[name=valid_until]', by); await rep2.click('main button:has-text("Save draft")'); await rep2.waitForSelector('.proposal'); await rep2.goto(at('/portal/team')); assert.ok((await next(rep2)).some(t => /^Send the draft/.test(t)));
  await rep2.goto(at(R)); await rep2.click('main button:has-text("Send proposal to client")'); await rep2.waitForSelector('text=Prepare a new revision');
  await desk.goto(at(A)); assert.deepEqual(await next(desk), [`Answer the proposal for “${name}”`]); assert.match(await desk.locator('.latest').innerText(), /\$3,400/); await shot(desk, '04-client-proposal'); await fits(desk, 'client home'); await desk.click('text=Review and answer');
  await desk.click('.other-answers summary:text-is("Ask for changes")'); await desk.locator('.answer [name=note]:visible').fill('Two fewer, please'); await desk.click('button:text-is("Send the changes")'); await desk.waitForSelector('.notice.changes');
  await rep2.goto(at('/portal/team')); assert.ok((await next(rep2)).some(t => /^Revise the proposal/.test(t))); await desk.fill('[name=po]', 'PO-77'); await desk.click('text=Approve this proposal'); await desk.waitForSelector('.notice.approved'); assert.equal(await desk.locator('.answer').count(), 0); await shot(desk, '05-client-approved');
  await rep2.goto(at('/portal/team')); assert.match(await rep2.locator('.next').first().innerText(), /Place the order[\s\S]*PO-77/); await fits(rep2, 'rep home'); ok('the client asks for changes, then approves with a PO number, and the rep is told to order');

  // ---------- read-only and admin ----------
  await eli.page.goto(at('/portal/executive')); assert.match(await eli.page.locator('main').innerText(), /Median, from/); assert.equal(await eli.page.locator('main form').count(), 0); const [file] = await Promise.all([eli.page.waitForEvent('download'), eli.page.click('text=Download CSV')]); const text = readFileSync(await file.path(), 'utf8'); assert.match(text, new RegExp(name)); assert.match(text, /Approved/);
  assert.doesNotMatch(await ada.page.goto(at('/portal/admin')).then(() => ada.page.content()), new RegExp(name), 'no sales data for admins'); assert.equal((await ada.page.goto(at('/portal/executive/pipeline.csv'))).status(), 404); ok('the executive reads and exports, the admin sees no sales data');
  sql(`delete from portal.staff_roles where user_id = '${rio.id}'`); assert.equal((await rep2.goto(at('/portal/team'))).status(), 404); assert.equal((await rep2.goto(at(R))).status(), 404); ok('removing a rep’s role closes their dashboard at once');
  assert.deepEqual(problems, []); ok('no page errors and no content policy violations');
} catch (e) {
  for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await p.screenshot({path: `${shots}failed-${i}.png`}).catch(() => {});
  console.error(e.message, e.stack.split('\n').find(l => l.includes('home.browser'))); console.error('page problems:', problems); process.exitCode = 1;
} finally { await browser.close(); }
