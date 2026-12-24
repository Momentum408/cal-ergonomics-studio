// Narrows the project list as you type. Everything is already on the page, so nothing is sent anywhere.
export function leadFilter(root = document) {
  const form = root.querySelector('[data-leads]'); if (!form) return;
  const rows = [...root.querySelectorAll('.leads tbody tr')], shown = root.querySelector('[data-shown]'), none = root.querySelector('[data-none]'), start = shown.textContent;
  const words = s => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const apply = () => {
    const q = words(form.q.value).split(' '), is = (r, k) => !form[k].value || r.dataset[k] === form[k].value; let n = 0;
    for (const r of rows) { const on = q.every(w => r.dataset.text.includes(w)) && is(r, 'city') && is(r, 'sector') && is(r, 'band'); r.hidden = !on; n += on; }
    for (const g of root.querySelectorAll('[data-group]')) { const on = g.querySelectorAll('tbody tr:not([hidden])').length, c = g.querySelector('[data-count]'); g.hidden = !on; c.textContent = `${on} project${on === 1 ? '' : 's'}`; if (on && n < rows.length) g.open = true; }
    shown.textContent = n === rows.length ? start : `${n} of ${rows.length} projects`; none.hidden = n > 0;
  };
  form.addEventListener('input', apply); form.addEventListener('submit', e => e.preventDefault());
  root.querySelectorAll('[data-find]').forEach(b => b.addEventListener('click', () => { form.reset(); form.q.value = b.dataset.find; apply(); form.scrollIntoView({block: 'start'}); }));
  apply(); // a browser may restore an earlier search
}
// Keeps the buttons that open your own email in step with what you typed. Nothing is sent or saved.
export function emailDraft(root = document) {
  const box = root.querySelector('[data-email]'); if (!box) return;
  const at = k => box.querySelector(`[data-${k}]`), e = encodeURIComponent, link = k => box.querySelector(`[data-open=${k}]`);
  const apply = () => {
    const to = at('to').value.trim(), subject = e(at('subject').value), body = e(at('body').value.replace(/\r?\n/g, '\r\n'));
    link('mail').href = `mailto:${e(to).replace('%40', '@')}?subject=${subject}&body=${body}`;
    link('gmail').href = `https://mail.google.com/mail/?view=cm&fs=1&to=${e(to)}&su=${subject}&body=${body}`;
    link('outlook').href = `https://outlook.office.com/mail/deeplink/compose?to=${e(to)}&subject=${subject}&body=${body}`;
  };
  box.addEventListener('input', apply); apply();
}
// The search takes a few seconds: say so, and don't start it twice.
export function searchNow(root = document) {
  for (const form of root.querySelectorAll('form[data-search]')) busy(form);
}
function busy(form) {
  const b = form.querySelector('button'), ready = b.textContent;
  form.addEventListener('submit', e => { if (b.disabled) return e.preventDefault(); setTimeout(() => { b.disabled = true; b.textContent = form.dataset.busy || 'Searching…'; }); });
  addEventListener('pageshow', () => { b.disabled = false; b.textContent = ready; });
}
// Copies a draft. If the browser refuses, the text is selected so you can copy it yourself.
export function copyDraft(root = document) {
  for (const box of root.querySelectorAll('[data-copybox]')) box.querySelector('[data-copy]').addEventListener('click', async () => {
    const t = box.querySelector('textarea'), said = box.querySelector('[data-copied]');
    try { await navigator.clipboard.writeText(t.value); said.textContent = 'Copied.'; } catch { t.select(); said.textContent = 'Selected. Press copy on your keyboard.'; }
  });
}
leadFilter(); emailDraft(); searchNow(); copyDraft();
