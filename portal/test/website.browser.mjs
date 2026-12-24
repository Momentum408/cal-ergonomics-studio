// The website editor in the browser: node portal/test/website.browser.mjs
// Uploads a made-up Sunline catalog with a photo, publishes it, looks for it on every catalogue page, and takes it back.
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/website.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, resetProducts, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {siteData} from '../server/catalogue.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/website/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [], ok = m => console.log('✓ ' + m), W = '/portal/website';
const site = siteData(fileURLToPath(new URL('../../', import.meta.url))), [one, two] = site.calCatalog.families.filter(f => f.makerSlug === 'sunline'), section = site.calSectionOf[one.id][0], name = `Test Bench ${run}`, words = `Made-up words ${run}.`;
const main = page => page.locator('main').innerText(), saved = (page, act) => Promise.all([page.waitForNavigation(), act()]);
const fits = async (page, name) => { for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 844}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} at ${width}`); await page.screenshot({path: `${shots}${name}-${width}.png`, fullPage: true}); } };
const watch = page => { page.setDefaultTimeout(15000); page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); page.on('response', r => { if (r.status() >= 500 || r.status() === 404 && !/favicon/.test(r.url()) && !r.request().isNavigationRequest()) problems.push(`${r.status()} ${r.url()}`); }); return page; };
async function enter(who, role) {
  const p = await enrolMfa(await createPerson({email: `${who}.${run}@site.test`, password: randomBytes(12).toString('hex'), name: `${who} ${run}`})); sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${role}')`);
  const page = watch(await (await browser.newContext({viewport: {width: 1280, height: 860}, reducedMotion: 'reduce'})).newPage());
  await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn'); await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
  return page;
}
try {
  const [eve, ada] = await Promise.all([enter('Eve', 'rep'), enter('Ada', 'admin')]), guest = watch(await (await browser.newContext({viewport: {width: 1280, height: 860}, reducedMotion: 'reduce'})).newPage());
  assert.equal((await eve.goto(at(W))).status(), 404); await ada.goto(at('/portal/admin')); await fits(ada, 'admin'); await saved(ada, () => ada.locator('tr', {hasText: 'Eve ' + run}).locator('button:has-text("Let them edit the website")').click()); assert.match(await ada.locator('tr', {hasText: 'Eve ' + run}).innerText(), /Website editor/);
  assert.equal((await eve.goto(at(W))).status(), 200); assert.equal((await ada.goto(at(W))).status(), 404); await fits(eve, 'home'); ok('an admin decides who edits the website, and nobody else gets in, not even that admin');

  // a photo made in the browser, bigger than the site needs
  const png = Buffer.from(await guest.evaluate(() => { const c = document.createElement('canvas'); c.width = 2400; c.height = 1800; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 2400, 1800); g.fillStyle = '#3c6e71'; g.fillRect(500, 700, 1400, 500); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  const csv = ['Product,Type,Model,Description,Size,Net price,Photo', `${one.name},,,${words},,99,`, `${two.name} XL,,,Looks alike.,,99,`, `${name},${one.cat},Bench 48,A made-up bench.,48 in W,1234.56,bench.png`, `${name},,Bench 60,A made-up bench.,60 in W,1334.56,`].join('\n');
  await eve.goto(at(W + '/upload')); await fits(eve, 'upload'); await eve.selectOption('[name=maker]', 'sunline'); await eve.fill('[name=title]', `Made-up catalog ${run}`); await eve.setInputFiles('[data-file]', {name: 'sunline.csv', mimeType: 'text/csv', buffer: Buffer.from(csv)}); await eve.setInputFiles('[data-photos]', {name: 'bench.png', mimeType: 'image/png', buffer: png}); await eve.check('[name=complete][value=yes]');
  await saved(eve, () => eve.click('main button:text-is("Continue")')); await eve.waitForURL('**/catalogs/*'); const link = new URL(eve.url()).pathname; let text = await main(eve);
  assert.match(text, /price columns were left out/); assert.doesNotMatch(text, /1234|1334|\$/); assert.match(text, /Say which product this is \(1\)[\s\S]*New products \(1\)[\s\S]*Changes to products you have \(1\)[\s\S]*On the website, not in this catalog \(4\)/); await fits(eve, 'review'); ok('one file becomes a draft: new, changed, unclear and missing products, without its prices');

  const at0 = async (p, re) => { await guest.goto(at(p)); return re.test(await guest.content()); }; for (const p of ['/products/index.html', `/products/${one.id}/index.html`]) assert.equal(await at0(p, new RegExp(run)), false, p); assert.equal((await guest.goto(at(`/products/sunline-test-bench-${run}/index.html`))).status(), 404);
  await saved(eve, () => eve.locator('form', {hasText: 'New products'}).locator('text=Approve selected').click()); await saved(eve, () => eve.locator('form', {hasText: 'Changes to products'}).locator('text=Approve selected').click()); await saved(eve, () => eve.click('text=Keep selected on the website'));
  assert.match(await main(eve), /1 product still needs an answer/); assert.equal(await eve.locator('text=Publish to the website').count(), 0); await eve.click(`h3 a:has-text("${two.name} XL")`); await eve.waitForURL('**/items/*'); await fits(eve, 'which'); await eve.selectOption('[name=product]', two.id); await saved(eve, () => eve.click('text=Use this')); await fits(eve, 'item');
  assert.equal(await eve.inputValue('[name=name]'), two.name); await saved(eve, () => eve.click('text=Skip this product')); await fits(eve, 'ready'); await saved(eve, () => eve.click('text=Publish to the website')); assert.match(await main(eve), /Published/); await fits(eve, 'published'); ok('nothing reaches the website until every question is answered and a person publishes');

  const fresh = `/products/sunline-test-bench-${run}/index.html`;
  for (const [p, wants] of [['/products/index.html', [name]], ['/manufacturers/sunline/index.html', [name]], ['/products/sections/sunline/index.html', [name, words]], [`/products/sections/${section}/index.html`, [name, words]], [`/products/${one.id}/index.html`, [words]], [fresh, [name, 'Bench 60']]]) {
    assert.equal((await guest.goto(at(p))).status(), 200, p); const page = await guest.content(); for (const w of wants) assert.ok(page.includes(w), `${p}: ${w}`); assert.doesNotMatch(page, /1234\.56|1334\.56/);
  }
  const pic = guest.locator('.stage-img'); assert.ok(await pic.evaluate(i => i.decode().then(() => i.naturalWidth === 1600))); for (const width of [320, 390, 1280]) { await guest.setViewportSize({width, height: 844}); assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'new product at ' + width); await guest.screenshot({path: `${shots}site-product-${width}.png`}); }
  await guest.locator('.hero-actions [data-add]').click(); assert.ok(await guest.evaluate(id => Object.values(localStorage).some(v => v.includes(id)), 'sunline-test-bench-' + run)); await guest.goto(at('/products/index.html')); await guest.locator(`[data-id="sunline-test-bench-${run}"]`).scrollIntoViewIfNeeded(); await guest.screenshot({path: `${shots}site-library.png`});
  await guest.goto(at('/products/sections/sunline/index.html')); await guest.waitForTimeout(500); await guest.screenshot({path: `${shots}site-scroll.png`}); ok('it is in the library, the maker’s page, both scroll catalogs, its own page and the project board, with its photo');

  await eve.goto(at(`${W}/products?q=${run}`)); await fits(eve, 'products'); await eve.click(`h3 a:has-text("${name}")`); await eve.waitForURL('**/products/sunline*'); await eve.fill('[name=summary]', `Corrected ${run}.`); await saved(eve, () => eve.click('text=Save and publish')); assert.match(await main(eve), /Saved\. The website shows it now/); await fits(eve, 'product'); assert.ok(await at0(fresh, new RegExp(`Corrected ${run}`)));
  await eve.goto(at(link)); await eve.click('summary:has-text("Take this catalog back")'); await saved(eve, () => eve.click('button:has-text("Take it back")')); assert.match(await main(eve), /was changed again after this catalog/); await eve.goto(at(`${W}/products/sunline-test-bench-${run}`)); await saved(eve, () => eve.locator('li', {hasText: 'Version 1'}).locator('button').click()); ok('one product can be corrected by hand, and that newer change is never lost by accident');
  await eve.screenshot({path: `${shots}history.png`, fullPage: true}); await eve.goto(at(link)); await eve.click('summary:has-text("Take this catalog back")'); await saved(eve, () => eve.click('button:has-text("Take it back")')); assert.match(await main(eve), /Taken back/);
  await guest.evaluate(() => localStorage.clear()); // the board keeps what a visitor saved, so look with an empty one
  for (const p of ['/products/index.html', '/manufacturers/sunline/index.html', '/products/sections/sunline/index.html', `/products/${one.id}/index.html`]) assert.equal(await at0(p, new RegExp(run)), false, p); await guest.goto(at(fresh)); assert.match(await guest.content(), /No longer in Cal’s catalogue/); assert.equal(await guest.locator('main [data-add]').count(), 0); ok('one press takes the whole catalog back from every page');
  // a PDF is kept and read by a person; pasted rows need no file; a draft can be thrown away
  await eve.goto(at(W + '/upload')); await eve.selectOption('[name=maker]', 'sunline'); await eve.fill('[name=title]', `Made-up catalog ${run}`); await eve.setInputFiles('[data-file]', {name: 'guide.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF')}); await saved(eve, () => eve.click('main button:text-is("Continue")')); await eve.waitForURL('**/catalogs/*');
  assert.match(await main(eve), /Reading PDFs automatically is not switched on yet/); await fits(eve, 'pdf'); const [file] = await Promise.all([eve.waitForEvent('download'), eve.click('text=Open guide.pdf')]); assert.equal(file.suggestedFilename(), 'guide.pdf'); await eve.locator('text=Add a product by hand').first().click(); await eve.waitForURL('**/items/new'); await fits(eve, 'by-hand');
  await eve.fill('[name=name]', `Test Shelf ${run}`); await eve.selectOption('[name=cat]', one.cat); await eve.fill('[name=m0_name]', 'Shelf 36'); await eve.fill('[name=pages]', '7'); await saved(eve, () => eve.click('button:text-is("Approve")')); assert.match(await main(eve), new RegExp(`Test Shelf ${run}[\\s\\S]*page 7[\\s\\S]*Approved`));
  await eve.click('summary:has-text("Discard this catalog")'); await saved(eve, () => eve.click('text=Discard it')); assert.equal(new URL(eve.url()).pathname, W);
  await eve.goto(at(W + '/upload')); await eve.selectOption('[name=maker]', 'sunline'); await eve.fill('[name=title]', `Made-up catalog ${run}`); await eve.click('summary:has-text("Paste rows instead")'); await eve.fill('[name=rows]', 'Nothing\tuseful\n1\t2'); await saved(eve, () => eve.click('main button:text-is("Continue")')); assert.match(await main(eve), /No column called Product was found/); assert.equal(await eve.inputValue('[name=title]'), `Made-up catalog ${run}`);
  await eve.fill('[name=rows]', `Product\tDescription\n${one.name}\t${words}`); await saved(eve, () => eve.click('main button:text-is("Continue")')); assert.match(await main(eve), /Changes to products you have \(1\)/); ok('a PDF is kept beside a draft typed by hand, rows can be pasted, and a draft can be thrown away');
  assert.deepEqual(problems, []);
} finally { await browser.close(); resetProducts(sql, [one.id, two.id, 'sunline-test-bench-' + run]); sql(`delete from portal.catalog_uploads where title = 'Made-up catalog ${run}'`); }
