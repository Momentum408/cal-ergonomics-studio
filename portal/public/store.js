// Whose project board is this browser showing?
//
// The public pages keep one board in localStorage under two well-known keys. Those keys now only ever hold a
// GUEST board. A signed-in person's board lives in a separate entry, encrypted with a key that the server gives
// only to that person's live session. So before identity is confirmed, or when it can't be, there is nothing of
// theirs to show: the pages see the guest board, and unsaved edits wait, unreadable, for the same person.
//
// The public scripts are not changed. While an account is confirmed on this page, reads and writes of the two
// board keys are redirected to that account's board, in memory, and every change is encrypted straight away.
const BOARD = 'cal-project-board-v1', NAME = BOARD + '-name', PRIVATE = 'cal-portal-private:', WHO = 'cal-portal-who', HELD = 'cal-portal-held';
const raw = {get: Storage.prototype.getItem, set: Storage.prototype.setItem, remove: Storage.prototype.removeItem};
const get = k => raw.get.call(localStorage, k), set = (k, v) => raw.set.call(localStorage, k, v), remove = k => raw.remove.call(localStorage, k);
const onPublicPage = !location.pathname.startsWith('/portal/');

let account = null;      // {owner, key, data: {board, name, link, saveKey}, dead} while confirmed on this page
let turn = 0;            // the newest identity check wins; older answers are ignored
let writing = Promise.resolve();
const listeners = new Set();
export const onIdentity = fn => listeners.add(fn);
export const state = {status: 'checking', name: ''}; // checking | guest | account | unknown (could not check) | hidden

// ---------- the redirect ----------
const field = (store, k) => account && store === localStorage ? (k === BOARD ? 'board' : k === NAME ? 'name' : null) : null;
Storage.prototype.getItem = function (k) { const f = field(this, k); return f ? account.data[f] ?? null : raw.get.call(this, k); };
Storage.prototype.setItem = function (k, v) { const f = field(this, k); if (!f) return raw.set.call(this, k, v); account.data[f] = String(v); persist(); };
Storage.prototype.removeItem = function (k) { const f = field(this, k); if (!f) return raw.remove.call(this, k); account.data[f] = null; persist(); };

// ---------- encryption at rest ----------
const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const importKey = k => crypto.subtle.importKey('raw', bytes(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
function persist() {
  const a = account, text = JSON.stringify(a.data);
  return writing = writing.then(async () => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(a.owner)}, a.key, new TextEncoder().encode(text)));
    if (!a.dead) set(PRIVATE + a.owner, b64(iv) + '.' + b64(sealed)); // dead: signed out while this was being written
  }).catch(() => {});
}
async function unseal(owner, key) {
  const text = get(PRIVATE + owner);
  if (!text) return null;
  try {
    const [iv, sealed] = text.split('.').map(bytes);
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(owner)}, key, sealed)));
  } catch { return null; }
}
export const flush = () => writing;

// ---------- reading and changing the current board ----------
const parse = text => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : []; } catch { return []; } };
export const read = () => ({items: parse(localStorage.getItem(BOARD)), name: (localStorage.getItem(NAME) || '').trim()});
const mark = ({items, name}) => JSON.stringify([name, items]);
export const link = () => account?.data.link || null;
export const changed = () => { const l = link(), b = read(); return l ? l.mark !== mark(b) : b.items.length > 0; };
export function setLink(saved) { account.data.link = {company: saved.company, project: saved.project, version: saved.version, mark: mark(read())}; account.data.saveKey = null; return persist(); }
// one key per unsaved board, so a repeated first save can never create a second project
export const saveKey = () => { account.data.saveKey ||= crypto.randomUUID(); persist(); return account.data.saveKey; };
export function put(project) {
  Object.assign(account.data, {name: project.name, board: JSON.stringify(project.items)});
  return setLink(project);
}
// A guest board made before signing in, when the account already has a board open: never mixed in without asking.
export const waiting = () => account ? parse(get(BOARD)) : [];
export function addWaiting() {
  const keyOf = i => [i.id, i.space || '', i.cfg?.spec || ''].join('|'), items = read().items;
  for (const w of waiting()) { const same = items.find(i => keyOf(i) === keyOf(w)); if (same) same.qty += w.qty; else items.push(w); }
  account.data.board = JSON.stringify(items); dropWaiting(); persist(); redraw();
}
export function dropWaiting() { remove(BOARD); remove(NAME); }

// The board already on the page re-reads its storage, and nothing of the previous view stays in the document.
function redraw() {
  dispatchEvent(new StorageEvent('storage', {key: BOARD}));
  for (const input of document.querySelectorAll('.board-project input, input#spec-project')) input.value = localStorage.getItem(NAME) || '';
}
function clearLeftovers() {
  const dialog = document.querySelector('dialog.board');
  if (dialog?.open) dialog.close();
  for (const el of document.querySelectorAll('[data-review-subject],[data-review-sum],[data-review-list],[data-review-long],.board-toast')) el.replaceChildren();
  const text = document.getElementById('board-review-text'); if (text) text.value = '';
}

