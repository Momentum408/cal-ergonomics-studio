// Whose work is this browser showing?
//
// gate.js answers the page's reads and writes. This module decides for whom: it asks the server who is signed in,
// unlocks that person's own copy with a key only their live session can fetch, and takes it away again the moment
// that can't be confirmed. Boards, unfinished specs, configurations, compare and recently viewed all live in one
// entry per person, encrypted at rest. What a guest does stays under the site's usual keys.
const gate = window[Symbol.for('cal-portal')], {raw, BOARD, NAME, HELD, isWork, isDraft, store} = gate;
const PRIVATE = 'cal-portal-private:', SEALED = 'cal-portal-sealed:', FOR = 'cal-portal-for';
const get = k => raw.get.call(localStorage, k), set = (k, v) => raw.set.call(localStorage, k, v), remove = k => raw.remove.call(localStorage, k);
const onPublicPage = !location.pathname.startsWith('/portal/'), pageKey = document.body?.dataset.page || '';

let turn = 0;            // the newest identity check wins; older answers are ignored
let writing = Promise.resolve();
const listeners = new Set();
export const onIdentity = fn => listeners.add(fn);
// checking | guest | account | unknown (could not check) | hidden. `page`: this portal page is still theirs to see.
export const state = {status: 'checking', name: '', owner: '', page: true};
const announce = () => listeners.forEach(fn => fn());
const blank = () => ({board: null, name: null, link: null, saveKey: null, work: {}, typed: {}});

// ---------- encryption at rest ----------
const b64 = bytes => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const bytes = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const importKey = k => crypto.subtle.importKey('raw', bytes(k), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function unseal(owner, key) {
  const text = get(PRIVATE + owner);
  if (!text) return null;
  try {
    const [iv, sealed] = text.split('.').map(bytes);
    return {...blank(), ...JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(owner)}, key, sealed)))};
  } catch { return null; }
}
// Only what changed here is written over the newest saved copy, one tab at a time, so two tabs never undo each other.
gate.changed = (field, id) => { gate.account.dirty.add(id ? field + ' ' + id : field); persist(); };
function persist() {
  const a = gate.account;
  let changes = [];
  return writing = writing.then(() => navigator.locks.request(PRIVATE + a.owner, async () => {
    if (!a.dirty.size) return;
    const latest = await unseal(a.owner, a.key) || blank(); changes = [...a.dirty]; a.dirty.clear();
    for (const c of changes) {
      const [field, ...rest] = c.split(' '), id = rest.join(' ');
      if (!id) latest[field] = a.data[field]; else if (a.data[field][id] == null) delete latest[field][id]; else latest[field][id] = a.data[field][id];
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(a.owner)}, a.key, new TextEncoder().encode(JSON.stringify(latest))));
    if (!a.dead) set(PRIVATE + a.owner, b64(iv) + '.' + b64(sealed)); // dead: signed out while this was being written
  })).catch(() => { for (const c of changes) a.dirty.add(c); }); // not stored (a full disk, say): still to do, and the guest's copy stays
}
export const flush = () => writing;

// ---------- reading and changing the current board ----------
const parse = text => { try { const v = JSON.parse(text); return Array.isArray(v) ? v : []; } catch { return []; } };
export const read = () => ({items: parse(localStorage.getItem(BOARD)), name: (localStorage.getItem(NAME) || '').trim()});
const mark = ({items, name}) => JSON.stringify([name, items]);
const change = values => { Object.assign(gate.account.data, values); for (const k of Object.keys(values)) gate.account.dirty.add(k); return persist(); };
export const link = () => gate.account?.data.link || null;
export const changed = () => { const l = link(), b = read(); return l ? l.mark !== mark(b) : b.items.length > 0; };
export const drafts = () => gate.account ? Object.keys(gate.account.data.typed).filter(id => gate.account.data.work[id] != null).length : 0;
// product configurations this person started and has not kept anywhere: [product id, {model, opts, qty}]
export const specDrafts = () => !gate.account ? [] : Object.keys(gate.account.data.typed).filter(id => id.startsWith('local:cal-spec-')).flatMap(id => { try { const v = JSON.parse(gate.account.data.work[id]); return v?.model ? [[id.slice('local:cal-spec-'.length), v]] : []; } catch { return []; } });
export const dropSpecDraft = id => localStorage.removeItem('cal-spec-' + id);
export const setLink = saved => change({link: {company: saved.company, project: saved.project, version: saved.version, mark: mark(read())}, saveKey: null});
// one key per unsaved board, so a repeated first save can never create a second project
export const saveKey = () => { if (!gate.account.data.saveKey) change({saveKey: crypto.randomUUID()}); return gate.account.data.saveKey; };
export function put(project) { change({name: project.name, board: JSON.stringify(project.items)}); return setLink(project); }
// A guest board made before signing in, when the account already has a board open: never mixed in without asking.
export const waiting = () => gate.account ? parse(get(BOARD)) : [];
export function addWaiting() {
  const keyOf = i => [i.id, i.space || '', i.cfg?.spec || ''].join('|'), items = read().items;
  for (const w of waiting()) { const same = items.find(i => keyOf(i) === keyOf(w)); if (same) same.qty += w.qty; else items.push(w); }
  change({board: JSON.stringify(items)}); dropWaiting(); redraw();
}
export function dropWaiting() { remove(BOARD); remove(NAME); }

