import {call, dropSaveKey, link, read, saveKey, setLink} from './store.js';

const $ = s => document.querySelector(s), form = $('[data-save-form]'), {items, name} = read(), linked = link();
if (!items.length) $('[data-save-empty]').hidden = false;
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
    const project = form.elements.name.value.trim();
    localStorage.setItem('cal-project-board-v1-name', project);
    const r = await call('/portal/api/save', {company: linked?.company || form.elements.company.value, project: linked?.project, version: linked?.version, name: project, items, key: linked ? null : saveKey()});
    dropSaveKey(); setLink({user: r.user, company: r.company, project: r.project_id, version: r.version});
    location.href = r.url;
  } catch (e) { const p = $('[data-save-error]'); p.textContent = e.message; p.hidden = false; busy = false; }
});
