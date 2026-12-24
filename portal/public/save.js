import {call, flush, identify, link, read, saveKey, setLink, state} from './store.js';

const $ = s => document.querySelector(s), form = $('[data-save-form]');
const fail = message => { const p = $('[data-save-error]'); p.textContent = message; p.hidden = false; };
await identify();
const {items, name} = read(), linked = link();
if (state.status !== 'account') fail('We could not confirm who is signed in. Reload this page to try again.');
else if (!items.length) $('[data-save-empty]').hidden = false;
else {
  form.hidden = false;
  form.elements.name.value = name || 'Project board';
  if (linked) { form.elements.company.value = linked.company; form.elements.company.disabled = true; }
  $('[data-save-lines]').replaceChildren(...items.map(i => {
    const li = document.createElement('li'); li.textContent = `${i.qty} × ${i.cfg?.title || i.id}${i.cfg?.head ? ', ' + i.cfg.head : ''}`; return li;
  }));
}
let busy = false;
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  busy = true; $('[data-save-error]').hidden = true;
  try {
    if (state.status !== 'account') throw new Error('We could not confirm who is signed in. Reload this page to try again.');
    const project = form.elements.name.value.trim();
    localStorage.setItem('cal-project-board-v1-name', project);
    const r = await call('/portal/api/save', {company: linked?.company || form.elements.company.value, project: linked?.project, version: linked?.version, name: project, items, as: document.body.dataset.owner, key: linked ? null : saveKey()});
    if (state.status === 'account') await setLink({company: r.company, project: r.project_id, version: r.version});
    await flush(); location.href = r.url;
  } catch (e) { fail(e.message); busy = false; }
});
