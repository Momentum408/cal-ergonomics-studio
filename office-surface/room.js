const host = document.querySelector('office-furniture-room');
if (!host.shadowRoot) {
  const template = host.querySelector('template');
  host.attachShadow({mode: 'open'}).append(template.content.cloneNode(true));
  template.remove();
}
const root = host.shadowRoot;
const room = root.getElementById('swipe-room');
const video = room.querySelector('.occupied-room');
const slider = root.querySelector('.handle');
const toggle = root.getElementById('all-labels');
const lens = root.querySelector('.lens');
const ripple = root.querySelector('.ripple');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const hitMap = root.querySelector('.hit-map');
// Foreground silhouettes take precedence where two pieces overlap.
const silhouettes = [...hitMap.querySelectorAll('.shape')].reverse();
const pointInPhoto = hitMap.createSVGPoint();
const portrait = matchMedia('(max-width: 700px) and (orientation:portrait)');
const views = [
  {id:'workstations', name:'Workstations', focus:.59, labels:['chair','cubicle','acoustic']},
  {id:'lounge', name:'Lounge', focus:0, labels:['lounge','table','cubicle','acoustic']},
  {id:'booths', name:'Booths', focus:1, labels:['chair','pod']},
  {id:'overview', name:'Entire room'}
];
const viewLabel = document.createElement('label');
viewLabel.className = 'room-view';
viewLabel.append('View');
const viewSelect = document.createElement('select');
viewSelect.setAttribute('aria-label', 'Office camera view');
views.forEach(view => viewSelect.add(new Option(view.name, view.id)));
viewLabel.append(viewSelect);
toggle.before(viewLabel);
const leaderLines = [...root.querySelectorAll('.leaders path')];
const labels = [...root.querySelectorAll('.diagram .label')];
const cubicleLine = leaderLines[labels.findIndex(label => label.classList.contains('cubicle'))];
const originalCubicleLine = cubicleLine.getAttribute('d');
function applyView() {
  const view = views.find(option => option.id === viewSelect.value);
  const close = portrait.matches && view.id !== 'overview';
  room.dataset.view = portrait.matches ? view.id : 'desktop';
  room.toggleAttribute('data-close', close);
  if (close) room.style.setProperty('--photo-left', -100 * (20 / 9 - 1) * view.focus + '%');
  labels.forEach((label, index) => {
    const hidden = close && !view.labels.some(name => label.classList.contains(name));
    label.toggleAttribute('data-offscreen', hidden);
    leaderLines[index].toggleAttribute('data-offscreen', hidden);
    leaderLines[index].nextElementSibling.toggleAttribute('data-offscreen', hidden);
  });
  // The cubicle pin stays on its original cabinet; the callout moves inside the closer crop.
  cubicleLine.setAttribute('d', close && view.id === 'workstations' ? 'M409 92 L446 256' : originalCubicleLine);
  updateSeam();
}
function updateSeam() {
  if (!room.hasAttribute('data-close')) return;
  const box = room.getBoundingClientRect(), photo = hitMap.getBoundingClientRect();
  if (photo.width) room.style.setProperty('--photo-reveal',
    100 * (box.left - photo.left + revealed / 100 * box.width) / photo.width + '%');
}
const touchLight = root.getElementById('glass-pool');
const sheen = root.getElementById('item-sheen');
const sweep = root.getElementById('sweep-motion');
let activeShape = null;
let revealed = 50;
let inView = false;
let shouldPlay = false;

function syncPlayback() {
  const visible = revealed < 100 && inView && !document.hidden && !reducedMotion.matches;
  if (visible === shouldPlay) return;
  shouldPlay = visible;
  if (shouldPlay) {
    if (!video.hasAttribute('src')) video.src = video.dataset.src;
    video.play().catch(() => {}); // The occupied poster also works with autoplay disabled.
  } else {
    video.pause();
  }
}

// The room photo with people, and the photo inside the lens, load only once the room is near.
new IntersectionObserver(([entry], near) => {
  if (!entry.isIntersecting) return;
  near.disconnect();
  if (video.dataset.poster) video.poster = video.dataset.poster;
  room.dataset.near = '';
}, {rootMargin:'1200px 0px'}).observe(room);
new IntersectionObserver(([entry]) => {
  inView = entry.isIntersecting && entry.intersectionRatio > 0;
  syncPlayback();
}, {threshold:[0, 0.001]}).observe(room);
document.addEventListener('visibilitychange', syncPlayback);
reducedMotion.addEventListener('change', syncPlayback);
window.addEventListener('pagehide', () => { shouldPlay = false; video.pause(); });
window.addEventListener('pageshow', syncPlayback);

