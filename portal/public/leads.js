// Narrows the project list as you type. Everything is already on the page, so nothing is sent anywhere.
export function leadFilter(root = document) {
  const form = root.querySelector('[data-leads]'); if (!form) return;
  const rows = [...root.querySelectorAll('.leads tbody tr')], shown = root.querySelector('[data-shown]'), none = root.querySelector('[data-none]'), start = shown.textContent;
  const words = s => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const apply = () => {
    const q = words(form.q.value).split(' '), is = (r, k) => !form[k].value || r.dataset[k] === form[k].value; let n = 0;
    for (const r of rows) { const on = q.every(w => r.dataset.text.includes(w)) && is(r, 'city') && is(r, 'sector') && is(r, 'band'); r.hidden = !on; n += on; }
    shown.textContent = n === rows.length ? start : `${n} of ${rows.length} projects`; none.hidden = n > 0;
  };
  form.addEventListener('input', apply); form.addEventListener('submit', e => e.preventDefault());
  root.querySelectorAll('[data-find]').forEach(b => b.addEventListener('click', () => { form.reset(); form.q.value = b.dataset.find; apply(); form.scrollIntoView({block: 'start'}); }));
  apply(); // a browser may restore an earlier search
}
leadFilter();
