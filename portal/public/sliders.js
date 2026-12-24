// Building an interactive photo: add the photo, put an outline around each piece, and choose its products.
// Each corner is a button, so an outline can be made with a mouse, a finger or the arrow keys.
import {photo} from './website.js';

const form = document.querySelector('form[data-slider]'), $ = s => form.querySelector(s), store = $('[name=data]'), stage = $('[data-stage]'), list = $('[data-pieces]'), says = $('[data-says]'), picks = document.querySelector('[data-products]').content.firstElementChild;
const d = JSON.parse(store.value), svgNs = 'http://www.w3.org/2000/svg', url = img => '/portal/website/photo/' + img.slice(12), names = new Map([...picks.querySelectorAll('option')].map(o => [o.value, o]));
let corner = null, on = d.spots.length ? 0 : -1, dirty = false, leaving = false;
const el = (tag, set = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(set)) k in e && k !== 'list' ? e[k] = v : e.setAttribute(k, v); e.append(...kids); return e; };
const nameOf = (s, i) => s.label.trim() || `Piece ${i + 1}`, keep = () => { dirty = true; store.value = JSON.stringify(d); }, clamp = (n, most) => Math.round(Math.min(Math.max(n, 0), most));

// ---------- the photo ----------
const image = el('img', {alt: '', draggable: false}), map = document.createElementNS(svgNs, 'svg'), dots = el('div', {className: 'spot-dots'}); stage.append(image, map, dots);
map.setAttribute('preserveAspectRatio', 'none'); map.setAttribute('aria-hidden', 'true');
const at = e => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * d.w, (e.clientY - r.top) / r.height * d.h]; };
const put = (e, x, y) => { e.style.left = x / d.w * 100 + '%'; e.style.top = y / d.h * 100 + '%'; };
function drag(e, move, done) { // follows one finger or the mouse until it is let go
  e.preventDefault(); const from = at(e), go = m => { if (m.pointerId === e.pointerId) { const [x, y] = at(m); move(x - from[0], y - from[1]); } };
  const end = m => { if (m.pointerId !== e.pointerId) return; removeEventListener('pointermove', go); removeEventListener('pointerup', end); removeEventListener('pointercancel', end); keep(); done?.(); };
  addEventListener('pointermove', go); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}
