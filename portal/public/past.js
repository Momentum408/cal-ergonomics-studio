// Past quotes: sends the chosen spreadsheet. Pasted rows go as an ordinary form and work without this file.
document.querySelectorAll('[data-needs-script]').forEach(e => { e.hidden = false; });
const form = document.querySelector('form[data-past]');
const base64 = file => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('That file could not be read.')); r.readAsDataURL(file); });
form?.addEventListener('submit', async event => {
  const file = form.querySelector('[data-file]').files[0], status = form.querySelector('[data-upload-status]'), button = form.querySelector('button'), errors = document.querySelector('[data-upload-error]');
  if (!file) return;
  event.preventDefault(); event.stopImmediatePropagation();
  if (button.disabled) return;
  button.disabled = true; errors.replaceChildren(); status.textContent = 'Reading the quotes';
  try {
    if (file.size > 2.5 * 1048576) throw new Error('That file is over 2.5 MB. Split it, or save it as CSV.');
    let res; const body = JSON.stringify({...Object.fromEntries(new FormData(form)), file: await base64(file), file_name: file.name});
    try { res = await fetch('/portal/api/past-quotes', {method: 'POST', headers: {'content-type': 'application/json'}, body}); } catch { throw new Error('The connection dropped. Nothing was lost. Try again.'); }
    const data = await res.json().catch(() => ({})); if (!res.ok) throw new Error(data.error || 'That did not work. Please try again.');
    location.assign(data.to);
  } catch (e) {
    const p = document.createElement('p'); p.className = 'error'; p.setAttribute('role', 'alert'); p.textContent = e.message; errors.replaceChildren(p); p.scrollIntoView({block: 'center'}); status.textContent = ''; button.disabled = false;
  }
}, true);
