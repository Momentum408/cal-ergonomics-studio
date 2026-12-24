// "Start a Project", from the public button to the rep's inbox: node portal/test/start.browser.mjs
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/start. It cleans up the projects it sends.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/start/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [], ok = m => console.log('✓ ' + m);
const device = async (width, height) => {
  const page = await (await browser.newContext({viewport: {width, height}, reducedMotion: 'reduce'})).newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror', e => problems.push(`${page.url()}: ${e.message}`)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); page.on('response', r => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); });
  return page;
};
const fits = async (page, name) => { for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 844}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} at ${width}`); await page.screenshot({path: `${shots}${name}-${width}.png`, fullPage: true}); } };
const main = page => page.locator('main').innerText();

try {
  // every way in goes to our form, and none to the old site
  const phone = await device(390, 844);
  await phone.goto(at('/portal/start'));
  for (const p of ['/', '/products/index.html', '/products/truly/index.html', '/products/sections/lab/index.html', '/spaces/index.html', '/spaces/spec.html', '/about/index.html', '/catalogue/index.html', '/spaces/space-room.js']) {
    const text = await phone.evaluate(p => fetch(p).then(r => r.text()), p); assert.doesNotMatch(text, /cal-ergonomics\.com\/start-a-project/, p); assert.match(text, /\/portal\/start/, p);
  }
  await phone.goto(at('/products/om5-active/index.html#builder')); await phone.waitForFunction(() => window.calBoard); await phone.fill('#bld-qty', '6'); await phone.click('[data-bld-add]'); await phone.waitForFunction(() => window.calBoard.items.length);
  await phone.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await phone.click('.sh-menu'); await phone.click('.sh-start'); await phone.waitForURL('**/portal/start'); ok('the button opens the form from a product page on a phone');

  // the form
  await phone.waitForSelector('[data-start-board]:not([hidden])'); assert.match(await phone.locator('[data-start-lines]').innerText(), /6 × /); await fits(phone, 'form'); await phone.setViewportSize({width: 390, height: 844});
  await phone.check('text=Healthcare'); await phone.fill('[name=name]', 'Pat Visitor'); await phone.fill('[name=company]', 'Clinic ' + run); await phone.fill('[name=email]', 'pat@clinic.test'); await phone.fill('[name=message]', 'Two floors <b>in May</b>'); await phone.check('text=Phone call'); await phone.click('text=Send my project');
  await phone.waitForSelector('[role=alert]:has-text("Add a phone number")'); assert.equal(await phone.inputValue('[name=company]'), 'Clinic ' + run); assert.ok(await phone.isChecked('text=Healthcare')); await phone.waitForSelector('[data-start-board]:not([hidden])'); await phone.fill('[name=phone]', '(408) 555-0100'); await phone.click('text=Send my project');
  await phone.waitForURL('**/portal/start/sent?n=*'); const number = new URL(phone.url()).searchParams.get('n'); assert.match(await main(phone), new RegExp(number)); await fits(phone, 'sent'); ok('a missing answer is named, nothing typed is lost, and the visitor gets a number');

  // a script that fills in every field, the hidden one included, gets nowhere
  assert.equal(await phone.evaluate(run => fetch('/portal/start', {method: 'POST', body: new URLSearchParams({space: 'Education', goal0: '1', name: 'Bot', email: 'bot@spam.test', website: 'spam', company: 'Spam ' + run})}).then(r => r.status), run), 422); ok('a filled hidden field is refused');

  // the rep
  const rae = await enrolMfa(await createPerson({email: `rae.${run}@start.test`, password: randomBytes(12).toString('hex'), name: 'Rae Rep'})); sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep')`);
  const rep = await device(1280, 860); await rep.goto(at('/portal/login')); await rep.fill('[name=email]', rae.email); await rep.fill('[name=password]', rae.password); await rep.click('main .btn'); await rep.waitForURL('**/portal/mfa*'); await rep.fill('[name=code]', totp(rae.secret)); await rep.click('main .btn'); await rep.waitForURL('**/portal/team');
  await rep.goto(at('/portal/team/inbox')); const row = rep.locator('tr', {hasText: 'Healthcare for Clinic ' + run}); assert.match(await row.innerText(), /Website form[\s\S]*Nobody yet/); assert.doesNotMatch(await main(rep), new RegExp('Spam ' + run)); await fits(rep, 'inbox');
  await row.locator('a').click(); await rep.waitForSelector('text=Nobody has this yet'); const seen = await main(rep); for (const t of ['Pat Visitor, pat@clinic.test, (408) 555-0100', 'Reach them by: Phone call', 'Two floors <b>in May</b>', '6 × ']) assert.ok(seen.includes(t), t);
  await fits(rep, 'project'); await rep.click('button:text-is("Take it")'); await rep.waitForSelector('text=Log a contact'); ok('it waits in the inbox with every answer, and a rep can take it');

  // an account's own board is not offered on this open page
  await rep.goto(at('/portal/start')); await rep.waitForTimeout(800); assert.equal(await rep.locator('[data-start-board]').isVisible(), false);
  const plain = await (await browser.newContext({javaScriptEnabled: false})).newPage(); await plain.goto(at('/portal/start')); await plain.check('text=Education'); await plain.check('text=Spec or price'); await plain.fill('[name=name]', 'No Script'); await plain.fill('[name=company]', 'Plain ' + run); await plain.fill('[name=email]', 'no@script.test'); await plain.click('text=Send my project'); await plain.waitForURL('**/sent?n=*'); ok('it works without JavaScript, and never offers an account’s board');
  assert.deepEqual(problems, []);
} finally { sql(`delete from portal.deals where source = 'website' and company_name like '% ${run}'`); await browser.close(); }
