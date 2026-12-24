// Website and sales, both ways: node portal/test/loop.browser.mjs
// A client asks for a product, the website editor sees that it is wanted and takes it off the website, and the rep is told
// which request needs a replacement. Then the product goes back. Needs the running portal and Playwright.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, must, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright'), shots = fileURLToPath(new URL('../.tmp/shots/loop/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [], ok = m => console.log('✓ ' + m), P = '/portal/website/products/lc-lighting';
const fits = async (page, name) => { for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 844}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} at ${width}`); await page.screenshot({path: `${shots}${name}-${width}.png`, fullPage: true}); } };
const main = page => page.locator('main').innerText(), saved = (page, act) => Promise.all([page.waitForNavigation(), act()]);
let off = false;
const make = w => createPerson({email: `${w}.${run}@loop.test`, password: randomBytes(12).toString('hex'), name: `${w} ${run}`}), ana = await make('ana'), eve = await enrolMfa(await make('eve'));
const page = await (await browser.newContext({viewport: {width: 1280, height: 860}, reducedMotion: 'reduce'})).newPage(); page.setDefaultTimeout(15000);
page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); page.on('response', r => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); });
const back = async () => { await page.goto(at(P)); await saved(page, () => page.locator('button', {hasText: 'Put it back'}).first().click()); off = false; };
try {
  sql(`insert into portal.staff_roles (user_id, role) values ('${eve.id}', 'rep'); insert into portal.site_editors (user_id) values ('${eve.id}')`);
  const company = await must(rpc(ana.token, 'create_company', {p_name: `Made-up client ${run}`})), {project_id: p} = await must(rpc(ana.token, 'save_board', {p_company: company, p_project: null, p_name: 'Office', p_items: [{id: 'lc-lighting', qty: 10}], p_expected_version: null, p_save_key: randomUUID()})), {request_id: r} = await must(rpc(ana.token, 'submit_quote_request', {p_project: p, p_expected_version: 1, p_message: '', p_key: randomUUID()})); await must(rpc(eve.token, 'claim_request', {p_request: r}));
  await page.goto(at('/portal/login')); await page.fill('[name=email]', eve.email); await page.fill('[name=password]', eve.password); await page.click('main .btn'); await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(eve.secret)); await page.click('main .btn'); await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
  await page.goto(at('/portal/website')); await page.goto(at(P)); const name = await page.locator('h1').innerText();
  await page.goto(at('/portal/website/ideas')); assert.match(await main(page), new RegExp(`${name}[\\s\\S]*Asked for in`)); assert.doesNotMatch(await main(page), /Made-up client/); await fits(page, 'ideas'); ok('the editor sees what clients ask for, without their names');

  await page.goto(at(P)); await page.locator('summary', {hasText: 'Take it off the website'}).click(); await saved(page, () => page.locator('button', {hasText: /^Take it off/}).click()); off = true;
  await page.goto(at('/portal/team/products')); const row = page.locator('tr', {hasText: name}); assert.match(await row.innerText(), /Off the website/); assert.match(await row.innerText(), new RegExp(`Made-up client ${run}`)); await fits(page, 'changes');
  await page.goto(at('/portal/team')); assert.match(await main(page), /Offer a replacement in request \d+/); await page.goto(at('/portal/website/ideas')); assert.match(await main(page), /Still wanted, but off the website/i); await fits(page, 'ideas-gone'); ok('the rep is told which request needs a replacement');

  await back(); await page.goto(at('/portal/team')); assert.doesNotMatch(await main(page), /Offer a replacement/); await page.goto(at('/portal/team/products')); assert.equal(await page.locator('tr', {hasText: name}).count(), 0); ok('putting it back clears both');
  assert.deepEqual(problems, []);
} finally { try { if (off) await back(); } finally { await browser.close(); } }
