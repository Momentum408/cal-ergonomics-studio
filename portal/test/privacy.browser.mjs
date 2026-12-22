// Whose board is on screen? Real browsers against the running portal: node portal/test/privacy.browser.mjs
// Ana has a saved project with a private name, plus an unsaved edit. Every scenario has its own browser profile and
// a watcher that records Ana's words the moment they appear anywhere in the page or in a form field.
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {cfg, createPerson, must, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, PUBLIC = '/products/index.html', ME = '**/portal/api/me';
const NAME = 'Orchid Wing', EDITED = 'Orchid Wing revised', SPEC = 'ORCHID-7', SECRET = 'orchid';
const person = async (who, company) => { const p = await createPerson({email: `${who}.${run}@${who}.test`, password: randomBytes(12).toString('hex'), name: who}); p.company = await must(rpc(p.token, 'create_company', {p_name: company})); return p; };
const items = [{id: 'truly', space: 'corporate', zone: '', qty: 7, note: 'orchid note', cfg: {spec: SPEC, title: 'Truly orchid', head: 'Orchid back', opts: [], unit: 10, pv: 'x', at: '2026-12-21'}}];
const [ana, ben] = await Promise.all([person('ana', 'Ana Co'), person('ben', 'Ben Co')]);
const saved = await must(rpc(ana.token, 'save_board', {p_company: ana.company, p_project: null, p_name: NAME, p_items: items, p_expected_version: null, p_save_key: randomUUID()}));
const browser = await chromium.launch();

const seen = new Map(), forget = page => { seen.get(page.context()).length = 0; };
async function profile() {
  const context = await browser.newContext({viewport: {width: 1280, height: 900}});
  // kept outside the page, so a word drawn just before the page reloads itself still counts
  const leaks = []; seen.set(context, leaks); await context.exposeFunction('leaked', t => { leaks.push(t); });
  await context.addInitScript(secret => {
    const look = () => { const t = (document.body?.innerText || '') + ' ' + (document.querySelector('dialog.board')?.textContent || '') + ' ' + [...document.querySelectorAll('input,textarea')].map(i => i.value).join(' '); if (t.toLowerCase().includes(secret)) window.leaked(t.toLowerCase().split(secret)[1].slice(0, 40)); };
    new MutationObserver(look).observe(document, {childList: true, subtree: true, characterData: true, attributes: true});
    addEventListener('DOMContentLoaded', look); setInterval(look, 25);
  }, SECRET);
  const page = await context.newPage(); page.setDefaultTimeout(8000);
  return {context, page};
}
async function login(page, p) {
  await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn'); await page.waitForURL('**/portal/c/*');
}
// the page may reload itself once to drop half-finished work it had already drawn; ask again if that interrupts
const ask = async (page, ...args) => { for (let i = 0; ; i++) try { return await page.evaluate(...args); } catch (e) { if (i > 3 || !/context was destroyed|navigation/i.test(e.message)) throw e; await page.waitForLoadState(); await page.waitForFunction(() => window.calBoard && document.querySelector('[data-portal-link]')?.textContent); } };
const board = page => ask(page, () => ({items: window.calBoard.items, name: document.querySelector('.board-project input').value, stored: localStorage.getItem('cal-project-board-v1')}));
const settled = (page, text) => page.waitForFunction(t => document.querySelector('[data-portal-link]')?.textContent === t, text);
const anaSees = page => page.waitForFunction(n => window.calBoard?.items.length === 1 && document.querySelector('.board-project input').value === n, EDITED);
// what a guest must find: no board, no words of Ana's on screen, and nothing readable in storage
async function nothingOfAna(page) {
  const b = await board(page); assert.equal(b.items.filter(i => i.cfg?.spec === SPEC).length, 0); assert.ok(!b.name.toLowerCase().includes(SECRET));
  assert.deepEqual(seen.get(page.context()), [], 'nothing of hers was ever drawn');
  const stored = await ask(page, () => [localStorage, sessionStorage].flatMap(s => Object.keys(s).map(k => k + Storage.prototype.getItem.call(s, k))).join('\n'));
  for (const word of [SECRET, ana.id, ana.company, saved.project_id, ana.email]) assert.ok(!stored.toLowerCase().includes(word), word + ' is readable in storage');
}
// Ana signs in, opens her project and renames it without saving
async function openAndEdit() {
  const {context, page} = await profile(); await login(page, ana);
  await page.goto(at(`/portal/c/${ana.company}/p/${saved.project_id}`)); await page.click('[data-open-project]'); await page.waitForURL('**/products/index.html*');
  await page.waitForFunction(n => window.calBoard?.items.length === 1 && document.querySelector('.board-project input').value === n, NAME);
  await page.waitForSelector('dialog.board[open]'); await page.fill('.board-project input', EDITED);
  await page.waitForFunction(() => /not saved/.test(document.querySelector('.board-head p').textContent)); await page.waitForTimeout(150);
  assert.ok(seen.get(context).length > 0, 'the watcher does notice her words when they are on screen');
  return {context, page};
}
const endSessions = p => sql(`delete from auth.sessions where user_id = '${p.id}'`);
const asHidden = (page, hidden) => page.evaluate(h => { Object.defineProperty(document, 'hidden', {configurable: true, get: () => h}); document.dispatchEvent(new Event('visibilitychange')); }, hidden);

const scenarios = {
  async 'guest boards work as before, offline too'() {
    const {page} = await profile(); await page.route(ME, r => r.abort()); await page.goto(at(PUBLIC));
    await page.evaluate(() => window.calBoard.add('truly', '', '')); await page.reload(); await page.waitForFunction(() => window.calBoard?.items.length === 1);
    await page.unroute(ME); await page.reload(); await settled(page, 'Sign in'); assert.equal((await board(page)).items[0].id, 'truly');
    const tab = await page.context().newPage(); await tab.goto(at(PUBLIC)); await tab.evaluate(() => window.calBoard.add('om5-active', '', '')); await page.waitForFunction(() => window.calBoard.items.length === 2);
  },
  async 'expired session: a new visit shows an empty guest board, and the same person gets the unsaved edit back'() {
    const {context, page} = await openAndEdit(); await context.clearCookies(); await page.goto('about:blank'); forget(page);
    await page.goto(at(PUBLIC)); await settled(page, 'Sign in'); await nothingOfAna(page);
    await page.evaluate(() => window.calBoard.add('om5-active', '', '')); // a guest uses the browser meanwhile
    await login(page, ana); await page.goto(at(PUBLIC)); await anaSees(page);
    assert.equal((await board(page)).items.length, 1, 'the guest line is not mixed in'); await page.evaluate(() => window.calBoard.open());
    await page.click('[data-portal-add]'); await page.waitForFunction(() => window.calBoard.items.length === 2);
  },
  async 'failed identity lookup: hidden while it fails, back when it works'() {
    const {page} = await openAndEdit(); await page.route(ME, r => r.abort()); await page.goto('about:blank'); forget(page);
    await page.goto(at(PUBLIC)); await page.waitForFunction(() => /can’t reach your account/.test(document.querySelector('[data-portal-box]').textContent)); await nothingOfAna(page);
    await page.unroute(ME); await page.route(ME, r => r.fulfill({status: 500, body: 'x'})); await page.reload(); await page.waitForFunction(() => /can’t reach/.test(document.querySelector('[data-portal-box]').textContent)); await nothingOfAna(page);
    await page.unroute(ME); await page.evaluate(() => dispatchEvent(new Event('online'))); await anaSees(page);
  },
  async 'a slow identity lookup draws nothing early'() {
    const {page} = await openAndEdit(); await page.route(ME, async r => { await new Promise(d => setTimeout(d, 1200)); await r.continue(); }); await page.goto('about:blank'); forget(page);
    await page.goto(at(PUBLIC)); await page.waitForTimeout(700); await nothingOfAna(page); await anaSees(page);
  },
  async 'going offline on an open page hides the board, with the dialog and review closed'() {
    const {context, page} = await openAndEdit(); await page.click('[data-act=review]'); await context.setOffline(true);
    await page.waitForFunction(() => window.calBoard.items.length === 0); assert.equal(await page.locator('dialog.board[open]').count(), 0);
    assert.ok(!(await page.evaluate(() => document.querySelector('dialog.board').textContent + document.querySelector('#board-review-text').value)).toLowerCase().includes(SECRET));
    await context.setOffline(false); await anaSees(page);
  },
  async 'a stale tab: the session ends elsewhere, and returning to the tab shows nothing'() {
    const {context, page} = await openAndEdit(); await page.locator('.board-note').first().evaluate(n => { n.closest('details').open = true; n.focus(); }); await page.keyboard.type(' orchid half typed');
    await asHidden(page, true); assert.equal((await board(page)).items.length, 0, 'hidden tabs hold nothing'); await page.waitForTimeout(100);
    await context.clearCookies(); await page.evaluate(() => { window.old = true; }); forget(page); await asHidden(page, false);
    await page.waitForFunction(() => !window.old && document.readyState === 'complete'); // the page draws itself again without her half-finished work
    await settled(page, 'Sign in'); await nothingOfAna(page);
    await login(page, ana); await page.goto(at(PUBLIC)); await anaSees(page); assert.match((await board(page)).items[0].note, /half typed/, 'a half-typed note was kept');
  },
  async 'two tabs: signing out in one empties the other and deletes the locked board'() {
    const {context, page} = await openAndEdit(); const tab = await context.newPage(); await tab.goto(at('/portal/')); await tab.waitForURL('**/portal/c/*');
    await tab.waitForFunction(() => localStorage.getItem('cal-project-board-v1')); await tab.click('.who summary'); await tab.click('[data-logout] button'); assert.match(await tab.locator('[data-logout] .error').innerText(), /not saved/); await tab.click('[data-logout] button'); await tab.waitForURL('**/signed-out');
    await page.waitForFunction(() => window.calBoard.items.length === 0); assert.equal(await page.evaluate(() => Object.keys(localStorage).filter(k => k !== 'cal-units').length), 0);
    forget(page); await page.reload(); await settled(page, 'Sign in'); await nothingOfAna(page);
  },
  async 'two tabs: an edit in one reaches the other'() {
    const {context, page} = await openAndEdit(); const tab = await context.newPage(); await tab.goto(at(PUBLIC)); await anaSees(tab);
    await page.locator('.board-qty input').first().fill('21'); await page.keyboard.press('Tab'); await tab.waitForFunction(() => window.calBoard.items[0].qty === 21);
  },
  async 'account change: the other person never sees it, in new or open tabs, and their work stays apart'() {
    const {context, page} = await openAndEdit(); const tab = await context.newPage(); await login(tab, ben); await tab.waitForTimeout(300);
    await page.waitForFunction(() => window.calBoard.items.length === 0); forget(tab); await tab.goto(at(PUBLIC)); await settled(tab, 'My projects'); await nothingOfAna(tab);
    await tab.evaluate(() => window.calBoard.add('om5-active', '', '')); await page.waitForFunction(() => window.calBoard.items[0]?.id === 'om5-active');
    await tab.goto(at('/portal/')); await tab.waitForSelector('[data-local-board]:not([hidden])'); await tab.click('.who summary'); await tab.click('[data-logout] button'); await tab.click('[data-logout] button'); await tab.waitForURL('**/signed-out');
    await login(tab, ana); await tab.goto(at(PUBLIC)); await anaSees(tab); assert.equal((await board(tab)).items.length, 1, "none of Ben's lines");
  },
  async 'back button: after signing out, earlier pages come back empty'() {
    const {page} = await openAndEdit(); await page.goto(at('/portal/')); await page.waitForURL('**/portal/c/*'); await page.waitForFunction(() => localStorage.getItem('cal-project-board-v1'));
    await page.click('.who summary'); await page.click('[data-logout] button'); await page.click('[data-logout] button'); await page.waitForURL('**/signed-out');
    for (let i = 0; i < 3; i++) { await page.goBack().catch(() => {}); await page.waitForTimeout(400); assert.ok(!(await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('input')].map(x => x.value).join())).toLowerCase().includes(SECRET), page.url()); }
  },
  async 'a spec sheet typed while signed in is not shown to the next visitor, and returns to its owner'() {
    const {context, page} = await openAndEdit(); await page.goto(at('/spaces/spec.html?space=healthcare')); await settled(page, 'My projects').catch(() => {});
    await page.waitForFunction(() => localStorage.getItem('cal-portal-who')); const field = page.locator('#spec-project input').first(); await field.fill('Orchid clinic');
    await context.clearCookies(); await page.reload(); await page.waitForFunction(() => !localStorage.getItem('cal-portal-who')); await page.waitForTimeout(500); assert.equal(await page.locator('#spec-project input').first().inputValue(), '');
    await login(page, ana); await page.goto(at('/spaces/spec.html?space=healthcare')); await page.waitForFunction(() => document.querySelector('#spec-project input').value === 'Orchid clinic');
  },
};
let failed = 0;
try {
  const only = process.argv[2], list = Object.entries(scenarios).filter(([n]) => !only || n.includes(only));
  // four at a time, so a slow machine does not turn waits into failures
  await Promise.all(Array.from({length: 4}, async () => { for (let next; (next = list.shift());) {
    try { await next[1](); console.log('✓ ' + next[0]); } catch (e) { failed++; console.log(`✗ ${next[0]}\n  ${e.message.split('\n').slice(0, 6).join('\n  ')}\n  ${e.stack.split('\n').filter(l => l.includes('privacy.browser')).slice(0, 2).join('\n')}`); }
  } }));
  // last, because it ends every one of Ana's sessions: removed at the server while a page is open
  if (!only) { const {page} = await openAndEdit(); endSessions(ana); await page.goto('about:blank'); forget(page); await page.goto(at(PUBLIC)); await settled(page, 'Sign in'); await nothingOfAna(page); console.log('✓ a session ended at the server (cookie still present) shows a guest board'); }
} catch (e) { failed++; console.error(e.message, e.stack); }
await browser.close();
process.exitCode = failed ? 1 : 0;
