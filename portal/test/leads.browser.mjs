// The Leads section in a real browser: node portal/test/leads.browser.mjs
// Needs the running portal and Playwright. Adds two made-up leads and takes them away again.
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {cfg, createPerson, enrolMfa, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {leads} from './fixtures-preview.mjs';

const {chromium} = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, problems = [];
const mine = leads.slice(0, 2).map((l, i) => ({...l, id: randomUUID(), org: `Zz ${run} ${i}`, city: i ? 'Oakland' : 'San Jose'})), ids = mine.map(l => `'${l.id}'`).join();
const [client, ...staff] = await Promise.all(['client', 'rep', 'exec'].map(who => createPerson({email: `${who}.${run}@leads.test`, password: randomBytes(12).toString('hex'), name: who}))), [rep, exec] = await Promise.all(staff.map(enrolMfa));
sql(`insert into portal.staff_roles (user_id, role) values ('${rep.id}', 'rep'), ('${exec.id}', 'executive')`);
for (const l of mine) sql(`insert into portal.leads values ('${l.id}', $j$${JSON.stringify(l)}$j$, '${l.foundOn}')`);
async function open(p) {
  const page = await (await browser.newContext({viewport: {width: 1280, height: 900}})).newPage(); page.setDefaultTimeout(8000);
  page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); });
  await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn');
  if (p.secret) { await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); } await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname)); return page;
}
try {
  const [desk, boss, guest] = await Promise.all([rep, exec, client].map(open));
  await desk.goto(at('/portal/team')); await desk.click('.tabs >> text=Leads'); await desk.waitForSelector('h1:text-is("Leads")');
  await desk.fill('[name=q]', run); assert.equal(await desk.locator('.leads tbody tr:visible').count(), 2);
  for (const g of await desk.locator('[data-group]:visible').all()) assert.match(await g.locator('[data-count]').innerText(), new RegExp(`^${await g.locator('tbody tr:visible').count()} project`)); // each sector counts what it shows
  assert.equal(await desk.locator('button:text-is("Find new leads")').count(), 1); await desk.selectOption('[name=city]', 'Oakland'); assert.equal(await desk.locator('.leads tbody tr:visible').count(), 1);
  await desk.fill('[name=q]', 'nothing like this'); await desk.waitForSelector('[data-none]:visible'); await desk.fill('[name=q]', run);
  await desk.click('.leads tbody tr:visible a'); await desk.waitForSelector('h2:text-is("Who is on it")'); assert.equal(await desk.locator('.pitch li').count(), 3);
  const one = `/portal/team/leads/${mine[0].id}`; await desk.goto(at(one)); await desk.click('text=Add to pipeline'); assert.match(await desk.inputValue('[name=name]'), new RegExp(run)); await desk.fill('[name=next_step]', 'Call the architect'); await desk.fill('[name=next_on]', '2099-01-05'); await desk.click('text=Add to the pipeline'); await desk.waitForURL(u => !u.pathname.endsWith('/new'));
  await desk.goto(at(one)); await desk.waitForSelector('text=In the pipeline: project'); await desk.click('#contacts li:nth-child(2) >> text=Email'); await desk.waitForSelector('h1:text-is("Sam Example")');
  await desk.fill('[data-to]', 'sam@studio.test'); await desk.fill('[data-subject]', 'Chairs & desks'); const link = k => desk.getAttribute(`[data-open=${k}]`, 'href');
  assert.match(await link('mail'), /^mailto:sam@studio\.test\?subject=Chairs%20%26%20desks&body=Hello%20Sam/); assert.equal(new URL(await link('gmail')).searchParams.get('su'), 'Chairs & desks'); assert.equal(new URL(await link('outlook')).searchParams.get('to'), 'sam@studio.test');
  await desk.goto(at(one)); await desk.click('#contacts >> text=Phone'); assert.equal(await desk.getAttribute('a[href^="tel:"]', 'href'), 'tel:+14155550101');
  await desk.goto(at(one)); await desk.click('#linkedin summary'); await desk.fill('#linkedin [name=name]', 'Dana Example'); await desk.fill('#linkedin [name=url]', 'linkedin.com/in/dana-example/?x=1'); await desk.fill('#linkedin [name=firm]', 'Example Studio'); await desk.click('text=Save person');
  await desk.waitForSelector('#linkedin .people >> text=Dana Example'); assert.equal(await desk.getAttribute('#linkedin .people a', 'href'), 'https://www.linkedin.com/in/dana-example'); await desk.click('#linkedin >> text=Message'); await desk.waitForSelector('h1:text-is("Dana Example")');
  assert.match(await desk.locator('textarea').first().inputValue(), /^Hello Dana, .*Cal Ergonomics/); assert.equal(await desk.getAttribute('a.btn.go', 'href'), 'https://www.linkedin.com/in/dana-example'); await desk.click('[data-copy] >> nth=0'); await desk.waitForFunction(() => /Copied|Selected/.test(document.querySelector('[data-copied]').textContent));
  await desk.goto(at(one)); await desk.click('#linkedin >> text="Find people" >> nth=0'); await desk.waitForSelector('text=/Not switched on yet|Look for people here/'); // the local stack has no contact database key
  await desk.goto(at('/portal/team/leads')); await desk.click('text=/^All \\d+ design firms$/'); await desk.waitForSelector('h1:text-is("Design firms")'); await desk.waitForSelector('.firm-card >> text=Example Studio');
  assert.equal((await desk.goto(at(one + '/find'))).status(), 200); // how an open page is re-checked
  for (const c of ['9', 'x']) assert.equal((await desk.goto(at(`${one}/find?c=${c}`))).status(), 404);
  for (const c of ['9', 'x', '-1']) assert.equal((await desk.goto(at(`${one}/call?c=${c}`))).status(), 404);
  for (const to of ['/portal/team', '/portal/team/leads', one, one + '/call?c=1', one + '/email?c=1', one + '/linkedin?c=1', one + '/find?c=0', '/portal/team/leads/firms']) { await desk.goto(at(to)); for (const width of [320, 390, 1280]) { await desk.setViewportSize({width, height: 800}); assert.ok(await desk.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0, `${to} at ${width}`); } }
  await desk.goto(at(one)); await desk.click('#linkedin >> text=Remove'); await desk.waitForSelector('text=Nobody saved yet');
  for (const page of [boss, guest]) for (const to of ['', '/firms', '/' + mine[0].id, `/${mine[0].id}/call`, `/${mine[0].id}/email`, `/${mine[0].id}/linkedin?c=1`, `/${mine[0].id}/find?c=0`]) assert.ok([403, 404].includes((await page.goto(at('/portal/team/leads' + to))).status()));
  assert.equal((await desk.goto(at('/portal/team/leads/' + randomUUID()))).status(), 404);
  assert.deepEqual(problems, []); console.log('✓ a rep finds, narrows and opens leads at every width; an executive and a client are refused');
} finally { sql(`delete from portal.deals where lead_id in (${ids}); delete from portal.leads where id in (${ids})`); await browser.close(); }
