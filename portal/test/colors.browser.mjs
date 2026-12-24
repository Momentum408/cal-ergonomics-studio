// The website's colors in the browser: node portal/test/colors.browser.mjs
// An admin previews and chooses a template, a visitor sees it on every themed page, and catalogs stay white.
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/colors.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/colors/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [], ok = m => console.log('✓ ' + m), C = '/portal/admin/colors';
const watch = page => { page.setDefaultTimeout(15000); page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); page.on('response', r => { if (r.status() >= 500 || r.status() === 404 && /template/.test(r.url())) problems.push(`${r.status()} ${r.url()}`); }); return page; };
const open = async () => watch(await (await browser.newContext({viewport: {width: 1280, height: 860}, reducedMotion: 'reduce'})).newPage());
async function enter(who, role) {
  const p = await enrolMfa(await createPerson({email: `${who}.${run}@colors.test`, password: randomBytes(12).toString('hex'), name: `${who} ${run}`})); sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${role}')`);
  const page = await open(); await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn');
  await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); await page.waitForURL(u => !/mfa|login/.test(u.pathname)); return page;
}
const look = page => page.evaluate(() => ({template: document.documentElement.dataset.template || '', ground: getComputedStyle(document.documentElement).backgroundColor, body: getComputedStyle(document.body).backgroundColor}));
const THEMED = ['/', '/about/', '/spaces/', '/showroom/', '/corporate/'], WHITE = ['/products/index.html', '/products/truly/index.html', '/products/sections/index.html', '/manufacturers/index.html', '/catalogue/index.html', '/resources/index.html', '/spaces/spec.html'];
const looks = async (page, list) => { const out = {}; for (const p of list) { await page.goto(at(p), {waitUntil: 'domcontentloaded'}); out[p] = await look(page); } return out; };
try {
  const [ada, eve, guest] = await Promise.all([enter('Ada', 'admin'), enter('Eve', 'rep'), open()]);
  assert.equal((await eve.goto(at(C))).status(), 404); const white = await looks(guest, WHITE), before = await looks(guest, THEMED); assert.ok(Object.values(before).every(l => l.template === '')); ok('a rep can’t open it, and the site starts in its original colors');

  await ada.goto(at('/portal/admin')); await ada.click('.tabs a:has-text("Website colors")'); await ada.waitForURL('**' + C);
  for (const width of [320, 390, 1280]) { await ada.setViewportSize({width, height: 860}); assert.ok(await ada.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `fits at ${width}`); await ada.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); await ada.screenshot({path: `${shots}page-${width}.png`, fullPage: true}); }
  const [peek] = await Promise.all([ada.context().waitForEvent('page'), ada.locator('.look', {hasText: 'Warm Linen'}).locator('a').click()]); await peek.waitForLoadState('domcontentloaded'); assert.equal((await look(peek)).template, 'linen'); await peek.waitForTimeout(1500); await peek.screenshot({path: `${shots}preview-signed-in.png`}); await peek.close();
  await guest.goto(at('/about/')); assert.equal((await look(guest)).template, ''); ok('a preview changes nothing for visitors');

  await ada.locator('.look', {hasText: 'Cloud & Cobalt'}).locator('label').click(); await Promise.all([ada.waitForURL('**' + C + '?saved'), ada.click('text=Use these colors')]); assert.match(await ada.locator('main').innerText(), /now uses Cloud & Cobalt[\s\S]*Last changed by Ada/);
  const after = await looks(guest, THEMED); for (const p of THEMED) { assert.equal(after[p].template, 'cloud', p); assert.notDeepEqual([after[p].ground, after[p].body], [before[p].ground, before[p].body], p); }
  await guest.goto(at('/')); await guest.waitForTimeout(1500); await guest.screenshot({path: `${shots}visitor.png`}); ok('every visitor sees the chosen colors on every themed page');
  assert.deepEqual(await looks(guest, WHITE), white); ok('catalogs, products, makers, resources and the selection schedule are exactly as they were');
  await ada.goto(at('/portal/admin/audit?show=changed')); assert.match(await ada.locator('main').innerText(), /Changed the website’s colors[\s\S]*to cloud/);
  await ada.goto(at(C)); await ada.locator('.look', {hasText: 'Deep Ocean'}).locator('label').click(); await Promise.all([ada.waitForURL('**' + C + '?saved'), ada.click('text=Use these colors')]); assert.deepEqual(await looks(guest, THEMED), before); ok('going back restores the original');
  assert.deepEqual(problems, []); ok('no page errors, blocked scripts or missing files');
} finally { sql(`update portal.site_look set template = 'ocean', by_name = '', updated_at = null`); await browser.close(); }