const shape = (s, i) => map.children[i]?.setAttribute('points', s.poly.join(' '));
function place() { // moves what is there, so a corner being dragged is never replaced
  const s = d.spots[on]; if (!s) return; shape(s, on); const n = s.poly.length / 2;
  [...dots.querySelectorAll('.spot-dot')].forEach((b, i) => put(b, s.poly[i * 2], s.poly[i * 2 + 1])); [...dots.querySelectorAll('.spot-mid')].forEach((b, i) => { const j = (i + 1) % n; put(b, (s.poly[i * 2] + s.poly[j * 2]) / 2, (s.poly[i * 2 + 1] + s.poly[j * 2 + 1]) / 2); });
}
// the corner last touched can also be removed with a button, for a phone without a Delete key
function mark(b) { if (!b) corner = null; for (const x of dots.children) x.toggleAttribute('data-on', x === b); $('[data-drop-corner]').disabled = !corner; }
function drawStage() {
  stage.hidden = !d.img; if (!d.img) return;
  if (image.dataset.img !== d.img) { image.dataset.img = d.img; image.src = url(d.img); } image.width = d.w; image.height = d.h; map.setAttribute('viewBox', `0 0 ${d.w} ${d.h}`);
  map.replaceChildren(...d.spots.map((s, i) => { const p = document.createElementNS(svgNs, 'polygon'); p.setAttribute('points', s.poly.join(' ')); p.setAttribute('vector-effect', 'non-scaling-stroke'); p.toggleAttribute('data-on', i === on);
    p.addEventListener('pointerdown', e => { if (e.button) return; if (i !== on) { choose(i); return; } const was = [...s.poly], xs = was.filter((_, k) => k % 2 === 0), ys = was.filter((_, k) => k % 2), lo = [Math.min(...xs), Math.min(...ys)], hi = [Math.max(...xs), Math.max(...ys)];
      drag(e, (x, y) => { x = Math.min(Math.max(x, -lo[0]), d.w - hi[0]); y = Math.min(Math.max(y, -lo[1]), d.h - hi[1]); s.poly = was.map((v, k) => clamp(v + (k % 2 ? y : x), k % 2 ? d.h : d.w)); place(); }); });
    return p; }));
  const s = d.spots[on]; dots.replaceChildren(); mark(null); if (!s) return; const n = s.poly.length / 2, name = nameOf(s, on);
  const moveCorner = (i, e) => { const was = s.poly.slice(i * 2, i * 2 + 2); drag(e, (x, y) => { s.poly[i * 2] = clamp(was[0] + x, d.w); s.poly[i * 2 + 1] = clamp(was[1] + y, d.h); place(); }, () => dots.querySelectorAll('.spot-dot')[i]?.focus({preventScroll: true})); };
  const add = i => { const j = (i + 1) % n; s.poly.splice(i * 2 + 2, 0, clamp((s.poly[i * 2] + s.poly[j * 2]) / 2, d.w), clamp((s.poly[i * 2 + 1] + s.poly[j * 2 + 1]) / 2, d.h)); keep(); drawStage(); };
  for (let i = 0; i < n; i++) {
    const b = el('button', {type: 'button', className: 'spot-dot', 'aria-label': `Corner ${i + 1} of ${n}, ${name}. Arrow keys move it, Delete removes it.`});
    b.addEventListener('pointerdown', e => { if (!e.button) moveCorner(i, e); });
    b.addEventListener('keydown', e => { const step = (e.shiftKey ? 0.002 : 0.01) * d.w, by = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]}[e.key];
      if (by) { e.preventDefault(); s.poly[i * 2] = clamp(s.poly[i * 2] + by[0], d.w); s.poly[i * 2 + 1] = clamp(s.poly[i * 2 + 1] + by[1], d.h); keep(); place(); }
      else if (['Delete', 'Backspace'].includes(e.key)) { e.preventDefault(); remove(i); } });
    b.addEventListener('dblclick', () => remove(i)); b.addEventListener('focus', () => { corner = () => remove(i); mark(b); }); dots.append(b);
  }
  if (n < 60) for (let i = 0; i < n; i++) { const b = el('button', {type: 'button', className: 'spot-mid', 'aria-label': `Add a corner after corner ${i + 1}, ${name}`}); b.addEventListener('pointerdown', e => { if (e.button) return; add(i); moveCorner(i + 1, e); }); b.addEventListener('click', e => { if (!e.detail) { add(i); dots.querySelectorAll('.spot-dot')[i + 1].focus(); } }); dots.append(b); }
  const remove = i => { if (s.poly.length <= 6) { says.textContent = 'An outline needs at least three corners.'; return; } s.poly.splice(i * 2, 2); keep(); drawStage(); dots.querySelectorAll('.spot-dot')[Math.max(0, i - 1)].focus({preventScroll: true}); };
  place();
}