// ---------- half-finished configurations and spec sheets, which the public pages also keep here ----------
const isWork = k => k.startsWith('cal-') && k !== 'cal-units' && !k.startsWith('cal-portal-') && k !== BOARD && k !== NAME;
const work = () => [['local', localStorage], ['session', sessionStorage]].flatMap(([where, s]) => Object.keys(s).filter(isWork).map(k => [where, k, s]));
function holdWork(owner) {
  const kept = work().map(([where, k, s]) => [where, k, raw.get.call(s, k)]);
  if (kept.length) set(HELD, JSON.stringify({owner, kept}));
  work().forEach(([, k, s]) => raw.remove.call(s, k));
  remove(WHO);
  return kept.length > 0;
}
function takeWork(owner) {
  let stale = false; // the page has already drawn itself without what changes here, so it must load again
  const who = get(WHO);
  if (who && who !== owner) { stale = work().length > 0; work().forEach(([, k, s]) => raw.remove.call(s, k)); }
  let held = null; try { held = JSON.parse(get(HELD)); } catch {}
  if (held?.owner === owner) for (const [where, k, v] of held.kept) { const s = where === 'local' ? localStorage : sessionStorage; if (raw.get.call(s, k) == null) { raw.set.call(s, k, v); stale = true; } }
  if (held) remove(HELD);
  if (who !== owner) set(WHO, owner);
  return stale;
}

// Revision 2 kept account boards in the guest keys. One left behind by it must not be shown to a guest.
if (get('cal-portal-link')) { for (const k of ['cal-portal-link', 'cal-portal-save-key', BOARD, NAME]) remove(k); redraw(); }

// ---------- identity ----------
let reopen = false;
function become(next, status, name = '') {
  const before = account;
  account = next; state.status = status; state.name = name;
  if (before && !next) { reopen = !!document.querySelector('dialog.board[open]'); redraw(); clearLeftovers(); }
  else if (next) { redraw(); if (reopen) { reopen = false; window.calBoard?.open(); } }
  listeners.forEach(fn => fn());
}
// Take the account's board off this page now. It stays encrypted in storage for its owner.
export function conceal(status = 'hidden') {
  turn++;
  if (!account) return;
  if (document.activeElement?.matches?.('input, textarea')) document.activeElement.blur(); // commits a half-typed note first
  become(null, status);
}
export async function identify() {
  const mine = ++turn;
  let me;
  try { me = await call('/portal/api/me'); } catch { me = null; }
  if (mine !== turn) return;
  if (!me?.signedIn) {
    const who = get(WHO);
    become(null, me ? 'guest' : 'unknown');
    // this person's half-finished sheets were already drawn by the page itself, so draw it again without them
    if (who && holdWork(who) && me && onPublicPage) location.reload();
    return;
  }
  await writing;
  if (account?.owner === me.owner) return; // still the same person
  const key = await importKey(me.key), saved = await unseal(me.owner, key);
  if (mine !== turn) return;
  const stale = takeWork(me.owner), data = saved || {board: null, name: null, link: null, saveKey: null};
  const guest = parse(get(BOARD)), adopt = guest.length > 0 && !data.link && !parse(data.board).length;
  if (adopt) Object.assign(data, {board: get(BOARD), name: get(NAME)}); // the board this person made just before signing in is theirs now
  become({owner: me.owner, key, data, dead: false}, 'account', me.name);
  if (adopt) { await persist(); if (get(PRIVATE + me.owner)) dropWaiting(); }
  if (stale && onPublicPage) { await writing; location.reload(); }
}
// Signing out removes this person's board and work from the browser. Other people's locked boards are left alone.
export function wipe(owner) {
  turn++;
  if (account) { owner ||= account.owner; account.dead = true; }
  if (owner) remove(PRIVATE + owner);
  for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (k.startsWith('cal-') && k !== 'cal-units' && !k.startsWith(PRIVATE)) raw.remove.call(s, k);
  become(null, 'guest');
}

// ---------- tabs, sleep and the back button ----------
let active = Date.now(), checked = Date.now();
const recheck = () => { checked = active = Date.now(); return identify(); };
addEventListener('storage', e => {
  if (e.key === WHO || e.key === null) { if (account && get(WHO) !== account.owner) { conceal(); recheck(); } else if (!account && e.newValue) recheck(); }
  else if (account && e.key === PRIVATE + account.owner) {
    if (e.newValue === null) { account.dead = true; conceal(); recheck(); }
    else { const a = account; unseal(a.owner, a.key).then(data => { if (data && account === a) { a.data = data; redraw(); listeners.forEach(fn => fn()); } }); }
  }
});
document.addEventListener('visibilitychange', () => document.hidden ? conceal() : recheck());
addEventListener('pagehide', () => conceal()); // the back button must not bring back a drawn board
addEventListener('pageshow', e => { if (e.persisted) recheck(); });
addEventListener('online', recheck);
addEventListener('offline', () => conceal('unknown'));
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { const idle = Date.now() - active; active = Date.now(); if (idle > 5 * 60000 || !account && state.status === 'hidden') recheck(); }, true);
// in use: confirm every minute. Left alone for five minutes: hide, and stop asking so the session can end.
setInterval(() => {
  const idle = Date.now() - active > 5 * 60000;
  if (state.status === 'unknown' && !idle && !document.hidden) return void identify(); // try again until the server answers
  if (!account) return;
  if (idle) conceal(); else if (Date.now() - checked > 55000) { checked = Date.now(); identify(); }
}, 15000);

export async function call(path, body) {
  let res;
  try { res = await fetch(path, body ? {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)} : {cache: 'no-store', signal: AbortSignal.timeout(8000)}); }
  catch { throw new Error('No connection. Your board is still in this browser.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw Object.assign(new Error(data?.error || 'That did not work. Please try again.'), {status: res.status});
  return data;
}