// The board already on the page re-reads its storage, and nothing of the previous view stays in the document.
function redraw() {
  dispatchEvent(new StorageEvent('storage', {key: BOARD}));
  for (const input of document.querySelectorAll('.board-project input')) input.value = localStorage.getItem(NAME) || '';
}
function clearLeftovers() {
  const dialog = document.querySelector('dialog.board');
  if (dialog?.open) dialog.close();
  for (const el of document.querySelectorAll('[data-review-subject],[data-review-sum],[data-review-list],[data-review-long],.board-toast')) el.replaceChildren();
  const text = document.getElementById('board-review-text'); if (text) text.value = '';
}

// ---------- the curtain over a public page that shows someone's unfinished work ----------
// Nothing under it is visible, printable, focusable or reachable by assistive technology. The same person gets the page
// back exactly as it was; for anyone else the page is loaded again from nothing.
let curtain, scroll = 0;
if (onPublicPage) {
  const style = document.createElement('style');
  style.textContent = `html[data-cal-hidden] body,html[data-cal-hidden] body *{visibility:hidden!important}html[data-cal-hidden]{overflow:hidden}
html[data-cal-trail] :is([data-recent],[data-compare]){visibility:hidden!important}
.cal-curtain{border:0;padding:2rem;max-width:26rem;background:#fff;color:#12302f;font:400 1rem/1.5 Saira,system-ui,sans-serif;text-align:center;animation:cal-curtain 0s .5s both}
.cal-curtain::backdrop{background:#f5f3ec}.cal-curtain h2{font:inherit;font-size:1.35rem;margin:0 0 .5rem}.cal-curtain p{margin:0 0 1.2rem}
.cal-curtain button{font:inherit;min-height:44px;padding:.6rem 1.4rem;border:0;border-radius:2rem;background:#12302f;color:#fff;cursor:pointer}.cal-curtain button:focus-visible{outline:3px solid #c0532f;outline-offset:3px}
@keyframes cal-curtain{from{opacity:0}to{opacity:1}}@media print{.cal-curtain{display:none}}`;
  document.head.append(style);
}
const SAY = {
  hidden: ['Your work is hidden', 'You were away, so your unfinished work was put out of sight. It is kept for you.', 'Show it again'],
  unknown: ['We can’t reach your account', 'Your unfinished work stays hidden until we can confirm it’s you. It is kept for you.', 'Try again'],
};
function cover() {
  document.documentElement.toggleAttribute('data-cal-trail', gate.drew.trail);
  if (!gate.drew.drafts) return;
  if (!curtain) {
    curtain = document.createElement('dialog'); curtain.className = 'cal-curtain'; curtain.setAttribute('aria-labelledby', 'cal-curtain-title');
    curtain.innerHTML = '<h2 id="cal-curtain-title"></h2><p></p><button type="button"></button>';
    curtain.addEventListener('cancel', e => e.preventDefault());
    curtain.querySelector('button').addEventListener('click', () => recheck());
  }
  const [title, text, button] = SAY[state.status] || SAY.hidden;
  curtain.querySelector('h2').textContent = title; curtain.querySelector('p').textContent = text; curtain.querySelector('button').textContent = button;
  if (!curtain.isConnected) { scroll = scrollY; document.documentElement.setAttribute('data-cal-hidden', ''); document.documentElement.append(curtain); curtain.showModal(); }
}
function uncover() {
  document.documentElement.removeAttribute('data-cal-trail');
  if (!curtain?.isConnected) return;
  document.documentElement.removeAttribute('data-cal-hidden'); curtain.close(); curtain.remove(); scrollTo({top: scroll, behavior: 'instant'});
}

// ---------- unfinished work left readable by an earlier revision, or while its owner's session was already gone ----------
let sealing;
function lockHeld() {
  const text = get(HELD); if (!text || sealing) return sealing;
  let held; try { held = JSON.parse(text); } catch { return remove(HELD); }
  return sealing = call('/portal/api/seal', {owner: held.owner, text}).then(r => { if (get(HELD) === text) { set(SEALED + held.owner, r.sealed); remove(HELD); } }).catch(() => {}).finally(() => { sealing = null; });
}
async function heldWork(owner) {
  await lockHeld();
  const sealed = get(SEALED + owner); if (!sealed) return [];
  try { return JSON.parse((await call('/portal/api/unseal', {sealed})).text).kept || []; }
  catch (e) { if (e.status === 422) remove(SEALED + owner); return []; }
}