function setHighlight(shape) {
  if (activeShape === shape) return;
  activeShape?.removeAttribute('data-lit');
  activeShape = shape;
  if (!shape) {
    sheen.removeAttribute('d');
    return;
  }
  shape.setAttribute('data-lit', '');
  if (!reducedMotion.matches) {
    sheen.setAttribute('d', shape.getAttribute('d'));
    sweep.beginElement();
  }
}

function highlightAt(x, y, box, labelOutline) {
  const view = hitMap.viewBox.baseVal;
  const photo = hitMap.getBoundingClientRect();
  pointInPhoto.x = view.x + (box.left + x - photo.left) / photo.width * view.width;
  pointInPhoto.y = view.y + (box.top + y - photo.top) / photo.height * view.height;
  const shape = labelOutline ? root.getElementById(labelOutline) :
    silhouettes.find(path => path.isPointInFill(pointInPhoto));
  if (shape) touchLight.setAttribute('gradientTransform', 'translate(' + pointInPhoto.x + ' ' + pointInPhoto.y + ')');
  setHighlight(shape || null);
}
function reveal(value) {
  revealed = Math.min(100, Math.max(0, value));
  const rounded = Math.round(revealed);
  room.style.setProperty('--reveal', revealed + '%');
  updateSeam();
  room.toggleAttribute('data-edge', revealed === 0 || revealed === 100);
  slider.setAttribute('aria-valuenow', rounded);
  slider.setAttribute('aria-valuetext', rounded + ' percent catalogue photo revealed');
  toggle.textContent = revealed >= 100 ? 'Hide labels' : 'Show all labels';
  syncPlayback();
}
const returning = performance.getEntriesByType('navigation')[0]?.type === 'back_forward';
if (returning && views.some(view => view.id === history.state?.officeView)) viewSelect.value = history.state.officeView;
applyView();
viewSelect.addEventListener('change', applyView);
portrait.addEventListener('change', applyView);
new ResizeObserver(updateSeam).observe(room);
reveal(returning && Number.isFinite(history.state?.officeReveal) ? history.state.officeReveal : 50);
toggle.addEventListener('click', () => {
  if (revealed < 100 && room.hasAttribute('data-close')) {
    viewSelect.value = 'overview';
    applyView();
  }
  reveal(revealed >= 100 ? 0 : 100);
});
hitMap.addEventListener('focusin', event => {
  const link = event.target.closest('.furniture');
  if (!link?.matches(':focus-visible')) return;
  const box = room.getBoundingClientRect(), item = link.getBoundingClientRect();
  if (room.hasAttribute('data-close') && (item.left < box.left || item.right > box.right)) {
    viewSelect.value = 'overview';
    applyView();
  }
  if (link.getBoundingClientRect().right > box.left + box.width * revealed / 100) reveal(100);
});
slider.addEventListener('keydown', event => {
  const offset = {ArrowLeft:-5, ArrowDown:-5, ArrowRight:5, ArrowUp:5, PageDown:-20, PageUp:20};
  if (event.key === 'Home') reveal(0);
  else if (event.key === 'End') reveal(100);
  else if (Object.hasOwn(offset, event.key)) reveal(revealed + offset[event.key]);
  else return;
  const box = room.getBoundingClientRect();
  highlightAt(box.width * revealed / 100, box.height / 2, box);
  event.preventDefault();
});
slider.addEventListener('blur', () => setHighlight(null));

