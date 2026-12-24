// The email log in the browser: node portal/test/email.browser.mjs
// Needs the running portal and Playwright. Screenshots go to portal/.tmp/shots/email.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {cfg, createPerson, enrolMfa, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const shots = fileURLToPath(new URL('../.tmp/shots/email/', import.meta.url)); mkdirSync(shots, {recursive: true});
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, browser = await chromium.launch(), problems = [], ok = m => console.log('✓ ' + m), T = '/portal/team/email';
const main = page => page.locator('main').innerText(), saved = (page, act) => Promise.all([page.waitForNavigation(), act()]);
const fits = async (page, name) => { for (const width of [320, 390, 1280]) { await page.setViewportSize({width, height: 844}); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} at ${width}`); await page.screenshot({path: `${shots}${name}-${width}.png`, fullPage: true}); } };
async function enter(who, role) {
  const p = await enrolMfa(await createPerson({email: `${who}.${run}@email.test`, password: randomBytes(12).toString('hex'), name: `${who} ${run}`})); sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${role}')`);
  const page = await (await browser.newContext({viewport: {width: 1280, height: 860}, reducedMotion: 'reduce'})).newPage(); page.setDefaultTimeout(10000);
  page.on('pageerror', e => problems.push(e.message)); page.on('console', m => { if (/Content Security Policy/.test(m.text())) problems.push(m.text()); }); page.on('response', r => { if (r.status() >= 500) problems.push(`${r.status()} ${r.url()}`); });
  await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn'); await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
  return page;
}
try {
  const [rae, rio, eli, ada] = await Promise.all([enter('Rae', 'rep'), enter('Rio', 'rep'), enter('Eli', 'executive'), enter('Ada', 'admin')]);

  await rae.goto(at(T)); assert.match(await main(rae), /No mailbox is connected yet/); await fits(rae, 'empty'); await rae.click('main .btn.go'); await fits(rae, 'new');
  await rae.fill('[name=raw]', `From: Dana Cole <dana@bayline.example>\nSubject: Harbor Clinic ${run}\n\nHi Rae,\n\nThe client wants Truly in a wipeable fabric. Can you get me a quote by tomorrow?`); await saved(rae, () => rae.click('text=Fill in the form'));
  assert.equal(await rae.inputValue('[name=sender]'), 'Dana Cole'); assert.equal(await rae.inputValue('[name=maker]'), 'OM Seating'); assert.equal(await rae.inputValue('[name=priority]'), 'high'); assert.match(await rae.inputValue('[name=need]'), /wipeable/); await fits(rae, 'read');
  assert.equal(sql(`select count(*) from portal.email_log where project like '%${run}'`, {tuples: true}), '0'); await saved(rae, () => rae.click('text=Save to the log')); assert.match(await main(rae), /Your move \(1\)[\s\S]*Dana Cole/); await fits(rae, 'list'); ok('a pasted email fills in the form, nothing is saved until the rep says so, and it lands in their log');

  await rae.goto(at(T + '/new')); await rae.fill('[name=sender]', 'Hidden Sender ' + run); await rae.fill('[name=need]', 'Private matter ' + run); await rae.fill('[name=next_step]', 'Call'); await rae.selectOption('[name=handling]', 'private'); await saved(rae, () => rae.click('text=Save to the log'));
  await rae.goto(at('/portal/team')); assert.match(await rae.locator('.next').first().innerText(), /Answer Dana Cole/); await rae.goto(at(T)); await rae.click('a:has-text("Dana Cole")'); await fits(rae, 'one'); const link = new URL(rae.url()).pathname;
  await rae.click('text=Start a project from it'); await rae.waitForURL('**/pipeline/new?email=*'); assert.equal(await rae.inputValue('[name=name]'), 'Harbor Clinic ' + run); assert.equal(await rae.inputValue('[name=source]'), 'email'); ok('an urgent email is on the rep’s home page, and can become a project');

  await eli.goto(at('/portal/executive/email')); let text = await main(eli); assert.ok(text.includes('Harbor Clinic ' + run)); assert.doesNotMatch(text, new RegExp(`(Hidden Sender|Private matter) ${run}`)); assert.match(await eli.locator('tr', {hasText: 'Rae ' + run}).last().innerText(), /Not written yet/); assert.equal(await eli.locator('main form').count(), 0); await fits(eli, 'team');
  for (const [p, path] of [[rio, link], [eli, link], [ada, T], [ada, '/portal/executive/email'], [rae, '/portal/executive/email']]) assert.equal((await p.goto(at(path))).status(), 404, path); ok('the executive sees the team’s log without the private entry, and nobody opens another person’s');

  await rae.goto(at(link)); await rae.selectOption('[name=status]', 'waiting'); await rae.fill('[name=next_step]', ''); await saved(rae, () => rae.click('form button:text-is("Save")')); await rae.waitForSelector('.error:has-text("Say what happens next")'); assert.equal(await rae.inputValue('[name=status]'), 'waiting');
  await rae.selectOption('[name=status]', 'done'); await rae.fill('[name=answer]', 'Sent the quote.'); await saved(rae, () => rae.click('form button:text-is("Save")')); assert.equal(new URL(rae.url()).pathname, T); assert.match(await main(rae), /1 done/);
  await rae.fill('[name=reviewed]', '14'); await rae.fill('[name=summary]', 'Quotes ' + run); await saved(rae, () => rae.click('text=Save the day')); assert.match(await main(rae), new RegExp('14 emails reviewed[\\s\\S]*Quotes ' + run)); await rae.goto(at(T + '?show=done')); assert.match(await main(rae), /Dana Cole/);
  await eli.goto(at('/portal/executive/email')); assert.ok((await main(eli)).includes('Quotes ' + run)); ok('answering, closing the day and correcting a mistake all work');
  assert.deepEqual(problems, []);
} finally { await browser.close(); }