// ---------- identity ----------
let reopen = false;
function become(next, status, me) {
  const before = gate.account;
  gate.account = next; state.status = status; state.name = me?.name || ''; state.owner = me?.owner || '';
  if (next) gate.mode = 'account';
  if (before && !next) { reopen = !!document.querySelector('dialog.board[open]'); redraw(); clearLeftovers(); }
  else if (next) { uncover(); redraw(); if (reopen) { reopen = false; window.calBoard?.open(); } }
  announce();
}
// Take the account's work off this page now. It stays encrypted in storage for its owner.
export function conceal(status = 'hidden') {
  turn++;
  if (!gate.account) { if (state.status !== 'guest') { state.status = status; if (gate.mode === 'closed') cover(); announce(); } return; }
  if (onPublicPage && document.activeElement?.matches?.('input, textarea')) document.activeElement.blur(); // commits a half-typed note first
  gate.mode = 'closed'; become(null, status); cover();
}
const forget = () => { document.documentElement.setAttribute('data-cal-hidden', ''); location.reload(); return new Promise(() => {}); };
const drawn = () => onPublicPage && (gate.drew.drafts || gate.drew.trail);

export async function identify() {
  const mine = ++turn;
  let me;
  try { me = await call('/portal/api/me' + (pageKey ? '?page=' + encodeURIComponent(pageKey) : '')); } catch { me = null; }
  if (mine !== turn) return;
  if (!me) { // can't tell: nothing of anyone's is shown, and what this page writes waits in memory
    if (gate.account) conceal('unknown'); else { state.status = 'unknown'; if (gate.mode === 'closed') cover(); else if (get(FOR)) gate.mode = 'wait'; announce(); }
    return gate.release();
  }
  state.page = me.page !== false; state.mark = me.mark; state.at = Date.now();
  if (!me.signedIn) {
    remove(FOR);
    if (drawn()) { gate.mode = 'closed'; gate.account = null; return forget(); }
    gate.mode = 'open'; gate.drew = {drafts: false, trail: false};
    for (const [id, v] of gate.pending) { const [w, k] = split(id); if (v !== null && raw.get.call(store(w), k) === null) raw.set.call(store(w), k, v); }
    gate.pending.clear();
    become(null, 'guest'); lockHeld();
    return gate.release();
  }
  await writing;
  if (mine !== turn) return;
  if (gate.account?.owner === me.owner) return announce(); // still the same person
  if (gate.account || gate.mode === 'closed' && bound && bound !== me.owner) { // someone else now
    if (drawn()) { gate.mode = 'closed'; gate.account = null; return forget(); }
    gate.drew = {drafts: false, trail: false};
  }
  const key = await importKey(me.key), saved = await unseal(me.owner, key), kept = await heldWork(me.owner);
  if (mine !== turn) return;
  const data = saved || blank(), dirty = new Set(), again = bound === me.owner;
  // What this person did just before signing in is theirs now. Where the account already has its own, that one stays
  // and the guest's copy is left alone.
  for (const [w, k, v] of kept) take(data, dirty, w + ':' + k, v);
  // The guest's copy goes only once the account's locked copy is really stored. A page left in between loses nothing:
  // the next page finds the same value in both places and finishes the job.
  const moved = [];
  if (!again) {
    for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s).filter(isWork)) { const id = (s === localStorage ? 'local' : 'session') + ':' + k, v = raw.get.call(s, k); if (take(data, dirty, id, v) || data.work[id] === v) moved.push([s, k, v]); }
    for (const [id, v] of gate.pending) if (v !== null) take(data, dirty, id, v);
  }
  const settle = () => { if (a.dirty.size || a.dead || !get(PRIVATE + me.owner)) return false; for (const [s, k, v] of moved) if (raw.get.call(s, k) === v) raw.remove.call(s, k); if (adopt) dropWaiting(); if (kept.length) remove(SEALED + me.owner); return true; };
  const typed = [...gate.pending]; gate.pending.clear();
  const guest = parse(get(BOARD)), adopt = guest.length > 0 && !data.link && !parse(data.board).length;
  if (adopt) { Object.assign(data, {board: get(BOARD), name: get(NAME)}); dirty.add('board'); dirty.add('name'); }
  // the page's scripts already drew themselves without something that is this person's: load once more, with it
  const stale = onPublicPage && gate.released && !again && [...gate.known].some(([id, v]) => isDraft(split(id)[1]) && (data.work[id] ?? null) !== v);
  const a = {owner: me.owner, key, data, dirty, dead: false};
  if (get(FOR) !== me.owner) set(FOR, me.owner);
  bound = me.owner; gate.known.clear();
  if (stale) {
    gate.mode = 'closed'; gate.account = a; await persist();
    // not stored: what was typed on this page goes back to the guest's place before the page loads again
    if (!settle()) for (const [id, v] of typed) { const [w, k] = split(id); if (v !== null && raw.get.call(store(w), k) === null) try { raw.set.call(store(w), k, v); } catch {} }
    return forget();
  }
  become(a, 'account', me);
  if (dirty.size) await persist();
  settle();
  return gate.release();
}
let bound = ''; // the person this page was last drawn for
const split = id => { const i = id.indexOf(':'); return [id.slice(0, i), id.slice(i + 1)]; };
function take(data, dirty, id, v) {
  if (v === null || data.work[id] != null) return false;
  data.work[id] = v; dirty.add('work ' + id);
  if (isDraft(split(id)[1])) { data.typed[id] = 1; dirty.add('typed ' + id); }
  return true;
}
// Signing out removes this person's board and work from the browser. Other people's locked work is left alone.
export function wipe(owner) {
  turn++;
  if (gate.account) { owner ||= gate.account.owner; gate.account.dead = true; }
  if (owner) { remove(PRIVATE + owner); remove(SEALED + owner); }
  for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (k.startsWith('cal-') && k !== 'cal-units' && !k.startsWith(PRIVATE) && !k.startsWith(SEALED)) raw.remove.call(s, k);
  become(null, 'guest');
}

