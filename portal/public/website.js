// The website editor's uploads. Photos are made smaller here, in the browser, before anything is sent.
const LONG = 1600;
document.querySelectorAll('[data-needs-script]').forEach(e => { e.hidden = false; });

async function send(path, body) {
  let res;
  try { res = await fetch(path, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)}); } catch { throw new Error('The connection dropped. Nothing was lost. Try again.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'That did not work. Please try again.');
  return data;
}
const base64 = blob => new Promise((yes, no) => { const r = new FileReader(); r.onload = () => yes(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('That file could not be read.')); r.readAsDataURL(blob); });
const open = src => new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = () => no(new Error('is not a photo this browser can open')); i.src = src; });

export async function photo(file) {
  const image = await open(`data:${file.type || 'image/jpeg'};base64,${await base64(file)}`), scale = Math.min(1, LONG / Math.max(image.naturalWidth, image.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(image.naturalWidth * scale)); c.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(image, 0, 0, c.width, c.height);
  // a product on white or on nothing is shown whole; a photo of a room fills its frame
  const corners = [[0, 0], [c.width - 1, 0], [0, c.height - 1], [c.width - 1, c.height - 1]].map(([x, y]) => g.getImageData(x, y, 1, 1).data), kind = corners.every(p => p[3] < 20 || p[0] > 244 && p[1] > 244 && p[2] > 244) ? 'cutout' : 'photo', clear = corners.some(p => p[3] < 250);
  const make = (type, q) => new Promise(r => c.toBlob(r, type, q)); let blob = await make('image/webp', 0.86);
  if (blob?.type !== 'image/webp') blob = await make(clear ? 'image/png' : 'image/jpeg', 0.86); // some browsers can't write WebP
  const {img} = await send('/portal/api/website/photo', {data: await base64(blob), ext: {'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg'}[blob.type]});
  return {file: file.name, img, w: c.width, h: c.height, kind};
}

const form = document.querySelector('form[data-upload]');
form?.addEventListener('submit', async event => {
  const file = form.querySelector('[data-file]').files[0], photos = [...form.querySelector('[data-photos]').files], status = form.querySelector('[data-upload-status]'), button = form.querySelector('button'), errors = document.querySelector('[data-upload-error]');
  if (!file && !photos.length) return; // pasted rows go as an ordinary form
  event.preventDefault(); event.stopImmediatePropagation();
  if (button.disabled) return;
  button.disabled = true; errors.replaceChildren();
  try {
    if (file && file.size > 10485760) throw new Error('That file is over 10 MB. Split it, or save it smaller.');
    const f = Object.fromEntries(new FormData(form)), done = [], failed = [];
    for (const [i, p] of photos.entries()) { status.textContent = `Preparing photo ${i + 1} of ${photos.length}`; try { done.push(await photo(p)); } catch (e) { if (/^is not/.test(e.message)) failed.push(p.name); else throw e; } }
    if (failed.length) throw new Error(`These are not photos this browser can open: ${failed.join(', ')}. Save them as JPG and try again.`);
    status.textContent = 'Reading the catalog';
    const {to} = await send('/portal/api/website/upload', {...f, file: file ? await base64(file) : '', file_name: file?.name || '', photos: done});
    location.assign(to);
  } catch (e) {
    const p = document.createElement('p'); p.className = 'error'; p.setAttribute('role', 'alert'); p.textContent = e.message; errors.replaceChildren(p); p.scrollIntoView({block: 'center'});
    status.textContent = ''; button.disabled = false;
  }
}, true);

document.querySelectorAll('[data-photo-file]').forEach(input => input.addEventListener('change', async () => {
  const box = input.closest('[data-photo]'), status = box.querySelector('[data-photo-status]'), buttons = [...input.form.querySelectorAll('button')], file = input.files[0];
  if (!file) return;
  status.textContent = 'Preparing the photo'; buttons.forEach(b => { b.disabled = true; });
  try {
    const p = await photo(file); for (const k of ['img', 'w', 'h', 'kind']) { const input = box.querySelector(`[name="${box.dataset.prefix || ''}${k}"]`); if (input) input.value = p[k]; }
    const i = document.createElement('img'); i.src = '/portal/website/photo/' + p.img.slice(12); i.alt = ''; i.width = i.height = 120; box.firstElementChild.replaceWith(i); status.textContent = 'Ready. It is used once you save or approve.';
  } catch (e) { status.textContent = /^is not/.test(e.message) ? 'That is not a photo this browser can open.' : e.message; }
  input.value = ''; buttons.forEach(b => { b.disabled = false; });
}));