// ---------- the pieces ----------
function choose(i, {focus} = {}) { on = i; drawStage(); [...list.children].forEach((li, k) => { li.toggleAttribute('data-on', k === i); li.querySelector('[data-pick]').setAttribute('aria-pressed', String(k === i)); }); if (focus) list.children[i]?.querySelector('input')?.focus({preventScroll: focus === 'stay'}); }
function drawList() {
  list.replaceChildren(...d.spots.map((s, i) => {
    const title = el('b', {textContent: nameOf(s, i)}), chips = el('ul', {className: 'spot-chips'}), select = picks.cloneNode(true), pick = el('button', {type: 'button', className: 'btn quiet small', textContent: 'Show its outline', 'data-pick': ''}), gone = el('button', {type: 'button', className: 'btn quiet small', textContent: 'Remove'}), label = el('input', {type: 'text', maxLength: 60, value: s.label, placeholder: 'Height-adjustable desks', autocomplete: 'off'});
    const chosen = () => { chips.replaceChildren(...s.products.map(id => { const o = names.get(id), text = o ? `${o.textContent} · ${o.parentElement.label}` : `${id} (off the website)`, x = el('button', {type: 'button', className: 'link', textContent: 'Remove', 'aria-label': `Remove ${text}`}); x.addEventListener('click', () => { s.products = s.products.filter(p => p !== id); keep(); chosen(); select.focus(); }); return el('li', {}, el('span', {textContent: text}), x); })); select.hidden = false; select.disabled = s.products.length >= 6; };
    label.addEventListener('input', () => { s.label = label.value; title.textContent = nameOf(s, i); keep(); }); label.addEventListener('focus', () => { if (on !== i) choose(i); });
    select.addEventListener('change', () => { if (select.value && !s.products.includes(select.value)) { s.products.push(select.value); if (!s.label.trim()) { s.label = label.value = names.get(select.value).textContent.slice(0, 60); title.textContent = s.label; } keep(); } select.value = ''; chosen(); });
    pick.addEventListener('click', () => { choose(i); stage.scrollIntoView({block: 'nearest'}); }); gone.addEventListener('click', () => { d.spots.splice(i, 1); on = Math.min(on, d.spots.length - 1); keep(); draw(); says.textContent = `${nameOf(s, i)} was removed.`; $('[data-add-piece]').focus(); });
    chosen(); return el('li', {className: 'spot-piece'}, el('div', {className: 'spot-top'}, el('span', {}, `${i + 1}. `, title), el('span', {className: 'row'}, pick, gone)), el('label', {className: 'field'}, el('span', {textContent: 'What it is'}), label), chips, el('label', {className: 'field'}, el('span', {textContent: 'Add a product from the catalog'}), select));
  })); if (on >= 0) choose(on);
}
function draw() { drawStage(); drawList(); $('[data-outline]').hidden = !d.img; $('[data-none]').hidden = d.spots.length > 0; }
$('[data-add-piece]').addEventListener('click', () => {
  if (d.spots.length >= 40) { says.textContent = 'A photo can hold up to 40 pieces.'; return; }
  const n = d.spots.length, x = d.w * (0.32 + n % 4 * 0.05), y = d.h * (0.35 + n % 3 * 0.05), w = d.w * 0.2, h = d.h * 0.25; d.spots.push({label: '', products: [], poly: [x, y, x + w, y, x + w, y + h, x, y + h].map(Math.round)}); on = n; keep(); draw(); choose(n, {focus: 'stay'}); says.textContent = 'A new outline is on the photo. Drag its corners around the piece.'; stage.scrollIntoView({block: 'nearest'});
});
$('[data-drop-corner]').addEventListener('click', () => corner?.());

// ---------- photos ----------
for (const input of form.querySelectorAll('[data-room-file]')) input.addEventListener('change', async () => {
  const file = input.files[0], second = input.dataset.roomFile === 'people', status = input.closest('.field').querySelector('[role=status]'), buttons = [...form.querySelectorAll('button')]; if (!file) return;
  status.textContent = 'Preparing the photo'; buttons.forEach(b => { b.disabled = true; });
  try {
    const p = await photo(file);
    if (second && Math.abs(p.w / p.h - d.w / d.h) > 0.03 * d.w / d.h) throw new Error('This photo has a different shape. Take both from the same spot, and crop them the same.');
    if (second) d.people = p.img;
    else { if (Math.min(p.w, p.h) < 200) throw new Error('That photo is too small. Use one at least 200 pixels on each side.'); for (const s of d.spots) s.poly = s.poly.map((v, k) => clamp(v * (k % 2 ? p.h / (d.h || p.h) : p.w / (d.w || p.w)), k % 2 ? p.h : p.w)); const other = d.people && Math.abs(p.w / p.h - d.w / d.h) > 0.03; if (other) d.people = ''; Object.assign(d, {img: p.img, w: p.w, h: p.h}); }
    keep(); draw(); second_(); status.textContent = second ? 'Added. It shows on the right of the slider.' : 'Ready. Outline the pieces below.';
  } catch (e) { status.textContent = /^is not/.test(e.message) ? 'That is not a photo this browser can open.' : e.message; }
  input.value = ''; buttons.forEach(b => { b.disabled = false; });
});
const second_ = () => { $('[data-second]').hidden = !d.img; $('[data-drop-people]').hidden = !d.people; };
$('[data-drop-people]').addEventListener('click', () => { d.people = ''; keep(); second_(); $('[data-room-file=people]').closest('.field').querySelector('[role=status]').textContent = 'Taken out.'; });

form.addEventListener('input', () => { dirty = true; }); form.addEventListener('submit', () => { leaving = true; });
addEventListener('beforeunload', e => { if (dirty && !leaving) e.preventDefault(); });
draw(); second_();
