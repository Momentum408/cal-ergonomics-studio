// Saving the project board, from a guest on the website to the rep who reaches out: node portal/test/boards.browser.mjs
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/boards.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, must, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/boards/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [], ok = m => console.log('✓ ' + m), pw = () => randomBytes(12).toString('hex');
const device = async (width, height) => { const page = await (await browser.newContext({viewport: {width, height}, reducedMotion: 'reduce', deviceScaleFactor: 2})).newPage(); page.setDefaultTimeout(12000); page.on('pageerror', e => problems.push(`${page.url()}: ${e.message}`)); page.on('response', r => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); }); return page; };
const fits = async (page, name, widths = [320, 390, 1280]) => { const size = page.viewportSize(); for (const width of widths) { await page.setViewportSize({width, height: 860}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} at ${width}`); await page.screenshot({path: `${shots}${name}-${width}.png`}); } await page.setViewportSize(size); };
const main = page => page.locator('main').innerText();

try {
  const gus = await createPerson({email: `gus.${run}@boards.test`, password: pw(), name: 'Gus Guest'}); await must(rpc(gus.token, 'create_company', {p_name: 'Harbor Clinic ' + run}));
  const rae = await enrolMfa(await createPerson({email: `rae.${run}@boards.test`, password: pw(), name: 'Rae Rep'})); sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep')`);

  const phone = await device(390, 844);
  await phone.goto(at('/products/om5-active/index.html#builder')); await phone.waitForFunction(() => window.calBoard); await phone.fill('#bld-qty', '6'); await phone.click('[data-bld-add]'); await phone.waitForFunction(() => window.calBoard.items.length);
  await phone.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await phone.click('.sh-board'); await phone.fill('.board-project input', 'Clinic lobby');
  assert.match(await phone.textContent('[data-portal-box]'), /Not saved yet[\s\S]*free account/); await phone.setViewportSize({width: 320, height: 844}); assert.ok(await phone.evaluate(() => { const d = document.querySelector('dialog.board'); return d.scrollWidth <= d.clientWidth; }), 'the board at 320'); await phone.setViewportSize({width: 390, height: 844}); await fits(phone, 'board', [390, 1280]);
  await phone.click('[data-portal-save]'); await phone.waitForURL('**/portal/signup?next=/portal/save'); await fits(phone, 'sign-up'); ok('a guest who wants to save is asked to create an account');

  // someone who has one already
  await phone.click('main a:text-is("Sign in")'); await phone.waitForURL('**/portal/login?next=/portal/save'); await phone.fill('[name=email]', gus.email); await phone.fill('[name=password]', gus.password); await phone.click('main .btn');
  await phone.waitForURL('**/portal/save'); await phone.waitForSelector('[data-save-form]:not([hidden])'); assert.match(await main(phone), /a person may reach out/); await fits(phone, 'save');
  await phone.click('[data-save-form] .btn'); await phone.waitForURL(/\/p\/[0-9a-f-]{36}/); assert.match(await main(phone), /Clinic lobby/);
  await phone.goto(at('/portal/')); await phone.waitForURL('**/portal/c/*'); assert.match(await main(phone), /Clinic lobby/); ok('after signing in, the same board is saved to their dashboard');

  const rep = await device(1280, 860); await rep.goto(at('/portal/login')); await rep.fill('[name=email]', rae.email); await rep.fill('[name=password]', rae.password); await rep.click('main .btn'); await rep.waitForURL('**/portal/mfa*'); await rep.fill('[name=code]', totp(rae.secret)); await rep.click('main .btn'); await rep.waitForURL('**/portal/team');
  await fits(rep, 'day'); await rep.goto(at('/portal/team/inbox')); const row = rep.locator('tr', {hasText: 'Harbor Clinic ' + run}); assert.match(await row.innerText(), /Saved project board[\s\S]*Nobody yet/); await fits(rep, 'inbox');
  await row.locator('a').click(); await rep.waitForSelector('[data-saved-board]'); const seen = await main(rep); for (const t of ['Gus Guest, ' + gus.email, 'Reach out to them.', 'Clinic lobby', 'Version 1']) assert.ok(seen.includes(t), t); await fits(rep, 'reach-out');
  await rep.click('button:text-is("Take it")'); await rep.waitForSelector('text=Log a contact'); await rep.goto(at('/portal/team')); assert.match(await main(rep), /Reach out to Gus Guest/); ok('the team is told to reach out, with the person and their board');

  await phone.goto(at('/portal/')); await phone.click('main a:text-is("Clinic lobby")'); await phone.click('button:text-is("Request a quote"), form[action$="/submit"] .btn'); await phone.waitForURL(/\/r\//);
  await rep.goto(at('/portal/team')); const day = await main(rep); assert.doesNotMatch(day, /Reach out to Gus Guest/); assert.match(day, new RegExp('Harbor Clinic ' + run)); ok('when they ask for a quote, the same rep has the request');
  assert.deepEqual(problems, []);
} finally { sql(`delete from portal.deals where company_name = 'Harbor Clinic ${run}'`); await browser.close(); }
