import {call, changed, flush, identify, link, put, read, state, wipe} from './store.js';

const owner = document.body.dataset.owner, $ = s => document.querySelector(s);
const known = owner ? identify() : null;

// Signing out removes this account's board from the browser first, then ends the session.
document.querySelectorAll('[data-logout]').forEach(form => form.addEventListener('submit', event => {
  if (state.status === 'account' && changed() && !form.dataset.sure) {
    event.preventDefault();
    const p = document.createElement('p'); p.className = 'error'; p.setAttribute('role', 'alert');
    p.textContent = 'The project board in this browser has changes you have not saved. Signing out removes them. Press again to sign out anyway.';
    form.prepend(p); form.dataset.sure = '1'; return;
  }
  wipe(owner);
}));
// one press, one submission (the server also refuses duplicates)
document.querySelectorAll('form[data-once]').forEach(form => form.addEventListener('submit', event => {
  if (form.dataset.sent) return event.preventDefault();
  form.dataset.sent = '1'; form.querySelector('button').setAttribute('aria-disabled', 'true');
}));
addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // never show a private page from the back button's memory
document.addEventListener('click', e => { const m = $('details.who[open]'); if (m && !m.contains(e.target)) m.open = false; });
document.addEventListener('keydown', e => { const m = $('details.who[open]'); if (m && e.key === 'Escape') { m.open = false; m.querySelector('summary').focus(); } });

const banner = $('[data-local-board]');
if (banner) known.then(() => {
  const n = read().items.length;
  if (state.status !== 'account' || link() || !n) return;
  $('[data-local-text]').textContent = `A board with ${n} product line${n === 1 ? '' : 's'}`; banner.hidden = false;
});

const open = $('[data-open-project]');
if (open) {
  const dialog = $('[data-replace]');
  const load = async () => {
    try {
      await known;
      if (state.status !== 'account') await identify();
      if (state.status !== 'account') throw new Error('We could not confirm who is signed in. Reload this page to try again.');
      await put(await call('/portal/api/projects/' + open.dataset.openProject)); await flush(); location.href = '/products/index.html#project-board'; }
    catch (e) { dialog.close(); const p = $('[data-open-error]'); p.textContent = e.message; p.hidden = false; }
  };
  open.addEventListener('click', async () => { await known; changed() && read().items.length ? dialog.showModal() : load(); });
  $('[data-replace-yes]').addEventListener('click', load);
  $('[data-replace-no]').addEventListener('click', () => dialog.close());
}
