import {call, changed, drafts, flush, identify, link, onIdentity, put, read, recheck, state, wipe} from './store.js';

const owner = document.body.dataset.owner, $ = s => document.querySelector(s);

// ---------- a private page is only on screen while this person is confirmed and may still see it ----------
// The server checked when it sent the page. After that, whenever it can't be confirmed, everything is taken out of the
// document (not covered: there is nothing left to read, print, submit or restore). The same person with the same access
// gets it back as it was, half-typed answers included. Anyone else is sent on, and the page is gone.
let aside = null;
const title = document.title;
function panel(heading, text, button, href) {
  const main = document.createElement('main'), h = document.createElement('h1'), p = document.createElement('p'), b = document.createElement(href ? 'a' : 'button');
  main.className = 'narrow away'; main.id = 'main'; h.textContent = heading; p.textContent = text; b.textContent = button; b.className = 'btn'; h.tabIndex = -1;
  if (href) b.href = href; else { b.type = 'button'; b.addEventListener('click', () => recheck()); }
  main.append(h, p, b); main.setAttribute('role', 'status'); return main;
}
function takeAway(view) {
  if (!aside) {
    const open = [...document.querySelectorAll('dialog[open]')]; open.forEach(d => d.close());
    aside = {nodes: [...document.body.childNodes], focus: document.activeElement, scroll: scrollY, open};
  }
  document.title = 'Cal Ergonomics'; document.body.replaceChildren(view);
}
function putBack() {
  if (!aside) return;
  const {nodes, focus, scroll, open} = aside; aside = null;
  document.title = title; document.body.replaceChildren(...nodes); open.forEach(d => d.showModal()); scrollTo({top: scroll, behavior: 'instant'});
  if (focus && focus !== document.body && focus.isConnected) focus.focus({preventScroll: true});
}
let leaving = false;
const leave = to => { leaving = true; aside = null; location.replace(to); };
if (owner) onIdentity(() => {
  if (leaving || state.status === 'checking') return;
  if (state.status === 'account' && state.owner === owner) {
    if (state.page) return putBack();
    takeAway(panel('You no longer have access to this page', 'Your access changed, or this page moved to someone else. Nothing from it is left on this screen.', 'Go to my projects', '/portal/')); aside = {nodes: []}; leaving = true; return;
  }
  if (state.status === 'account') { takeAway(panel('Signed in as someone else', 'Opening their workspace.', 'Continue', '/portal/')); return leave('/portal/'); }
  if (state.status === 'guest') {
    takeAway(panel('You are signed out', 'Sign in to open this page again.', 'Sign in', '/portal/login'));
    return signingOut ? undefined : leave('/portal/login' + (/^\/portal\/[\w\-\/]+$/.test(document.body.dataset.page) ? '?next=' + encodeURIComponent(document.body.dataset.page) : ''));
  }
  takeAway(state.status === 'unknown' ? panel('We can’t reach the server', 'This page is hidden until we can confirm it’s you. Anything you typed is kept.', 'Try again')
    : panel('Hidden while you were away', 'This page is private, so it was put out of sight. Anything you typed is kept.', 'Show it again'));
});
let signingOut = false;
const known = owner ? identify() : null;

// Signing out removes this account's board from the browser first, then ends the session.
document.querySelectorAll('[data-logout]').forEach(form => form.addEventListener('submit', event => {
  const board = state.status === 'account' && changed(), specs = drafts();
  if ((board || specs) && !form.dataset.sure) {
    event.preventDefault();
    const p = document.createElement('p'); p.className = 'error'; p.setAttribute('role', 'alert');
    p.textContent = `${board ? 'The project board in this browser has changes you have not saved.' : ''} ${specs ? `This browser also has ${specs} unfinished ${specs === 1 ? 'configuration' : 'configurations'}.` : ''} Signing out removes ${board && !specs ? 'them' : 'this work'}. Press again to sign out anyway.`.trim();
    form.prepend(p); form.dataset.sure = '1'; return;
  }
  signingOut = true;
  setTimeout(() => wipe(owner)); // after the form has been sent, because this also clears the page
}));
// one press, one submission (the server also refuses duplicates)
document.querySelectorAll('form[data-once]').forEach(form => form.addEventListener('submit', event => {
  if (form.dataset.sent) return event.preventDefault();
  form.dataset.sent = '1'; form.querySelector('button').setAttribute('aria-disabled', 'true');
}));
addEventListener('pageshow', e => { if (e.persisted) location.reload(); }); // emptied when it was left; loaded again from the server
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
