// Whose board is on screen? Real browsers against the running portal: node portal/test/privacy.browser.mjs
// Ana has a saved project with a private name, plus an unsaved edit. Every scenario has its own browser profile and
// a watcher that records Ana's words the moment they appear anywhere in the page or in a form field.
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {cfg, createPerson, enrolMfa, must, rpc, totp} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const run = randomBytes(3).toString('hex'), at = p => cfg.origin + p, PUBLIC = '/products/index.html', ME = '**/portal/api/me*';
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
    const look = () => { const t = (document.body?.innerText || '') + ' ' + (document.documentElement.hasAttribute('data-cal-hidden') ? '' : document.querySelector('dialog.board')?.textContent || '') + ' ' + (document.documentElement.hasAttribute('data-cal-hidden') ? '' : [...document.querySelectorAll('input,textarea')].map(i => i.value).join(' ')); if (t.toLowerCase().includes(secret)) window.leaked(t.toLowerCase().split(secret)[1].slice(0, 40)); };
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
const board = page => ask(page, () => ({items: window.calBoard?.items || [], name: document.querySelector('.board-project input')?.value || '', stored: localStorage.getItem('cal-project-board-v1')}));
// settled: identity is known AND the page's own board has started, so "nothing of hers" is never checked on a page that has not drawn yet
const settled = (page, text) => page.waitForFunction(t => document.querySelector('[data-portal-link]')?.textContent === t && (!!window.calBoard || !document.querySelector('script[src*="project-board.js"]')), text);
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

