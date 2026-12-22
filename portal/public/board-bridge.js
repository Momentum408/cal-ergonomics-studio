// Added to the public pages by the local portal server only. Connects the existing project board to an account.
import {addWaiting, call, changed, conceal, dropWaiting, identify, link, onIdentity, read, setLink, state, waiting} from './store.js';

const nav = document.querySelector('header nav'), door = document.createElement('a');
if (nav) {
  door.dataset.portalLink = '';
  if (nav.hasAttribute('data-navfx') && nav.querySelector('.wide')) door.className = 'wide';
  nav.append(door);
}
let paint = () => {};
const paintAll = () => {
  const signedIn = state.status === 'account';
  door.href = signedIn ? '/portal/' : '/portal/login'; door.textContent = signedIn ? 'My projects' : 'Sign in';
  paint();
};

const dialog = document.querySelector('dialog.board');
if (dialog) {
  const make = (tag, text) => { const el = document.createElement(tag); if (text) el.textContent = text; if (tag === 'button') { el.type = 'button'; el.className = 'board-close'; } return el; };
  const box = make('div'), text = make('p'), save = make('button'), open = make('a', 'Open project page'), add = make('button', 'Add them'), drop = make('button', 'Discard them');
  box.className = 'board-mail-note'; box.dataset.portalBox = ''; // hidden together with the rest while a request is being reviewed
  box.style.cssText = 'display:flex;flex-wrap:wrap;gap:.6rem 1rem;align-items:center;padding:.8rem clamp(1rem,2vw,1.4rem)';
  text.style.cssText = 'margin:0;flex:1 1 14rem'; text.setAttribute('role', 'status');
  save.dataset.portalSave = ''; add.dataset.portalAdd = '';
  box.append(text, open, add, drop, save);
  dialog.querySelector('.board-actions').before(box);
  const label = dialog.querySelector('.board-head p'), original = label.textContent;
  let error = '';
  paint = () => {
    const mine = state.status === 'account', l = link(), dirty = changed(), extra = waiting().length;
    box.style.display = read().items.length || l || extra || state.status === 'unknown' ? 'flex' : 'none';
    label.textContent = l ? (dirty ? 'Changes not saved to your account' : 'Saved to your account') : original;
    text.textContent = error || (extra ? `${extra} more product line${extra === 1 ? '' : 's'} from before you signed in, or from a shared link.`
      : l ? (dirty ? 'You have changes that are only in this browser.' : `Version ${l.version} is in your account.`)
      : mine ? 'This board is only in this browser.'
      : state.status === 'unknown' ? 'We can’t reach your account right now. Boards from an account stay hidden until we can.'
      : 'Sign in to keep this board and open it on other devices.');
    add.hidden = drop.hidden = !extra;
    save.textContent = l ? 'Save changes' : 'Save to my account'; save.hidden = !!extra || !read().items.length || !!l && !dirty;
    open.hidden = !l; if (l) open.href = `/portal/c/${l.company}/p/${l.project}`; else open.removeAttribute('href');
  };
  add.addEventListener('click', () => { addWaiting(); paint(); });
  drop.addEventListener('click', () => { dropWaiting(); paint(); });
  save.addEventListener('click', async () => {
    const l = link();
    if (!l) { location.href = '/portal/save'; return; }
    save.disabled = true; error = '';
    try {
      const b = read(), r = await call('/portal/api/save', {company: l.company, project: l.project, version: l.version, name: b.name, items: b.items});
      if (state.status === 'account' && link()?.project === r.project_id) await setLink({company: r.company, project: r.project_id, version: r.version});
    } catch (e) { if (e.status === 401) { conceal(); location.href = '/portal/login'; return; } error = e.message; }
    save.disabled = false; paint();
  });
  window.calBoard?.onChange(() => { error = ''; paint(); });
  dialog.querySelector('.board-project input').addEventListener('input', () => paint());
}
onIdentity(paintAll);
paintAll();
identify();
