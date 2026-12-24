// Added to the public pages by the local portal server only, after gate.js. Connects the existing project board to an account.
import {addWaiting, call, changed, conceal, dropWaiting, identify, link, onIdentity, read, setLink, state, waiting} from './store.js';

// the published menu may already have a sign-in link; use that one, so there are never two
const nav = document.querySelector('header nav'), ready = document.querySelector('header a[data-portal-link]'), door = ready || document.createElement('a');
if (nav && !ready) { door.dataset.portalLink = ''; const start = nav.querySelector('.sh-start'); if (start) start.before(door); else nav.append(door); }
const also = [...document.querySelectorAll('a[href$="/portal/login"]')].filter(a => a !== door); // the homepage's phone list has its own
let paint = () => {};
const paintAll = () => {
  const signedIn = state.status === 'account';
  // from a product or the 3D Studio, signing in comes back to the same configuration
  const work = /^\/(products\/(?!sections\/)[\w-]+|catalogue)\/|^\/spaces\/spec\.html/.test(location.pathname) && !new URLSearchParams(location.search).has('board');
  door.href = signedIn ? '/portal/' : '/portal/login' + (work ? '?next=' + encodeURIComponent(location.pathname + location.search + location.hash) : ''); door.textContent = signedIn ? 'Dashboard' : 'Sign in';
  for (const a of also) { a.href = door.href; a.textContent = signedIn ? 'Open your dashboard' : 'Sign in to your dashboard'; }
  paint();
};

function connect(dialog) {
  const make = (tag, text) => { const el = document.createElement(tag); if (text) el.textContent = text; if (tag === 'button') { el.type = 'button'; el.className = 'board-close'; } return el; };
  const box = make('div'), text = make('p'), save = make('button'), open = make('a', 'Open project page'), add = make('button', 'Add them'), drop = make('button', 'Discard them'), enter = make('a', 'I have an account');
  box.className = 'board-mail-note'; box.dataset.portalBox = ''; // hidden together with the rest while a request is being reviewed
  box.style.cssText = 'display:flex;flex-wrap:wrap;gap:.6rem 1rem;align-items:center;padding:.8rem clamp(1rem,2vw,1.4rem)';
  text.style.cssText = 'margin:0;flex:1 1 14rem'; text.setAttribute('role', 'status');
  save.dataset.portalSave = ''; enter.href = '/portal/login?next=/portal/save'; add.dataset.portalAdd = '';
  box.append(text, open, add, drop, save, enter);
  dialog.querySelector('.board-actions').before(box);
  const label = dialog.querySelector('.board-head p'), original = label.textContent;
  let error = '', sent = null; // the request that a save just updated
  paint = () => {
    const mine = state.status === 'account', l = link(), dirty = changed(), extra = waiting().length;
    box.style.display = read().items.length || l || extra || state.status === 'unknown' ? 'flex' : 'none';
    label.textContent = l ? (dirty ? 'Changes not saved to your dashboard' : 'Saved to your dashboard') : read().items.length ? 'Not saved yet' : original;
    text.textContent = error || (extra ? `${extra} more product line${extra === 1 ? '' : 's'} from before you signed in, or from a shared link.`
      : l ? (dirty ? 'You have changes that are only in this browser.' : `Version ${l.version} is in your dashboard.${sent?.project === l.project && sent.version === l.version ? ` Request ${sent.number} is updated for your rep.` : ''}`)
      : mine ? 'This board is only in this browser. Save it to your dashboard.'
      : state.status === 'unknown' ? 'We can’t reach your account right now. Work from an account stays hidden until we can, and an unfinished spec started now is not kept.'
      : 'Not saved yet. Create a free account to save this board to your dashboard and open it on any device.');
    enter.hidden = mine || state.status === 'unknown' || !read().items.length || !!extra;
    add.hidden = drop.hidden = !extra;
    save.textContent = l ? 'Save changes' : mine || state.status === 'unknown' ? 'Save to my dashboard' : 'Create an account to save'; save.hidden = !!extra || !read().items.length || !!l && !dirty;
    open.hidden = !l; if (l) open.href = `/portal/c/${l.company}/p/${l.project}`; else open.removeAttribute('href');
  };
  add.addEventListener('click', () => { addWaiting(); paint(); });
  drop.addEventListener('click', () => { dropWaiting(); paint(); });
  save.addEventListener('click', async () => {
    const l = link();
    if (!l) { location.href = state.status === 'account' || state.status === 'unknown' ? '/portal/save' : '/portal/signup?next=/portal/save'; return; }
    save.disabled = true; error = '';
    try {
      const b = read(), r = await call('/portal/api/save', {company: l.company, project: l.project, version: l.version, name: b.name, items: b.items, as: state.owner});
      if (r.request) sent = {project: r.project_id, version: r.version, number: r.request};
      if (state.status === 'account' && link()?.project === r.project_id) await setLink({company: r.company, project: r.project_id, version: r.version});
    } catch (e) { if (e.status === 401) { conceal(); location.href = '/portal/login'; return; } error = e.message; }
    save.disabled = false; paint();
  });
  window.calBoard?.onChange(() => { error = ''; paint(); });
  dialog.querySelector('.board-project input').addEventListener('input', () => paint());
  paint();
}
// the site's own scripts build the board; when they are held back until identity is settled, wait for them
const dialog = document.querySelector('dialog.board');
if (dialog) connect(dialog); else new MutationObserver((_, o) => { const d = document.querySelector('dialog.board'); if (d) { o.disconnect(); connect(d); } }).observe(document.body, {childList: true});
onIdentity(paintAll);
door.addEventListener('pointerdown', paintAll); door.addEventListener('focus', paintAll); // the address may have changed since
paintAll();
identify();
