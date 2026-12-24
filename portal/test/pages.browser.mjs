// The page editor in the browser: node portal/test/pages.browser.mjs
// Changes words and a photo on the About page, looks at the preview, publishes, checks the page as a visitor on a computer
// and a phone, and returns to the page as it was built. Needs the running portal and Playwright. Refuses to run over real edits.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('../../', import.meta.url));
const shots = fileURLToPath(new URL('../.tmp/shots/pages/', import.meta.url)); mkdirSync(shots, {recursive: true});
assert.equal(sql(`select count(*) from portal.site_pages where id in ('about', 'home')`, {tuples: true}), '0', 'This database already has changes to these pages. Run it on an empty one.');
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [], ok = m => console.log('✓ ' + m), P = '/portal/website/pages', words = `Made-up prices ${run}`;
const watch = page => { page.setDefaultTimeout(15000); page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); page.on('response', r => { if (r.status() >= 500 || r.status() === 404 && !/favicon/.test(r.url())) problems.push(`${r.status()} ${r.url()}`); }); return page; };
const fits = async (page, name) => { for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 844}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} at ${width}`); await page.screenshot({path: `${shots}${name}-${width}.png`, fullPage: true}); } };
const saved = (page, act) => Promise.all([page.waitForNavigation(), act()]), main = page => page.locator('main').innerText(), press = (page, name) => saved(page, () => page.click(`button:has-text("${name}")`)), visitor = async o => watch(await (await browser.newContext({reducedMotion: 'reduce', ...o})).newPage());
try {
  const p = await enrolMfa(await createPerson({email: `eve.${run}@pages.test`, password: randomBytes(12).toString('hex'), name: 'Eve ' + run})); sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', 'rep'); insert into portal.site_editors (user_id, granted_by) values ('${p.id}', '${p.id}')`);
  const eve = await visitor({viewport: {width: 1280, height: 860}}); await eve.goto(at('/portal/login')); await eve.fill('[name=email]', p.email); await eve.fill('[name=password]', p.password); await eve.click('main .btn'); await eve.waitForURL('**/portal/mfa*'); await eve.fill('[name=code]', totp(p.secret)); await eve.click('main .btn'); await eve.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
  await eve.goto(at(P)); await fits(eve, 'list'); for (const id of ['home', 'about', 'showroom', 'spaces', 'manufacturers']) { assert.equal((await eve.goto(at(`${P}/${id}`))).status(), 200); await fits(eve, id); } ok('all five pages open and fit on a phone');

  const guest = await visitor({viewport: {width: 1280, height: 860}}), before = await (await guest.goto(at('/about/index.html'))).text(); await eve.goto(at(P + '/about'));
  const part = eve.locator('details', {hasText: 'Pricing & agreements'}); await part.locator('summary').click(); await part.locator('label:has-text("Heading") textarea').first().fill(words); await part.locator('input[type=file]').setInputFiles(root + 'assets/healthcare-small.webp'); await eve.waitForFunction(() => [...document.querySelectorAll('input[type=hidden][name$="_img"]')].some(i => i.value)); await part.locator('input[name$="_alt"]').fill('A made-up photo'); await fits(eve, 'changed');
  await press(eve, 'Save and preview'); assert.match(eve.url(), /\/about\/preview$/); assert.match(await main(eve), new RegExp(words, 'i')); assert.match(await eve.innerText('body'), /Preview\. Visitors don’t see this yet/); const photo = eve.locator('img[alt="A made-up photo"]'); await photo.scrollIntoViewIfNeeded(); assert.ok(await photo.evaluate(i => i.decode().then(() => i.naturalWidth > 100))); await fits(eve, 'preview');
  assert.equal(await (await guest.goto(at('/about/index.html'))).text(), before); await guest.goto(at(`${P}/about/preview`)); assert.match(guest.url(), /\/portal\/login/); ok('the preview shows the draft, and visitors still see the old page');

  await saved(eve, () => eve.click('text=Back to the editor')); assert.match(await main(eve), /Changes not published/i); await press(eve, 'Publish to the website'); assert.match(await main(eve), /The website shows it now/); await fits(eve, 'published');
  await guest.goto(at('/about/index.html')); assert.match(await main(guest), new RegExp(words, 'i')); const now = guest.locator('img[alt="A made-up photo"]'); await now.scrollIntoViewIfNeeded(); assert.ok(await now.evaluate(i => i.decode().then(() => i.naturalWidth > 100))); await fits(guest, 'site-about'); ok('published words and photo are on the website');

  await eve.goto(at(P + '/home')); await eve.locator('textarea').first().fill('Rooms that\n*work <b>'); await press(eve, 'Publish to the website'); assert.match(await main(eve), /Take out the characters/); assert.match(await eve.locator('textarea').first().inputValue(), /work <b>/); await eve.locator('textarea').first().fill('Rooms that\n*work*'); await press(eve, 'Publish to the website');
  const phone = await visitor({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true}); await phone.goto(at('/')); assert.match(await phone.locator('h1').first().innerText(), /Rooms that\s+work/i); assert.equal(await phone.locator('h1 em').first().innerText(), 'work'); await phone.screenshot({path: `${shots}phone-home.png`}); ok('a refusal keeps the words, and the homepage headline changes on a phone');

  await eve.goto(at(P + '/about')); await saved(eve, () => eve.locator('li', {hasText: 'Original'}).locator('button').click()); assert.equal(await (await guest.goto(at('/about/index.html'))).text(), before); await eve.goto(at(P)); await fits(eve, 'list-after'); ok('the page as it was built comes back, letter for letter');
  assert.deepEqual(problems, []);
} finally { await browser.close(); sql(`delete from portal.site_page_versions where page_id in ('about', 'home'); delete from portal.site_pages where id in ('about', 'home')`); }