// ---------- tabs, sleep and the back button ----------
const IDLE = 5 * 60000;
let active = Date.now(), checked = Date.now();
export const recheck = () => { checked = active = Date.now(); return identify(); };
addEventListener('storage', e => {
  const a = gate.account;
  if (e.key === FOR || e.key === null) { if (a && get(FOR) !== a.owner) { conceal(); recheck(); } else if (!a && e.newValue !== null) recheck(); else if (!a && gate.mode === 'closed') recheck(); }
  else if (a && e.key === PRIVATE + a.owner) {
    if (e.newValue === null) { a.dead = true; conceal(); recheck(); }
    else unseal(a.owner, a.key).then(data => { if (data && gate.account === a) { for (const f of ['board', 'name', 'link', 'saveKey']) if (a.dirty.has(f)) data[f] = a.data[f]; for (const c of a.dirty) { const [f, ...r] = c.split(' '); if (r.length) data[f][r.join(' ')] = a.data[f][r.join(' ')]; } a.data = data; redraw(); announce(); } });
  }
});
document.addEventListener('visibilitychange', () => document.hidden ? conceal() : recheck());
addEventListener('pagehide', () => conceal()); // the back button must not bring back a drawn page
addEventListener('pageshow', e => { if (e.persisted) recheck(); });
addEventListener('online', recheck);
addEventListener('offline', () => conceal('unknown'));
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { const idle = Date.now() - active; active = Date.now(); if (idle > IDLE || !gate.account && state.status === 'hidden') recheck(); }, true);
for (const type of ['pointermove', 'scroll', 'input']) addEventListener(type, () => { if (gate.account) active = Date.now(); }, {capture: true, passive: true});
// in use: confirm every minute. Left alone for five minutes: hide, and stop asking so the session can end.
setInterval(() => {
  const idle = Date.now() - active > IDLE;
  if (state.status === 'unknown' && !idle && !document.hidden) return void identify(); // try again until the server answers
  if (!gate.account) return;
  if (idle) conceal(); else if (Date.now() - checked > 45000) { checked = Date.now(); identify(); }
}, 10000);

// A private page also asks a small question every few seconds: has this person's access changed? The answer renews nothing
// and doesn't count as use. Anything but the same mark, no answer included, asks the full question above at once.
let asking = false;
const watching = () => gate.account && !document.hidden && Date.now() - active <= IDLE;
if (pageKey) setInterval(async () => {
  if (asking || !watching()) return;
  asking = true; const a = gate.account, mark = await call('/portal/api/mark?page=' + encodeURIComponent(pageKey), null, 4000).then(r => r.mark, () => null); asking = false;
  if (watching() && gate.account === a && (mark === null || mark !== state.mark)) { checked = Date.now(); identify(); }
}, 5000);

export async function call(path, body, wait = 8000) {
  let res;
  try { res = await fetch(path, body ? {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)} : {cache: 'no-store', signal: AbortSignal.timeout(wait)}); }
  catch { throw new Error('No connection. Your board is still in this browser.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw Object.assign(new Error(data?.error || 'That did not work. Please try again.'), {status: res.status});
  return data;
}