const SHEET = '/spaces/spec.html?space=healthcare', sheet = page => page.locator('#spec-project input').first();
const readable = (page, asIs) => ask(page, () => [localStorage, sessionStorage].flatMap(s => Object.keys(s).filter(k => !/^cal-portal-(private|sealed)/.test(k)).map(k => k + Storage.prototype.getItem.call(s, k))).join('\n')).then(t => asIs ? t : t.toLowerCase());
const scenarios = {
  async 'guest boards work as before, offline too'() {
    const {page} = await profile(); await page.route(ME, r => r.abort()); await page.goto(at(PUBLIC));
    await page.evaluate(() => window.calBoard.add('truly', '', '')); await page.reload(); await page.waitForFunction(() => window.calBoard?.items.length === 1);
    await page.unroute(ME); await page.reload(); await settled(page, 'Sign in'); assert.equal((await board(page)).items[0].id, 'truly');
    const tab = await page.context().newPage(); await tab.goto(at(PUBLIC)); await tab.evaluate(() => window.calBoard.add('om5-active', '', '')); await page.waitForFunction(() => window.calBoard?.items.length === 2);
  },
  async 'expired session: a new visit shows an empty guest board, and the same person gets the unsaved edit back'() {
    const {context, page} = await openAndEdit(); await context.clearCookies(); await page.goto('about:blank'); forget(page);
    await page.goto(at(PUBLIC)); await settled(page, 'Sign in'); await nothingOfAna(page);
    await page.evaluate(() => window.calBoard.add('om5-active', '', '')); // a guest uses the browser meanwhile
    await login(page, ana); await page.goto(at(PUBLIC)); await anaSees(page);
    assert.equal((await board(page)).items.length, 1, 'the guest line is not mixed in'); await page.evaluate(() => window.calBoard.open());
    await page.click('[data-portal-add]'); await page.waitForFunction(() => window.calBoard?.items.length === 2);
  },
  async 'failed identity lookup: hidden while it fails, back when it works'() {
    const {page} = await openAndEdit(); await page.route(ME, r => r.abort()); await page.goto('about:blank'); forget(page);
    await page.goto(at(PUBLIC)); await page.waitForFunction(() => /can’t reach your account/.test(document.querySelector('[data-portal-box]')?.textContent)); await nothingOfAna(page);
    await page.unroute(ME); await page.route(ME, r => r.fulfill({status: 500, body: 'x'})); await page.reload(); await page.waitForFunction(() => /can’t reach/.test(document.querySelector('[data-portal-box]')?.textContent)); await nothingOfAna(page);
    await page.unroute(ME); await page.evaluate(() => dispatchEvent(new Event('online'))); await anaSees(page);
  },
  async 'a slow identity lookup draws nothing early'() {
    const {page} = await openAndEdit(); await page.route(ME, async r => { await new Promise(d => setTimeout(d, 1200)); await r.continue(); }); await page.goto('about:blank'); forget(page);
    await page.goto(at(PUBLIC)); await page.waitForTimeout(700); await nothingOfAna(page); await anaSees(page);
  },
  async 'going offline on an open page hides the board, with the dialog and review closed'() {
    const {context, page} = await openAndEdit(); await page.click('[data-act=review]'); await context.setOffline(true);
    await page.waitForFunction(() => window.calBoard?.items.length === 0); assert.equal(await page.locator('dialog.board[open]').count(), 0);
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
    await page.waitForFunction(() => window.calBoard?.items.length === 0); await settled(page, 'Sign in'); assert.deepEqual(await ask(page, () => Object.keys(localStorage).filter(k => !['cal-units', 'cal-recent'].includes(k) && localStorage[k] !== '[]')), []);
    forget(page); await page.reload(); await settled(page, 'Sign in'); await nothingOfAna(page);
  },
  async 'slow scripts: the next person sees nothing of hers at any moment while the page is still starting'() {
    const {context, page} = await openAndEdit(); await page.goto('about:blank'); await login(page, ben); await page.goto('about:blank'); forget(page);
    let release; const wait = new Promise(done => { release = done; }); await context.route('**/spaces/project-board.js*', async r => { await wait; await r.continue(); });
    await page.goto(at(PUBLIC), {waitUntil: 'commit'}); await page.waitForFunction(() => document.querySelector('[data-portal-link]')?.textContent === 'My projects');
    assert.equal(await page.evaluate(() => window.calBoard === undefined), true, 'identity is settled before the board exists'); await page.waitForTimeout(1500); assert.deepEqual(seen.get(context), []);
    release(); await settled(page, 'My projects'); await page.waitForTimeout(300); await nothingOfAna(page); assert.equal((await board(page)).items.length, 0);
  },
  async 'leaving while work is still being locked: nothing is lost and nothing is left readable'() {
    const {context, page} = await profile(); await page.goto(at(SHEET)); await sheet(page).pressSequentially('Lobby');
    await context.addInitScript(() => { if (sessionStorage.getItem('test-slow')) { sessionStorage.removeItem('test-slow'); const real = SubtleCrypto.prototype.encrypt; SubtleCrypto.prototype.encrypt = async function (...a) { await new Promise(r => setTimeout(r, 3000)); return real.apply(this, a); }; } });
    await page.goto(at('/portal/login')); await page.fill('[name=email]', ben.email); await page.fill('[name=password]', ben.password); await page.evaluate(() => sessionStorage.setItem('test-slow', '1')); await page.click('main .btn'); await page.waitForURL('**/portal/c/*');
    await page.waitForFunction(() => localStorage.getItem('cal-portal-for')); await page.goto(at(SHEET)); await page.waitForFunction(() => document.querySelector('#spec-project input')?.value === 'Lobby');
    await page.waitForFunction(() => !Object.keys(localStorage).includes('cal-spec-healthcare')); await page.waitForTimeout(200); assert.ok(!(await readable(page)).includes('lobby'));
  },
  async 'the locked copy can not be stored: the guest copy stays where it was'() {
    const {context, page} = await profile(); await page.goto(at(SHEET)); await sheet(page).pressSequentially('Lobby');
    await context.addInitScript(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('cal-portal-private:')) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; });
    await login(page, ben); await page.waitForFunction(() => localStorage.getItem('cal-portal-for')); await page.waitForTimeout(800); assert.match(await page.evaluate(() => Object.entries(localStorage).join()), /Lobby/);
  },
  async 'an older locked copy exists, the page draws before identity is known, and the update fails: the new work stays'() {
    const {context, page} = await profile(); await login(page, ben); await page.goto(at(PUBLIC)); await settled(page, 'My projects'); await page.evaluate(() => window.calBoard.add('om5-active', '', ''));
    await page.waitForFunction(() => Object.keys(localStorage).some(k => k.startsWith('cal-portal-private:'))); await page.waitForTimeout(300); const older = await page.evaluate(() => localStorage['cal-portal-private:' + localStorage['cal-portal-for']]); assert.ok(older);
    await context.clearCookies(); await page.goto(at(SHEET)); await settled(page, 'Sign in'); await sheet(page).pressSequentially('Lobby'); await page.waitForFunction(() => /Lobby/.test(localStorage['cal-spec-healthcare']));
    await context.addInitScript(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (String(k).startsWith('cal-portal-private:')) throw new DOMException('full', 'QuotaExceededError'); return real.call(this, k, v); }; });
    await login(page, ben); let asked = 0, loads = 0; await page.route(ME, async r => { if (!asked++) await new Promise(done => setTimeout(done, 5000)); await r.continue(); }); page.on('domcontentloaded', () => loads++);
    await page.goto(at(SHEET)); await page.waitForFunction(() => document.querySelector('#spec-project input')?.value === 'Lobby', null, {timeout: 15000}); assert.equal(loads, 2, 'drawn too early, so loaded once more');
    const now = await page.evaluate(() => ({guest: localStorage['cal-spec-healthcare'], older: localStorage['cal-portal-private:' + localStorage['cal-portal-for']]})); assert.match(now.guest || '', /Lobby/, 'the only stored copy of the new work'); assert.equal(now.older, older, 'the older locked copy is untouched');
  },
  async 'two tabs: an edit in one reaches the other'() {
    const {context, page} = await openAndEdit(); const tab = await context.newPage(); await tab.goto(at(PUBLIC)); await anaSees(tab);
    await page.locator('.board-qty input').first().fill('21'); await page.keyboard.press('Tab'); await tab.waitForFunction(() => window.calBoard?.items[0]?.qty === 21);
  },
  async 'account change: the other person never sees it, in new or open tabs, and their work stays apart'() {
    const {context, page} = await openAndEdit(); const tab = await context.newPage(); await login(tab, ben); await tab.waitForTimeout(300);
    await page.waitForFunction(() => window.calBoard?.items.length === 0); forget(tab); await tab.goto(at(PUBLIC)); await settled(tab, 'My projects'); await nothingOfAna(tab);
    await tab.evaluate(() => window.calBoard.add('om5-active', '', '')); await page.waitForFunction(() => window.calBoard?.items[0]?.id === 'om5-active');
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
    await page.waitForFunction(() => localStorage.getItem('cal-portal-for')); const field = page.locator('#spec-project input').first(); await field.fill('Orchid clinic'); await page.waitForTimeout(200); // the encrypted copy is written just after typing
    await context.clearCookies(); await page.reload(); await page.waitForFunction(() => !localStorage.getItem('cal-portal-for')); await page.waitForTimeout(500); assert.equal(await page.locator('#spec-project input').first().inputValue(), '');
    await login(page, ana); await page.goto(at('/spaces/spec.html?space=healthcare')); await page.waitForFunction(() => document.querySelector('#spec-project input').value === 'Orchid clinic');
  },
  async 'an unfinished spec sheet: locked at rest, covered while unconfirmed, given back exactly, and never drawn for a guest'() {
    const {context, page} = await openAndEdit(); await page.goto(at(SHEET)); await sheet(page).waitFor(); await sheet(page).pressSequentially('Orchid clinic'); await page.waitForTimeout(200);
    assert.ok(!(await readable(page)).includes(SECRET), 'typed work is not readable in storage');
    await asHidden(page, true); assert.equal(await sheet(page).isVisible(), false); await asHidden(page, false); await sheet(page).waitFor(); assert.equal(await sheet(page).inputValue(), 'Orchid clinic');
    await page.reload(); await page.waitForFunction(() => document.querySelector('#spec-project input')?.value === 'Orchid clinic');
    // network loss covers it, and nothing written meanwhile lands in a guest's storage
    await context.setOffline(true); await page.waitForSelector('.cal-curtain[open]'); assert.equal(await sheet(page).isVisible(), false);
    await page.evaluate(() => localStorage.setItem('cal-spec-healthcare', 'orchid stale write')); assert.ok(!(await readable(page)).includes(SECRET));
    await context.setOffline(false); await sheet(page).waitFor(); assert.equal(await sheet(page).inputValue(), 'Orchid clinic');
    // the session ends, the tab is looked at again: the page starts over with nothing of hers
    await context.clearCookies(); await asHidden(page, true); forget(page); await page.evaluate(() => { window.old = true; }); await asHidden(page, false); await page.waitForFunction(() => !window.old && document.querySelector('#spec-project input')); await settled(page, 'Sign in'); await nothingOfAna(page);
    await sheet(page).pressSequentially('Guest clinic'); await page.reload(); await sheet(page).waitFor(); assert.equal(await sheet(page).inputValue(), 'Guest clinic', 'guests keep their own');
    await login(page, ana); await page.goto(at(SHEET)); await page.waitForFunction(() => document.querySelector('#spec-project input')?.value === 'Orchid clinic');
  },
  async 'a product configuration and the catalogue: same protection, and an account change starts the page over'() {
    const {context, page} = await openAndEdit(); await page.goto(at('/products/om5-active/index.html#builder')); await page.waitForSelector('#bld-qty'); await page.selectOption('#bld-model', 'OM5-AS').catch(async () => { await page.click('.bld-change summary'); await page.selectOption('#bld-model', 'OM5-AS'); });
    await page.fill('#bld-qty', '37'); await page.keyboard.press('Tab'); await page.waitForTimeout(200); assert.ok(!/OM5-AS|cal-spec-om5/.test(await readable(page, true)));
    const tab = await context.newPage(); await tab.goto(at('/products/om5-active/index.html#builder')); await tab.waitForFunction(() => document.querySelector('#bld-qty')?.value === '37', null, {timeout: 8000}); await tab.close();
    const other = await context.newPage(); await page.evaluate(() => { window.old = true; }); await login(other, ben);
    await page.waitForFunction(() => !window.old && document.querySelector('#bld-qty')?.value === '1');
    await login(other, ana); await page.goto(at('/products/om5-active/index.html#builder')); await page.waitForFunction(() => document.querySelector('#bld-qty')?.value === '37' && document.querySelector('#bld-model').value === 'OM5-AS');
  },
  async 'work an earlier revision left readable is locked at once, hidden from guests, and returns to its owner'() {
    const {page} = await openAndEdit(); const owner = await page.evaluate(() => localStorage.getItem('cal-portal-for')); await page.context().clearCookies(); await page.goto(at('/portal/login'));
    await page.evaluate(() => localStorage.clear()); await page.reload(); await page.evaluate(o => { localStorage.setItem('cal-portal-who', o); localStorage.setItem('cal-spec-healthcare', JSON.stringify({_project: {project: 'Orchid legacy'}})); sessionStorage.setItem('cal-spec-tag', 'orchid tag'); }, owner);
    forget(page); await page.goto(at(SHEET)); await sheet(page).waitFor(); await settled(page, 'Sign in'); await page.waitForFunction(() => !localStorage.getItem('cal-portal-held')); await nothingOfAna(page); assert.equal(await sheet(page).inputValue(), '');
    await login(page, ana); await page.goto(at(SHEET)); await page.waitForFunction(() => document.querySelector('#spec-project input')?.value === 'Orchid legacy');
  },
  async 'a guest: unfinished work stays in this browser as before, nothing is held back, and it follows them into their account'() {
    const {page} = await profile(); await page.goto(at(SHEET)); await sheet(page).pressSequentially('Lobby'); assert.match(await page.evaluate(() => Storage.prototype.getItem.call(localStorage, 'cal-spec-healthcare')), /Lobby/); assert.equal(await page.locator('script[type="text/cal-held"]').count(), 0);
    await page.route(ME, r => r.abort()); await page.reload(); await sheet(page).waitFor(); assert.equal(await sheet(page).inputValue(), 'Lobby'); await page.unroute(ME);
    await login(page, ben); await page.waitForFunction(() => localStorage.getItem('cal-portal-for')); await page.goto(at(SHEET)); await page.waitForFunction(() => document.querySelector('#spec-project input')?.value === 'Lobby'); assert.ok(!(await readable(page)).includes('lobby'));
  },
  async 'private pages: emptied when hidden, offline or unanswered, and given back with half-typed answers'() {
    const {context, page} = await openAndEdit(); await page.goto(at(`/portal/c/${ana.company}/p/${saved.project_id}`)); await page.locator('textarea[name=message]').fill('orchid half typed'); await page.waitForFunction(() => localStorage.getItem('cal-portal-for'));
    const gone = async () => { assert.ok(!(await page.content()).toLowerCase().includes(SECRET)); assert.equal(await page.locator('form, textarea, details').count(), 0); assert.doesNotMatch(await page.title(), /orchid/i); };
    await asHidden(page, true); await gone(); await asHidden(page, false); await page.waitForSelector('textarea[name=message]'); assert.equal(await page.inputValue('textarea[name=message]'), 'orchid half typed');
    await context.setOffline(true); await page.waitForSelector('.away'); await gone(); await context.setOffline(false); await page.waitForSelector('textarea[name=message]'); assert.equal(await page.inputValue('textarea[name=message]'), 'orchid half typed');
    await page.route(ME, r => r.fulfill({status: 500, body: 'x'})); await asHidden(page, true); await asHidden(page, false); await page.waitForSelector('.away button'); await gone(); await page.unroute(ME); await page.click('.away button'); await page.waitForSelector('textarea[name=message]');
  },
  async 'private pages: sign-out and an account change in another tab clear them, and old forms are refused'() {
    const {context, page} = await openAndEdit(), here = `/portal/c/${ana.company}/people`; await page.goto(at(here)); await page.waitForFunction(() => localStorage.getItem('cal-portal-for'));
    const tab = await context.newPage(), stale = await page.evaluate(() => document.body.dataset.owner); await login(tab, ben); await page.waitForURL(u => u.pathname.includes(ben.company), {timeout: 8000}); assert.ok(!(await page.content()).includes('Ana Co'));
    const refused = await tab.evaluate(async ([o, c]) => { const r = await fetch(`/portal/c/${c}/people/invite`, {method: 'POST', body: new URLSearchParams({as: o, email: 'x@x.test'})}); return [r.status, await r.text()]; }, [stale, ben.company]); assert.equal(refused[0], 409); assert.match(refused[1], /different account/);
    await tab.click('.who summary'); await tab.click('[data-logout] button'); if (await tab.locator('[data-logout] .error').count()) await tab.click('[data-logout] button'); await tab.waitForURL('**/signed-out'); await page.waitForURL('**/portal/login*');
    await page.goBack().catch(() => {}); await page.waitForTimeout(400); assert.ok(!/Ana Co|Ben Co/.test(await page.content()));
  },
  async 'private pages: losing a membership clears that page, and only that page'() {
    const cat = await person('cat' + randomBytes(2).toString('hex'), 'Cat Co'); await sql(`insert into portal.memberships (company_id, user_id, role) values ('${ana.company}', '${cat.id}', 'member')`);
    const {context, page} = await profile(); await login(page, cat); await page.goto(at(`/portal/c/${ana.company}/p/${saved.project_id}`)); await page.waitForSelector('[data-open-project]'); await page.waitForFunction(() => localStorage.getItem('cal-portal-for'));
    const own = await context.newPage(); await own.goto(at(`/portal/c/${cat.company}`)); await own.waitForSelector('h1');
    await sql(`delete from portal.memberships where company_id = '${ana.company}' and user_id = '${cat.id}'`); forget(page);
    await page.evaluate(() => dispatchEvent(new Event('online'))); await page.waitForSelector('text=You no longer have access'); assert.ok(!(await page.content()).toLowerCase().includes(SECRET)); assert.equal(await page.locator('form').count(), 0);
    await own.evaluate(() => dispatchEvent(new Event('online'))); await own.waitForTimeout(400); assert.match(await own.innerText('h1'), /Cat Co/);
  },
  async 'private pages: losing a staff role clears an open team page'() {
    let rep = await person('rep' + randomBytes(2).toString('hex'), 'Orchid Rep Co'); rep = await enrolMfa(rep); await sql(`insert into portal.staff_roles (user_id, role) values ('${rep.id}', 'rep')`);
    const {page} = await profile(); await page.goto(at('/portal/login')); await page.fill('[name=email]', rep.email); await page.fill('[name=password]', rep.password); await page.click('main .btn'); await page.fill('[name=code]', totp(rep.secret)); await page.click('main .btn'); await page.waitForURL('**/portal/team'); await page.waitForFunction(() => localStorage.getItem('cal-portal-for'));
    await sql(`delete from portal.staff_roles where user_id = '${rep.id}'`); await asHidden(page, true); await asHidden(page, false); await page.waitForSelector('text=You no longer have access'); assert.equal(await page.locator('table, form, nav').count(), 0);
  },
  async 'held-back pages start like normal ones: home, 3D catalogue, library, product, chair study, spec sheet'() {
    const {context, page} = await profile(); await login(page, ben);
    const paths = ['/index.html', '/catalogue/index.html', '/products/index.html', '/products/truly/index.html', '/products/sections/index.html', '/manufacturers/index.html', SHEET, encodeURI('/catalogue/Truly Chair Study/Truly — Interactive study.html')];
    const visit = async (ctx, path) => { const p = await ctx.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); await p.goto(at(path)); await p.waitForFunction(() => document.readyState === 'complete' && !document.querySelector('script[type="text/cal-held"]')); await p.waitForTimeout(600); const r = {errors, scripts: await p.evaluate(() => [...document.scripts].filter(s => (!s.type || s.type === 'module') && !s.src.includes('/portal/')).length), height: await p.evaluate(() => Math.round(document.body.scrollHeight / 200))}; await p.close(); return r; };
    const plain = (await profile()).context;
    for (const path of paths) { const [mine, guest] = [await visit(context, path), await visit(plain, path)]; assert.deepEqual(mine, guest, path); }
  },
  async 'a chair in the 3D catalogue: its configuration is locked too, and comes back'() {
    const {context, page} = await profile(); await login(page, ben); await page.goto(at('/catalogue/index.html')); await page.waitForFunction(() => !document.querySelector('script[type="text/cal-held"]'));
    await page.mouse.click(3, 3); await page.evaluate(() => sessionStorage.setItem('cal-chair-v1-truly', '{"codes":[],"quantity":44}')); await page.waitForTimeout(200); assert.ok(!(await readable(page)).includes('cal-chair-v1-truly'));
    await page.reload(); await page.waitForFunction(() => !document.querySelector('script[type="text/cal-held"]')); assert.match(await page.evaluate(() => sessionStorage.getItem('cal-chair-v1-truly')), /44/);
    await context.clearCookies(); await page.reload(); await settled(page, 'Sign in'); assert.equal(await page.evaluate(() => sessionStorage.getItem('cal-chair-v1-truly')), null);
  },
  // Nothing here tells the page: no event, no other tab, no reload. Access just ends on the server while the page is open.
  async 'access ended only on the server: open trade pages, proposals and team pages clear within seconds'() {
    const people = await Promise.all(['dot', 'des', 'rob'].map(n => person(n, n + ' Orchid Co'))), [dot, des] = people, rob = await enrolMfa(people[2]);
    sql(`update portal.companies set kind = 'dealer' where id = '${dot.company}'; update portal.companies set kind = 'design' where id = '${des.company}'; insert into portal.staff_roles (user_id, role) values ('${rob.id}', 'rep'); insert into portal.dealer_accounts values ('${dot.company}', '${rob.id}')`);
    const line = {id: 'truly', qty: 2, room: 'Orchid room', sell: 5, cfg: {spec: SPEC, title: 'Truly orchid', opts: []}}, doc = {name: 'Orchid quote', customer: 'Orchid customer', lines: [line]};
    const [q] = await must(rpc(dot.token, 'save_dealer_quote', {p_company: dot.company, p_quote: null, p_project: null, p_doc: doc, p_expected_version: null, p_key: randomUUID()}));
    const [b] = await must(rpc(des.token, 'save_spec_board', {p_company: des.company, p_board: null, p_project: null, p_doc: {name: 'Orchid board', client: 'Orchid client', intro: '', rooms: [{name: 'Orchid room', lines: [{...line, ref: '', memo: '', choice: 'selected'}]}]}, p_expected_version: null, p_key: randomUUID()}));
    const D = `/portal/c/${dot.company}`, S = `/portal/c/${des.company}`;
    const enter = async (p, path) => { const {page} = await profile(); await page.goto(at('/portal/login')); await page.fill('[name=email]', p.email); await page.fill('[name=password]', p.password); await page.click('main .btn'); if (p.secret) { await page.waitForURL('**/portal/mfa*'); await page.fill('[name=code]', totp(p.secret)); await page.click('main .btn'); } await page.waitForURL(u => !/\/(login|mfa)/.test(u.pathname));
      const calls = {full: 0, light: 0, cookies: 0}; page.on('response', async r => { const u = r.url(); if (u.includes('/portal/api/me')) calls.full++; if (u.includes('/portal/api/mark')) { calls.light++; if ((await r.allHeaders())['set-cookie']) calls.cookies++; } }); await page.addInitScript(() => { window.print = () => { window.printed = (window.printed || 0) + 1; }; });
      await page.goto(at(path)); await page.waitForFunction(() => localStorage.getItem('cal-portal-for')); assert.match((await page.locator('main').innerHTML()).toLowerCase(), /orchid/, path); return {page, calls, path}; };
    const gone = async ({page, path}, from, text = 'You no longer have access') => { await page.waitForSelector('text=' + text, {timeout: 9000}).catch(() => assert.fail(path + ' stayed open')); const ms = Date.now() - from; assert.ok(!/orchid/i.test(await page.locator('body').innerHTML()), path); return ms; };
    const [quote, copy, copy2, present, team, own] = await Promise.all([[dot, `${D}/quotes/${q.quote_id}`], [dot, `${D}/quotes/${q.quote_id}/r/1`], [dot, `${D}/quotes/${q.quote_id}/r/1`], [des, `${S}/boards/${b.board_id}/present`], [rob, `/portal/team/dealers/${dot.company}`], [dot, D + '/quotes']].map(a => enter(...a)));
    await copy.page.click('[data-print]'); await copy.page.waitForFunction(() => window.printed === 1); // allowed while access lasts
    const before = quote.calls.full; await quote.page.waitForTimeout(11000); assert.ok(quote.calls.light >= 2); assert.equal(quote.calls.full, before, 'the page is not built again to check'); assert.equal(quote.calls.cookies, 0, 'the check never renews the session');
    let from = Date.now(); sql(`update portal.dealer_accounts set rep_id = null where company_id = '${dot.company}'`); const times = [await gone(team, from)];
    from = Date.now(); sql(`update portal.companies set kind = 'client' where id in ('${dot.company}', '${des.company}')`);
    await copy2.page.click('[data-print]').catch(() => {}); await gone(copy2, from); assert.equal(await copy2.page.evaluate(() => window.printed || 0), 0, 'nothing is printed after access ended');
    times.push(...await Promise.all([quote, copy, present, own].map(p => gone(p, from)))); assert.equal((await quote.page.request.get(at(copy.path)).catch(() => null))?.status() ?? 404, 404);
    sql(`update portal.companies set kind = 'dealer' where id = '${dot.company}'`); const last = await enter(dot, copy.path); from = Date.now(); endSessions(dot); await last.page.waitForURL('**/portal/login*', {timeout: 9000}); times.push(Date.now() - from); assert.ok(!/orchid/i.test(await last.page.locator('main').innerHTML()));
    console.log(`  cleared after ${times.map(t => (t / 1000).toFixed(1) + ' s').join(', ')}`);
  },
  async 'timing: an unattended page hides after five minutes and a used one is checked every minute'() {
    const {context, page} = await openAndEdit(); const tab = await context.newPage(); await tab.clock.install(); await tab.goto(at(`/portal/c/${ana.company}/p/${saved.project_id}`)); await tab.waitForSelector('[data-open-project]'); await tab.waitForFunction(() => localStorage.getItem('cal-portal-for'));
    let checks = 0; tab.on('request', r => { if (/\/portal\/api\/(me|mark)/.test(r.url())) checks++; }); await tab.clock.runFor(61000); assert.ok(checks >= 1, 'checked within a minute');
    await tab.clock.runFor(300000); await tab.waitForSelector('.away'); assert.ok(!(await tab.content()).toLowerCase().includes(SECRET)); const quiet = checks; await tab.clock.runFor(300000); assert.equal(checks, quiet, 'an unattended page stops asking');
    await tab.mouse.click(5, 5); await tab.waitForSelector('[data-open-project]'); await page.close();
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
