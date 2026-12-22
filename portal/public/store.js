// The public site keeps its project board in this browser. These helpers read it, tie it to the account
// project it came from, and remove everything when the person signs out or someone else signs in.
const BOARD = 'cal-project-board-v1', NAME = BOARD + '-name', LINK = 'cal-portal-link', KEY = 'cal-portal-save-key';

export const read = () => {
  let items = []; try { items = JSON.parse(localStorage.getItem(BOARD)) || []; } catch {}
  return {items: Array.isArray(items) ? items : [], name: (localStorage.getItem(NAME) || '').trim()};
};
const mark = ({items, name}) => JSON.stringify([name, items]);
export const link = () => { try { return JSON.parse(localStorage.getItem(LINK)); } catch { return null; } };
export const setLink = saved => localStorage.setItem(LINK, JSON.stringify({user: saved.user, company: saved.company, project: saved.project, version: saved.version, mark: mark(read())}));
export const changed = () => { const l = link(), b = read(); return l ? l.mark !== mark(b) : b.items.length > 0; };
// one key per unsaved board, so a repeated first save can never create a second project
export const saveKey = () => { let k = localStorage.getItem(KEY); if (!k) { k = crypto.randomUUID(); localStorage.setItem(KEY, k); } return k; };
export const dropSaveKey = () => localStorage.removeItem(KEY);

const refresh = () => dispatchEvent(new StorageEvent('storage', {key: BOARD})); // the board on this page re-reads its storage
export function put(project) {
  localStorage.setItem(NAME, project.name);
  localStorage.setItem(BOARD, JSON.stringify(project.items));
  dropSaveKey();
  setLink(project);
  refresh();
}
// Removing keys one by one also tells every other open tab to forget the board.
export function wipe() {
  for (const store of [localStorage, sessionStorage]) for (const k of Object.keys(store)) if (k.startsWith('cal-') && k !== 'cal-units') store.removeItem(k);
  const input = document.querySelector('.board-project input'); if (input) input.value = '';
  refresh();
}
export async function call(path, body) {
  let res;
  try { res = await fetch(path, body ? {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)} : {}); }
  catch { throw new Error('No connection. Your board is still in this browser.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'That did not work. Please try again.'), {status: res.status});
  return data;
}
// Someone else's saved board must never appear under this account.
export function claimFor(user) { const l = link(); if (l && l.user !== user) { wipe(); return true; } return false; }
