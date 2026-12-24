// Access log, System health, Agent rules, Quote memory and past quotes in the browser: node portal/test/additions.browser.mjs
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/additions.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, must, rest, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/additions/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [], ok = m => console.log('✓ ' + m), M = '/portal/team/memory';
const main = page => page.locator('main').innerText(), saved = (page, act) => Promise.all([page.waitForNavigation(), act()]);
const fits = async (page, name) => { for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 844}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} at ${width}`); await page.screenshot({path: `${shots}${name}-${width}.png`, fullPage: true}); } };
async function enter(who, role) {
  const p = await enrolMfa(await createPerson({email: `${who}.${run}@additions.test`, password: randomBytes(12).toString('hex'), name: `${who} ${run}`})); if (role) sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${role}')`);
  const page = await (await browser.newContext({viewport: {width: 1280, height: 860}, reducedMotion: 'reduce'})).newPage(); page.setDefaultTimeout(10000); page.person = p;
  page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); page.on('response', r => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn'); await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
  return page;
}
try {
  const [rae, eli, ada, dev] = await Promise.all([enter('Rae', 'rep'), enter('Eli', 'executive'), enter('Ada', 'admin'), enter('Dev', 'developer')]);

  // past quotes: a file with a cost column, one quote without a date
  await rae.goto(at(M + '/past')); await fits(rae, 'past-empty'); await rae.fill('[name=title]', 'Old ' + run);
  await rae.setInputFiles('[data-file]', {name: 'old.csv', mimeType: 'text/csv', buffer: Buffer.from('Just,Numbers\n1,2')}); await rae.click('text=Read the quotes'); await rae.waitForSelector('.error:has-text("No table of quotes")');
  await rae.setInputFiles('[data-file]', {name: 'old.csv', mimeType: 'text/csv', buffer: Buffer.from(`Quote number,Date,Client,Product,Quantity,Price each,Our cost\nA-${run},3/14/2025,Harbor,Truly mesh,24,$251.75,777.77\nB-${run},,Bay,OM5 Active,2,300,777.77`)}); await rae.click('text=Read the quotes'); await rae.waitForURL(/\/past\/[0-9a-f-]{36}$/);
  let text = await main(rae); assert.match(text, /Left out as confidential: Our cost/); assert.match(text, /Missing a date/); assert.doesNotMatch(text, /777/); await fits(rae, 'past-list'); assert.equal(await rae.locator('main input:checked').count(), 1, 'only the complete quote is selected');
  await saved(rae, () => rae.click('text=Keep selected')); await rae.click(`a:has-text("B-${run}")`); await fits(rae, 'past-quote'); await saved(rae, () => rae.click('text=Save and keep')); await rae.waitForSelector('.error'); await rae.fill('[name=quoted_on]', '2025-04-02'); await rae.selectOption('[name=result]', 'lost'); await saved(rae, () => rae.click('text=Save and keep'));
  await saved(rae, () => rae.click('text=Add to quote memory')); assert.match(await main(rae), /In memory/); ok('a spreadsheet of old quotes is read, checked and kept, and its cost column never appears');

  // the price is beside the field while a rep prices a request, and the change is remembered
  const ana = await createPerson({email: `ana.${run}@additions.test`, password: randomBytes(12).toString('hex'), name: 'Ana ' + run}), co = await must(rpc(ana.token, 'create_company', {p_name: 'Clinic ' + run})), p = await must(rpc(ana.token, 'save_board', {p_company: co, p_project: null, p_name: 'Floor', p_items: [{id: 'truly', space: '', zone: '', qty: 10, note: '', cfg: null}], p_expected_version: null, p_save_key: randomUUID()}));
  const r = (await must(rpc(ana.token, 'submit_quote_request', {p_project: p.project_id, p_expected_version: 1, p_message: '', p_key: randomUUID()}))).request_id; await must(rpc(rae.person.token, 'claim_request', {p_request: r})); const [item] = await must(rest(rae.person.token, `request_items?request_id=eq.${r}`));
  const save = (net, v) => must(rpc(rae.person.token, 'save_proposal', {p_request: r, p_intro: '', p_valid_until: null, p_lines: [{item: item.id, unit_net: net, note: ''}], p_expected_version: v})); let d = await save(260, null);
  await rae.goto(at(`/portal/team/r/${r}`)); assert.match(await rae.locator('.last-price').first().innerText(), /Last quoted \$251\.75.*Mar 14, 2025.*Past quote A-/); await fits(rae, 'pricing'); d = await save(249, d.version); await must(rpc(rae.person.token, 'send_proposal', {p_proposal: d.proposal_id, p_expected_version: d.version}));
  await rae.goto(at(M)); assert.match(await main(rae), /First draft \$260, sent at \$249 \(−4\.2%\)/); await fits(rae, 'memory'); await rae.fill('[name=lesson]', 'Matched another quote ' + run); await saved(rae, () => rae.click('text=Save the reason')); assert.doesNotMatch(await main(rae), /Say why/);
  await rae.click('main nav a:has-text("Prices by product")'); await rae.fill('[name=q]', 'truly'); await saved(rae, () => rae.click('main form .btn')); await rae.click('main td a'); assert.match(await main(rae), /\$249[\s\S]*\$251\.75/); await fits(rae, 'prices');
  await eli.goto(at('/portal/executive/memory')); text = await main(eli); assert.ok(text.includes('Matched another quote ' + run)); assert.equal(await eli.locator('main form[method=post]').count(), 0); await fits(eli, 'memory-team'); ok('the last price is beside the price field, the change is remembered, and the executive can read why');

  // agent rules
  await ada.goto(at('/portal/admin/agents')); assert.match(await main(ada), /No assistant is connected yet/); await fits(ada, 'agents'); await ada.click('a:has-text("Quote drafter")'); const before = await ada.inputValue('[name=instructions]');
  await ada.fill('[name=instructions]', 'Round to whole dollars ' + run); await saved(ada, () => ada.click('text=Save the rules')); assert.equal(await ada.inputValue('[name=instructions]'), 'Round to whole dollars ' + run); await fits(ada, 'agent'); await ada.locator('td a').first().click(); await ada.waitForURL('**?v=*'); assert.equal(await ada.inputValue('[name=instructions]'), before); await saved(ada, () => ada.click('text=Save the rules')); ok('an admin changes an agent’s rules and brings an earlier version back');

  // access log
  await ada.goto(at('/portal/admin/audit?who=' + rae.person.id)); text = await main(ada); for (const want of [/Signed in/, /Client request/, /Request \d+/, /Quote memory/]) assert.match(text, want); assert.doesNotMatch(text, new RegExp(`Clinic ${run}|Harbor`)); await fits(ada, 'access');
  await ada.click('main nav a:has-text("Changed")'); await ada.waitForURL('**show=changed*'); assert.match(await main(ada), /Sent a proposal/); const file = await ada.evaluate(async who => (await fetch('/portal/admin/audit.csv?who=' + who)).text(), rae.person.id); assert.match(file, /Signed in/); assert.match(file, /Client request/); ok('the access log tells an admin who opened and changed what, without a client’s name');

  // system health
  assert.equal(new URL(dev.url()).pathname, '/portal/system'); await dev.goto(at('/portal/system')); text = await main(dev); for (const want of [/Database/, /Two-step sign-in/, /Up to date/, /Most used pages/]) assert.match(text, want); assert.doesNotMatch(text, new RegExp(run)); await fits(dev, 'system');
  for (const [p, path] of [[dev, '/portal/team'], [dev, '/portal/admin/audit'], [dev, '/portal/executive/memory'], [rae, '/portal/system'], [ada, '/portal/system'], [rae, '/portal/admin/agents'], [ada, M], [eli, M + '/past'], [eli, '/portal/admin/audit.csv']]) assert.equal((await p.goto(at(path))).status(), 404, path); ok('the developer sees system health only, and nobody reaches another role’s pages');
  for (const p of [rae, eli, ada, dev]) { await p.goto(at('/portal/how')); assert.equal((await p.goto(at('/portal/how'))).status(), 200); }
  // the look: dark unless this browser asked for light, changed on the spot, and what a visitor or a client is given stays light
  const look = p => p.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor]), other = await (await browser.newContext({javaScriptEnabled: false})).newPage();
  await rae.goto(at('/portal/team/inbox/new')); const dark = await look(rae); assert.equal(dark[0], 'dark'); await rae.locator('main input:not([type=hidden])').first().fill('half typed'); await rae.click('.who summary'); await rae.click('text=Use light colors'); const light = await look(rae); assert.equal(light[0], 'light'); assert.notEqual(light[1], dark[1]); assert.equal(await rae.locator('main input:not([type=hidden])').first().inputValue(), 'half typed');
  await rae.goto(at('/portal/team')); assert.deepEqual(await look(rae), light); await rae.click('.who summary'); await rae.click('text=Use dark colors'); await rae.reload(); assert.deepEqual(await look(rae), dark); assert.equal(await rae.evaluate(() => document.querySelector('main').firstElementChild.className), 'tabs');
  await rae.setViewportSize({width: 1280, height: 844}); const row = await rae.locator('.tabs a').evaluateAll(l => [...new Set(l.map(a => Math.round(a.getBoundingClientRect().top)))]); assert.equal(row.length, 1, 'the menu is one row'); await rae.emulateMedia({media: 'print'}); assert.equal(await rae.evaluate(() => getComputedStyle(document.querySelector('.tabs-box')).backgroundColor), 'rgb(255, 254, 250)', 'paper is never dark');
  await other.goto(at('/portal/start')); assert.equal((await other.locator('html').getAttribute('data-theme')), 'light'); await other.goto(at('/portal/login')); assert.equal((await other.locator('html').getAttribute('data-theme')), 'dark'); ok('the dashboard is dark with its menu in one row, light is one click away and is remembered, and paper stays light');
  // to the website and back, at every width
  await rae.emulateMedia({media: 'screen'}); for (const width of [320, 390, 1280]) {
    await rae.setViewportSize({width, height: 844}); await rae.goto(at('/portal/team/memory')); const back = rae.getByRole('link', {name: 'Back to website'}); assert.ok(await back.isVisible()); assert.ok((await back.boundingBox()).height >= 41); assert.ok(await rae.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await rae.screenshot({path: `${shots}way-back-${width}.png`}); await back.click(); await rae.waitForURL(at('/'));
    const door = rae.locator('.site-head [data-portal-link]'); await rae.waitForFunction(() => document.querySelector('.site-head [data-portal-link]')?.textContent === 'Dashboard'); if (!await door.isVisible()) await rae.click('.sh-menu'); await door.click(); await rae.waitForURL('**/portal/team');
  } await rae.goto(at('/portal/login')); await rae.click('text=Open your dashboard'); await rae.waitForURL('**/portal/team'); await other.setViewportSize({width: 320, height: 640}); await other.goto(at('/portal/login')); assert.ok(await other.getByRole('link', {name: 'Back to website'}).isVisible()); ok('every page has a way back to the website, and the website’s menu leads to the dashboard');
  assert.deepEqual(problems, []);
} finally { await browser.close(); }
