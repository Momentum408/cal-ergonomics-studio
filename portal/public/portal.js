import {call, changed, drafts, dropSpecDraft, flush, identify, link, onIdentity, put, read, recheck, specDrafts, state, wipe} from './store.js';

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

document.addEventListener('click', e => { if (e.target.closest('[data-print]')) printPage(); });
// a copy on paper or in a PDF can't be taken back, so access is confirmed first
async function printPage() { const asked = Date.now(); await identify(); if (state.at >= asked && !aside && !leaving && state.status === 'account' && state.owner === owner && state.page) print(); }

const box = $('[data-drafts]');
if (box) known.then(() => {
  const names = JSON.parse(box.dataset.names), found = specDrafts().filter(([id]) => names[id]);
  $('[data-draft-list]').append(...found.map(([id, spec]) => {
    const li = document.createElement('li'), p = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span'), save = document.createElement('button'), n = Object.keys(spec.opts || {}).length;
    li.className = 'row'; b.textContent = `${names[id]} ${spec.model}`; s.className = 'muted'; s.textContent = n ? ` ${n} option${n === 1 ? '' : 's'} chosen` : ' no options chosen yet'; p.append(b, s);
    save.type = 'button'; save.className = 'btn quiet'; save.textContent = 'Save to library'; save.setAttribute('aria-label', `Save ${b.textContent} to library`);
    save.addEventListener('click', async () => {
      save.disabled = true; $('[data-draft-error]').hidden = true;
      try { await call('/portal/api/specs', {company: box.dataset.company, product: id, model: spec.model, opts: spec.opts, as: owner}); dropSpecDraft(id); await flush(); location.href = location.pathname + '?done=added'; }
      catch (e) { const p = $('[data-draft-error]'); p.textContent = e.message; p.hidden = false; save.disabled = false; }
    });
    li.append(p, save); return li;
  }));
  box.hidden = !found.length;
});

const logo = $('[data-logo-file]');
if (logo) logo.addEventListener('change', () => {
  const file = logo.files[0], error = $('[data-logo-error]'); $('[data-logo]').value = ''; error.hidden = true;
  if (!file) return;
  if (file.size > 200 * 1024) { error.textContent = 'That file is larger than 200 KB. Choose a smaller one.'; error.hidden = false; logo.value = ''; return; }
  const reader = new FileReader(); reader.onload = () => { $('[data-logo]').value = reader.result; }; reader.readAsDataURL(file);
});

// Light or dark at once, so nothing half-typed is lost. Without this file the button loads the page again.
document.addEventListener('submit', e => {
  const form = e.target.closest?.('[data-theme-form]'); if (!form) return;
  e.preventDefault(); e.stopImmediatePropagation();
  const field = form.elements.theme, now = field.value, other = now === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = now; $('meta[name=theme-color]').content = now === 'dark' ? '#0a1213' : '#0f2225';
  document.cookie = `cal_portal_theme=${now}; path=/portal; max-age=31536000; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
  field.value = other; form.querySelector('button').textContent = `Use ${other} colors`;
}, true);

// the rest of a long menu, on a phone
for (const b of document.querySelectorAll('[data-tabs-more]')) { const text = b.textContent; b.addEventListener('click', e => { const on = b.closest('.tabs').classList.toggle('open'); b.setAttribute('aria-expanded', on); b.textContent = on ? 'Fewer' : text;
  // the links it shows come before the button, so a keyboard user is taken back to the first of them
  if (on && !e.detail) b.closest('.tabs').querySelector('li.extra a')?.focus(); }); }

// a search box that narrows the list already on the page; every word has to be somewhere in a row
for (const box of document.querySelectorAll('[data-narrow]')) {
  const rows = [...document.querySelectorAll(box.dataset.narrow)], input = box.querySelector('input'), says = box.querySelector('small');
  if (rows.length < 6) continue;
  box.hidden = false; const said = rows.map(r => [...r.childNodes].map(n => n.textContent).join(' ').toLowerCase());
  const run = () => { const words = input.value.toLowerCase().split(/\s+/).filter(Boolean); let n = 0; rows.forEach((r, i) => { r.hidden = !words.every(w => said[i].includes(w)); if (!r.hidden) n++; }); says.textContent = words.length ? `${n} of ${rows.length} shown` : ''; };
  input.addEventListener('input', run); input.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); }); if (input.value) run();
}

// a button that writes a first message for someone, who can still change it before sending
for (const b of document.querySelectorAll('[data-fill]')) b.addEventListener('click', () => { const t = document.querySelector(`#${b.dataset.fill} textarea`); if (!t) return; if (!t.value.trim()) t.value = b.dataset.text; t.focus(); t.scrollIntoView({block: 'center'}); });

for (const b of document.querySelectorAll('[data-copy-text]')) b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(b.dataset.copyText); b.textContent = 'Copied. Paste it in an email'; } catch { b.textContent = b.dataset.copyText; } });

// a proposal adds itself up while the rep types; the saved draft is still what counts
for (const f of document.querySelectorAll('form[data-sums]')) {
  const usd = n => new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(n / 100), rows = [...f.querySelectorAll('[data-sum]')], all = f.querySelector('[data-sum-all]');
  const run = () => { let sum = 0, n = 0; for (const r of rows) { const v = f.elements[r.dataset.sum].value, c = v === '' ? null : Math.round(v * 100) * r.dataset.qty; r.textContent = c == null ? '' : `${r.dataset.qty} for ${usd(c)}`; if (c != null) { sum += c; n++; } } all.hidden = !rows.length; all.children[0].textContent = `Products subtotal, ${n} of ${rows.length} lines priced`; all.children[1].textContent = usd(sum); };
  f.addEventListener('input', run); run();
}