let frame = 0;
let lastPoint;
let wave;
const zoom = 1.045;
function paintGlass() {
  frame = 0;
  const point = lastPoint;
  if (!point) return;
  const box = room.getBoundingClientRect();
  if (!box.width) return;
  const x = point.x - box.left, y = point.y - box.top;
  if (point.drag) reveal(100 * x / box.width);
  if (x > box.width * revealed / 100 || revealed === 0) {
    setHighlight(null);
    room.removeAttribute('data-glass');
    return;
  }
  highlightAt(x, y, box, point.labelOutline);
  if (reducedMotion.matches) return;
  const radius = lens.offsetWidth / 2;
  room.style.setProperty('--touch-x', x + 'px');
  room.style.setProperty('--touch-y', y + 'px');
  const photo = hitMap.getBoundingClientRect();
  room.style.setProperty('--sample-width', photo.width * zoom + 'px');
  room.style.setProperty('--sample-x', (radius - (point.x - photo.left) * zoom) + 'px');
  room.style.setProperty('--sample-y', (radius - (point.y - photo.top) * zoom) + 'px');
  room.toggleAttribute('data-glass', !point.onLabel);
}
function track(event, drag = false, immediate = false) {
  const label = drag ? null : event.target.closest?.('.label');
  lastPoint = {x:event.clientX, y:event.clientY, drag, labelOutline:label?.dataset.outline,
    onLabel:!drag && (label || event.target.closest?.('.handle'))};
  if (immediate) {
    cancelAnimationFrame(frame);
    paintGlass();
  } else if (!frame) {
    frame = requestAnimationFrame(paintGlass);
  }
}
function still() {
  cancelAnimationFrame(frame); frame = 0;
  lastPoint = null;
  setHighlight(null);
  room.removeAttribute('data-glass');
}
function touchWave(event) {
  if (reducedMotion.matches) return;
  const box = room.getBoundingClientRect();
  room.style.setProperty('--wave-x', (event.clientX - box.left) + 'px');
  room.style.setProperty('--wave-y', (event.clientY - box.top) + 'px');
  wave?.cancel();
  wave = ripple.animate([{opacity:.74, transform:'translate(-50%,-50%) scale(.35)'},{opacity:0,transform:'translate(-50%,-50%) scale(1.38)'}], {duration:640,easing:'ease-out'});
}

let gesture;
let suppressClickUntil = 0;
room.addEventListener('pointerdown', event => {
  if (!event.isPrimary) { gesture = null; still(); return; }
  if (event.button !== 0) return;
  if (shouldPlay && video.paused) video.play().catch(() => {});
  suppressClickUntil = 0;
  gesture = {id:event.pointerId, x:event.clientX, y:event.clientY, dragging:false, handle:!!event.target.closest('.handle')};
  track(event, false, true); touchWave(event);
});
room.addEventListener('dragstart', event => event.preventDefault());
room.addEventListener('pointermove', event => {
  if (!gesture) {
    if (event.pointerType === 'mouse') track(event);
    return;
  }
  if (event.pointerId !== gesture.id) return;
  const dx = Math.abs(event.clientX - gesture.x), dy = Math.abs(event.clientY - gesture.y);
  if (!gesture.dragging) {
    if (!gesture.handle && dy > 10 && dy > dx * 1.25) { gesture = null; still(); return; }
    if (dx <= (gesture.handle ? 2 : 9) || (!gesture.handle && dx <= dy * 1.25)) return;
    gesture.dragging = true;
    room.setPointerCapture(event.pointerId);
  }
  track(event, true);
});
window.addEventListener('pointerup', event => {
  if (!gesture || event.pointerId !== gesture.id) return;
  const dx = Math.abs(event.clientX - gesture.x), dy = Math.abs(event.clientY - gesture.y);
  if (gesture.dragging || (dx > 16 && dx > dy * 1.25)) {
    suppressClickUntil = performance.now() + 650;
    const rect = room.getBoundingClientRect();
    reveal((event.clientX - rect.left) / rect.width * 100);
  }
  gesture = null;
  still();
});
window.addEventListener('pointercancel', event => { if (gesture?.id === event.pointerId) { gesture = null; still(); } });
window.addEventListener('blur', () => { gesture = null; still(); });
room.addEventListener('pointerleave', () => { if (!gesture?.dragging) still(); });
room.addEventListener('wheel', event => {
  if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.25) return;
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? room.clientWidth : 1;
  reveal(revealed + event.deltaX * unit / room.clientWidth * 100);
  track(event);
}, {passive:false});
root.addEventListener('click', event => {
  if (room.contains(event.target) && event.detail && performance.now() < suppressClickUntil) {
    event.preventDefault(); event.stopPropagation();
    return;
  }
  if (event.target.closest('a') && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
    history.replaceState({...history.state, officeReveal:revealed, officeView:viewSelect.value}, '');
  }
}, true);
// A plain click on a piece opens its product drawer (options, Application,
// Consider when, add to board, selection schedule) instead of leaving the page.
root.addEventListener('click', event => {
  const link = event.target.closest('a.furniture[data-item]');
  // The booth goes straight to its 3D model in the booth catalog.
  if (link?.dataset.item === 'pod') return;
  if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !window.calOpenDrawer) return;
  if (!window.calSpaces?.corporate?.groups.some(group => group.id === link.dataset.item)) return;
  event.preventDefault();
  window.calOpenDrawer('corporate', link.dataset.item, link);
});
