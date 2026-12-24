// Connecting a mailbox in the browser, against a made-up Google and Microsoft: node portal/test/mailbox.browser.mjs
// Needs Playwright and the running portal, with the CAL_MAIL_ lines from the README in portal/.env.local. Pictures, light and dark, go to portal/.tmp/shots/mailbox.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {fakeMail} from './fake-mail.mjs';
import {cfg, createPerson, enrolMfa, must, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/mailbox/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, problems = [], ok = m => console.log('✓ ' + m), M = '/portal/team/mail', ago = m => new Date(Date.now() - m * 60000).toISOString(), box = `rae.${run}@mailbox.example`;
const fake = fakeMail(), browser = await chromium.launch(); await fake.listen(4815);
const main = page => page.locator('main').innerText(), saved = (page, act) => Promise.all([page.waitForNavigation(), act()]);
const fits = async (page, name) => { for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 844}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} at ${width}`); for (const look of ['light', 'dark']) { await page.evaluate(t => { document.documentElement.dataset.theme = t; }, look); await page.screenshot({path: `${shots}${name}-${width}-${look}.png`, fullPage: true}); } } };
const until = async (page, path, want) => { for (let i = 0; i < 20; i++) { await page.goto(at(path)); if (want.test(await main(page))) return; await page.waitForTimeout(250); } assert.fail(`${want} did not appear on ${path}`); };
async function enter(who, role) {
  const p = await enrolMfa(await createPerson({email: `${who}.${run}@mailbox.test`, password: randomBytes(12).toString('hex'), name: `${who} ${run}`})); sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${role}')`);
  const page = await (await browser.newContext({viewport: {width: 1280, height: 860}, reducedMotion: 'reduce'})).newPage(); page.setDefaultTimeout(10000); page.who = p;
  page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); page.on('response', r => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn'); await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
  return page;
}
try {
  const [rae, rio, eli, ada] = await Promise.all([enter('Rae', 'rep'), enter('Rio', 'rep'), enter('Eli', 'executive'), enter('Ada', 'admin')]), sam = {name: 'Sam Oak', address: `sam@alder-${run}.example`};
  const add = (name, contact) => must(rpc(rae.who.token, 'add_deal', {p_name: name, p_company_name: 'Alder', p_contact: contact, p_source: 'phone', p_details: 'x', p_value: null, p_close: null, p_next_step: '', p_next_on: null, p_account: null, p_lead: null, p_mine: true, p_key: randomUUID()}));
  const lab = await add('Alder Labs ' + run, sam.address), eve = {name: 'Eve <b>Hart</b>', address: `eve@alder-${run}.example`}, me = {name: 'Rae', address: box}, m = (id, o) => ({id: id + run, thread: 'th' + id + run, at: ago(5), sent: false, from: sam, to: [me], subject: 'x', ...o});
  fake.boxes.set(box, [m('one', {subject: 'Chairs for the lab', at: ago(60)}), m('two', {thread: 'thone' + run, sent: true, from: me, to: [sam], subject: 'Re: Chairs for the lab', at: ago(30)}), m('three', {from: eve, subject: 'New building ' + run}), m('four', {from: {address: 'news@trends.example'}, bulk: true, subject: 'Trends'}), m('five', {subject: 'Commission question ' + run}), m('six', {from: {name: 'Boss', address: 'boss@mailbox.example'}, subject: 'Inside Cal'}), m('seven', {from: {name: 'Pat', address: 'pat@home.example'}, subject: 'Soccer ' + run})]);

  await rae.goto(at(M)); assert.match(await main(rae), /Connect with Google[\s\S]*Connect with Microsoft/); await fits(rae, 'connect');
  fake.state.deny = 'user'; await rae.click('text=Connect with Google'); await rae.waitForSelector('.error:has-text("permission was not given")'); fake.state.deny = 'AADSTS65001: needs approval'; await rae.click('text=Connect with Microsoft'); await rae.waitForSelector('.error:has-text("administrator has to approve")'); fake.state.deny = '';
  fake.state.partial = true; await rae.click('text=Connect with Google'); await rae.waitForSelector('.error:has-text("permission was not given")'); fake.state.partial = false;
  fake.state.next = 'rae.private@home.example'; await rae.click('text=Connect with Google'); await rae.waitForSelector('.error:has-text("Only a Cal work mailbox")'); assert.equal(fake.keys.size, 0, 'unused keys are handed back'); ok('a refused, unapproved, half-allowed or personal mailbox is not connected, and the page says why');

  await rae.goto(at(`${M}/back?state=made-up&code=x`)); assert.match(await main(rae), /took too long or was opened twice/); await rio.goto(at(M));
  fake.state.next = box; const held = rae.waitForRequest(r => r.url().includes('/back?')); await rae.click('text=Connect with Google'); const used = (await held).url(); await rae.waitForURL(at(M));
  await rio.goto(used); assert.match(await main(rio), /took too long/); await until(rae, M, /To file \(2\)[\s\S]*Filed \(2\)[\s\S]*Private \(1\)/); let text = await main(rae); assert.match(text, /Eve <b>Hart<\/b>/); assert.doesNotMatch(text, /Trends|Inside Cal|Commission question/); await fits(rae, 'to-file'); ok('one sign-in connects the mailbox, and emails sort themselves into filed, to file and private');

  const card = t => rae.locator('.mails .card', {hasText: t}); await saved(rae, () => card('New building').getByRole('button', {name: /Alder Labs/}).click()); await saved(rae, () => card('Soccer').getByRole('button', {name: /Not work/}).click()); assert.match(await main(rae), /To file \(0\)[\s\S]*Filed \(3\)/); await fits(rae, 'done');
  await rae.goto(at(`/portal/team/pipeline/${lab}`)); text = await main(rae); assert.match(text, /Emails \(3\)/i); assert.match(text, /Emailed Sam Oak: Re: Chairs for the lab/); assert.doesNotMatch(text, /Commission question/); await fits(rae, 'project');
  await eli.goto(at(`/portal/executive/pipeline/${lab}`)); text = await main(eli); assert.match(text, /New building/); assert.doesNotMatch(text, /Commission question|Open in my mailbox|Move or take off/); ok('filed emails are on the project for the rep and the executive, a private one is not');

  await rae.goto(at(M + '?show=filed')); await fits(rae, 'filed'); await rae.click('a:has-text("New building")'); await fits(rae, 'one'); const link = new URL(rae.url()).pathname; for (const p of [rio, eli, ada]) assert.equal((await p.goto(at(link))).status(), 404); assert.match(await rae.getAttribute('a:has-text("Open it in my mailbox")', 'href'), /^https:\/\/mail\.google\.com\//);
  await saved(rae, () => rae.click('text=Take it off')); await rae.goto(at(link)); await rae.click('text=Start a project from it'); await rae.waitForURL('**/pipeline/new?mail=*'); assert.equal(await rae.inputValue('[name=name]'), 'New building ' + run); assert.ok((await rae.inputValue('[name=contact]')).includes(eve.address));
  await rae.goto(at(link)); await rae.selectOption('[name=to]', `deal:${lab}`); await saved(rae, () => rae.click('button:text-is("File it")')); assert.match(await main(rae), /Filed \(3\)/); await rae.goto(at(M + '?show=private')); assert.match(await main(rae), /Commission question/); ok('an email can be moved, started as a project or kept private, and nobody else opens it');

  await ada.goto(at('/portal/admin/mail')); text = await main(ada); assert.ok(text.includes(box)); assert.ok((await ada.locator('main').textContent()).includes(cfg.origin + M + '/back')); assert.doesNotMatch(text, /made-up|Chairs for the lab/); await fits(ada, 'admin'); assert.equal((await ada.goto(at(M))).status(), 404); assert.equal((await rae.goto(at('/portal/admin/mail'))).status(), 404);
  await rae.goto(at(M + '?show=settings')); await fits(rae, 'settings'); await saved(rae, () => rae.click('text=Disconnect my email')); assert.match(await main(rae), /Connect with Google/); assert.ok(!sql(`select count(*) from portal_private.mailbox_keys where user_id = '${rae.who.id}'`, {tuples: true}).match(/[1-9]/)); assert.ok(![...fake.keys.values()].includes(box)); await rae.goto(at(`/portal/team/pipeline/${lab}`)); assert.match(await main(rae), /Emails \(3\)/i); ok('an admin sees who is connected and no email; disconnecting hands the key back and keeps what was filed');

  await rae.goto(at(M)); await rae.click('text=Connect with Microsoft'); await rae.waitForURL(at(M)); await until(rae, M, /Last checked/); assert.match(await main(rae), /To file/);
  sql(`update portal.mailboxes set tried_at = null where user_id = '${rae.who.id}'`); fake.keys.clear(); await saved(rae, () => rae.click('text=Check now')); assert.match(await main(rae), /permission has ended/); await rae.goto(at('/portal/team')); assert.match(await main(rae), /Connect your email again/); await rae.goto(at(M)); await saved(rae, () => rae.click('a.btn:has-text("Connect again")')); await until(rae, M, /Last checked/); assert.doesNotMatch(await main(rae), /permission has ended/); ok('Microsoft works the same way, and an ended permission is said on the home page and mended with one press');
  assert.ok(fake.calls.filter(c => /\/(gmail|v1\.0)\//.test(c.path)).every(c => c.method === 'GET'), 'nothing in a mailbox was changed'); assert.deepEqual(problems, []);
} finally { await browser.close(); await fake.close(); }
