// Loans, claims, orders and the files people download: node portal/test/tools.browser.mjs
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/tools.
import assert from 'node:assert/strict';
import {mkdirSync, readFileSync} from 'node:fs';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, must, rest, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/tools/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [];
let step = 0; const ok = m => console.log(`✓ ${String(++step).padStart(2)} ${m}`);
const make = async (who, name, company) => { const p = await createPerson({email: `${who}.${run}@tools.test`, password: randomBytes(12).toString('hex'), name}); if (company) p.company = await must(rpc(p.token, 'create_company', {p_name: company})); return p; };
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
const A = `/portal/c/${ana.company}`, S = `/portal/c/${dee.company}`, D = `/portal/c/${dan.company}`, day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
const cfgOf = code => ({spec: code + ' · BK', title: 'Truly ' + code, opts: [['Model', code], ['Back', 'BK']], unit: 995.5, pv: 'OM 2026 list', at: '2026-12-21'}), line = {id: 'truly', qty: 4, note: '', cfg: cfgOf('TY64a8')};
const download = async (page, click) => { const [f] = await Promise.all([page.waitForEvent('download'), page.click(click)]); return {name: f.suggestedFilename(), text: readFileSync(await f.path(), 'utf8')}; };

try {
  const pages = await Promise.all([ana, dee, dan, rae, rio, eli, ada].map(async p => { const page = await device(); await login(page, p); return page; })), [desk, studio, shop, rep, rep2, boss, admin] = pages;
  // ---------- a loan and an unsafe chair ----------
  await must(rpc(ana.token, 'save_board', {p_company: ana.company, p_project: null, p_name: 'Clinic', p_items: [line], p_expected_version: null, p_save_key: randomUUID()}));
  await desk.goto(at(A + '/service')); await desk.click('text=Request a demo loan'); await desk.locator('[name=product]').selectOption({label: 'Truly TY64a8 · TY64a8 · BK'}); await desk.fill('[name=qty]', '2'); await desk.fill('[name=details]', 'Two weeks on night shift'); await desk.fill('[name=location]', '40 Example Ave'); await fits(desk, 'loan form'); await desk.click('text=Send request'); await desk.waitForURL(/service\/[0-9a-f-]{36}$/); const loan = path(desk).split('/').pop();
  await desk.goto(at(A + '/service/new?kind=claim')); await desk.locator('[name=product]').selectOption('product:werksy'); await desk.fill('[name=order_ref]', 'PO-1'); await desk.fill('[name=details]', 'It tips over'); await desk.fill('[name=location]', 'Room 214'); await desk.check('[name=unsafe]'); await desk.click('text=Send claim'); await desk.waitForURL(/service\/[0-9a-f-]{36}$/); const claim = path(desk).split('/').pop(); await shot(desk, '01-claim');
  await rep.goto(at('/portal/team/service/' + claim)); const free = (await rep.goto(at('/portal/team'))) && await rep.locator('.next').first().innerText(); assert.match(free, /unsafe product/);
  await rep.goto(at('/portal/team/service/' + claim)); await rep.fill('[name=body]', 'Please stop using it. Rae will collect it.'); await rep.click('text=Take it and send'); await rep.waitForSelector('.thread .mine'); for (const p of [rep2, boss, admin, studio, shop]) assert.equal((await p.goto(at('/portal/team/service/' + claim))).status(), 404); assert.equal((await studio.goto(at(`${S}/service/${claim}`))).status(), 404);
  await rep.goto(at('/portal/team/service/' + loan)); await rep.selectOption('[name=status]', 'out'); await rep.click('text=Take it and send'); await rep.waitForSelector('text=Set the day the loan is due back'); await rep.selectOption('[name=status]', 'out'); await rep.fill('[name=due_on]', day(3)); await rep.click('aside .btn'); await rep.waitForSelector('.head .badge:text-is("On loan")'); await fits(rep, 'staff loan');
  await desk.goto(at(A)); const todo = await next(desk); assert.ok(todo.some(t => /^Return loan/.test(t)) && todo.some(t => /^Rae Rep wrote about claim/.test(t)), todo.join()); ok('a loan gets a return date, an unsafe chair comes first, and only the rep who took them sees them');

  // ---------- approved is not ordered ----------
  const [{project_id}] = [await must(rpc(ana.token, 'save_board', {p_company: ana.company, p_project: null, p_name: 'Order me', p_items: [line], p_expected_version: null, p_save_key: randomUUID()}))], {request_id: rid} = await must(rpc(ana.token, 'submit_quote_request', {p_project: project_id, p_expected_version: 1, p_message: '', p_key: randomUUID()})), R = `/portal/team/r/${rid}`;
  await must(rpc(rae.token, 'claim_request', {p_request: rid})); await rep.goto(at(R)); await rep.locator('[name^=net_]').fill('850'); await rep.click('main button:has-text("Save draft")'); await rep.click('main button:has-text("Send proposal to client")'); await rep.waitForSelector('text=Prepare a new revision'); assert.equal((await rep.goto(at(R + '/order.csv'))).status(), 404, 'no order sheet before approval');
  await desk.goto(at(`${A}/r/${rid}`)); assert.match(await desk.locator('.answer').innerText(), /not an order yet/); await desk.fill('[name=po]', '=PO+1'); await desk.click('text=Approve this proposal'); await desk.waitForSelector('text=has not recorded an order yet'); await desk.goto(at(A)); assert.match(await desk.locator('main').innerText(), /Approved, order not placed yet/);
  await rep.goto(at(R)); const sheet = await download(rep, 'text=Order sheet (CSV)'); assert.match(sheet.text, /PO number,'=PO\+1/); assert.match(sheet.text, /TY64a8/); for (const p of [rep2, boss, admin, desk]) assert.equal((await p.goto(at(R + '/order.csv'))).status(), 404);
  await rep.fill('[name=reference]', 'OM-55120'); await rep.fill('[name=expected_on]', day(40)); await rep.check('[name=placed]').then(() => rep.click('button:text-is("Record order")')); await rep.waitForSelector('text=Update the order'); await desk.goto(at(`${A}/r/${rid}`)); assert.match(await desk.locator('main').innerText(), /Order placed[\s\S]*OM-55120/); await shot(desk, '02-ordered'); ok('approval and order are two different things, and the order sheet is only for the rep who has the request');

  // ---------- designer's schedule ----------
  const [b] = await must(rpc(dee.token, 'save_spec_board', {p_company: dee.company, p_board: null, p_project: null, p_doc: {name: 'Lobby', client: 'X', intro: '', rooms: [{name: '=Reception', lines: [{id: 'truly', qty: 3, ref: 'CH-1', choice: 'selected', note: 'Mesh', memo: 'SECRET memo', cfg: cfgOf('TY64a8')}]}]}, p_expected_version: null, p_key: randomUUID()}));
  await studio.goto(at(`${S}/boards/${b.board_id}`)); const plan = await download(studio, 'text=Schedule (CSV)'); assert.match(plan.text, /CH-1,'=Reception,Selected,3,OM Seating/); assert.doesNotMatch(plan.text, /SECRET|995|USD/); for (const p of [desk, shop, rep, boss, admin]) assert.equal((await p.goto(at(`${S}/boards/${b.board_id}/schedule.csv`))).status(), 404); ok('the studio’s schedule has no price and no private note, and nobody else can fetch it');

  // ---------- dealer's order file ----------
  const [q] = await must(rpc(dan.token, 'save_dealer_quote', {p_company: dan.company, p_quote: null, p_project: null, p_doc: {name: 'Pier 9', customer: 'Pier Partners', lines: [{id: 'truly', qty: 4, room: 'Reception', note: '', memo: 'SECRET memo', sell: 700, cfg: cfgOf('TY64a8')}]}, p_expected_version: null, p_key: randomUUID()})), Q = `${D}/quotes/${q.quote_id}`;
  await shop.goto(at(Q)); assert.equal(await shop.locator('a:text-is("SIF")').count(), 0); assert.equal((await shop.goto(at(Q + '/r/1/order.sif'))).status(), 409); await shop.goto(at(Q)); await shop.fill('[name=code_0]', 'oms'); await shop.click('text=Save codes'); await shop.waitForSelector('text=Manufacturer codes saved.');
  const sif = await download(shop, 'a:text-is("SIF")'); assert.match(sif.name, /\.sif$/); assert.match(sif.text, /PN=TY64a8\r\nPD=Truly TY64a8\r\nMC=OMS\r\nQT=4\r\nTG=Reception\r\n/); assert.doesNotMatch(sif.text, /SECRET|\b700\b|995|Pier/); const costs = await download(shop, 'text=Cost worksheet (CSV)'); assert.match(costs.name, /^private-costs/); assert.match(costs.text, /700,,2800/); await fits(shop, 'quote'); await shot(shop, '03-dealer');
  for (const p of [desk, studio, rep, boss, admin]) for (const f of ['order.sif', 'worksheet.csv']) assert.equal((await p.goto(at(`${Q}/r/1/${f}`))).status(), 404, f);
  assert.doesNotMatch(await shop.goto(at(Q + '/r/1')).then(() => shop.locator('main').innerText()), /worksheet|SIF|SECRET/); ok('the SIF file waits for models and codes, holds no price, and no other role can fetch a dealer file');
  assert.deepEqual(problems, []); ok('no page errors and no content policy violations');
} catch (e) {
  for (const [i, c] of browser.contexts().entries()) for (const p of c.pages()) await p.screenshot({path: `${shots}failed-${i}.png`}).catch(() => {});
  console.error(e.message, e.stack.split('\n').find(l => l.includes('tools.browser'))); console.error('page problems:', problems); process.exitCode = 1;
} finally { await browser.close(); }
