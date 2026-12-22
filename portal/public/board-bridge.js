// Added to the public pages by the local portal server only. Connects the existing project board to an account.
import {call, changed, claimFor, link, read, setLink, wipe} from './store.js';

let me = {signedIn: false};
try {
  me = await call('/portal/api/me');
  if (me.signedIn) claimFor(me.user);
  else if (link() && !changed()) wipe(); // the session ended: a saved board does not stay behind
} catch {}

const nav = document.querySelector('header nav');
if (nav) {
  const a = document.createElement('a');
  a.href = me.signedIn ? '/portal/' : '/portal/login'; a.textContent = me.signedIn ? 'My projects' : 'Sign in'; a.dataset.portalLink = '';
  if (nav.hasAttribute('data-navfx') && nav.querySelector('.wide')) a.className = 'wide';
  nav.append(a);
}

const dialog = document.querySelector('dialog.board');
if (dialog) {
  const box = document.createElement('div'), text = document.createElement('p'), save = document.createElement('button'), open = document.createElement('a');
  box.className = 'board-mail-note'; // hidden together with the rest while a request is being reviewed
  box.style.cssText = 'display:flex;flex-wrap:wrap;gap:.6rem 1rem;align-items:center;padding:.8rem clamp(1rem,2vw,1.4rem)';
  text.style.cssText = 'margin:0;flex:1 1 14rem'; text.setAttribute('role', 'status');
  save.type = 'button'; save.dataset.portalSave = ''; save.className = 'board-close'; open.textContent = 'Open project page';
  box.append(text, open, save);
  dialog.querySelector('.board-actions').before(box);
  const label = dialog.querySelector('.board-head p'), original = label.textContent;
  let error = '';
  const paint = () => {
    const l = me.signedIn && link(), dirty = changed();
    box.style.display = read().items.length || l ? 'flex' : 'none';
    label.textContent = l ? (dirty ? 'Changes not saved to your account' : 'Saved to your account') : original;
    text.textContent = error || (l ? (dirty ? 'You have changes that are only in this browser.' : `Version ${l.version} is in your account.`) : me.signedIn ? 'This board is only in this browser.' : 'Sign in to keep this board and open it on other devices.');
    save.textContent = l ? 'Save changes' : 'Save to my account'; save.hidden = !!l && !dirty;
    open.hidden = !l; if (l) open.href = `/portal/c/${l.company}/p/${l.project}`;
  };
  save.addEventListener('click', async () => {
    const l = link();
    if (!me.signedIn || !l) { location.href = '/portal/save'; return; }
    save.disabled = true; error = '';
    try {
      const b = read(), r = await call('/portal/api/save', {company: l.company, project: l.project, version: l.version, name: b.name, items: b.items});
      setLink({user: r.user, company: r.company, project: r.project_id, version: r.version});
    } catch (e) { if (e.status === 401) { location.href = '/portal/save'; return; } error = e.message; }
    save.disabled = false; paint();
  });
  window.calBoard?.onChange(() => { error = ''; paint(); });
  dialog.querySelector('.board-project input').addEventListener('input', paint);
  addEventListener('storage', paint);
  paint();
}
