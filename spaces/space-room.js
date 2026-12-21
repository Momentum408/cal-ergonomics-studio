// Interactive room for every non-corporate space on the homepage: a photo you
// can drag into a designer's spec view, with every piece of furniture
// clickable. A click opens a drawer with the products for that piece, grouped
// the way cal-ergonomics.com groups them, each one addable to the project board.
(() => {
  const spaces = window.calSpaces, products = window.calProducts;
  const chapter = document.getElementById('office-chapter');
  const host = document.getElementById('space-room');
  if (!spaces || !host) return;
  const base = new URL('.', document.currentScript.src);
  const root = new URL('../', base);
  const asset = path => new URL(path, base).href;
  const site = path => /^https?:/.test(path) ? path : new URL(path, root).href;
  const esc = text => String(text).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

  host.innerHTML = `
    <h2 id="space-room-title">View our interactive room.</h2>
    <div class="sr-guide">
      <p id="sr-hint">Drag the handle to switch between the photo and the spec view. Tap any piece to see its products.</p>
      <div class="sr-controls"><label class="sr-view">View <select aria-label="Room camera view"></select></label><button type="button" class="sr-all" aria-pressed="false">Show all labels</button></div>
    </div>
    <div class="sr-room" style="--reveal:60%">
      <div class="sr-camera">
        <img class="sr-photo" alt="" draggable="false">
        <div class="sr-spec" aria-hidden="true"><img class="sr-photo" alt="" draggable="false"><svg class="sr-lines"></svg></div>
        <svg class="sr-map" role="group" aria-label="Furniture in this room" aria-describedby="sr-hint"></svg>
        <div class="sr-labels"></div>
      </div>
      <div class="sr-side sr-side-spec" aria-hidden="true">Spec view</div><div class="sr-side sr-side-photo" aria-hidden="true">Photo</div>
      <div class="sr-handle" tabindex="0" role="slider" aria-label="Reveal the spec view" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><svg width="30" height="20" viewBox="0 0 30 20" fill="none" aria-hidden="true"><path d="m9 5-5 5 5 5m12-10 5 5-5 5M15 3v14" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
    </div>
    <nav class="sr-chips" aria-label="Furniture in this room"></nav>
    <div class="sr-tools">
      <a class="sr-tool" data-tool="spec" href="#">Open the spec sheet<span>Every product for this space, grouped by zone. Print or save as PDF.</span></a>
      <button type="button" class="sr-tool" data-tool="board">Your project board<span>Shortlist pieces, set quantities and notes, share or send to your rep.</span></button>
      <a class="sr-tool" data-tool="source" href="#" target="_blank" rel="noopener">Read the space guide ↗<span>The full write-up on cal-ergonomics.com.</span></a>
    </div>`;
  const drawer = document.createElement('dialog');
  drawer.className = 'sr-drawer';
  drawer.setAttribute('aria-labelledby', 'sr-drawer-title');
  document.body.append(drawer);

  const room = host.querySelector('.sr-room');
  const camera = host.querySelector('.sr-camera');
  const map = host.querySelector('.sr-map');
  const lines = host.querySelector('.sr-lines');
  const labelLayer = host.querySelector('.sr-labels');
  const handle = host.querySelector('.sr-handle');
  const select = host.querySelector('.sr-view select');
  const allButton = host.querySelector('.sr-all');
  const chips = host.querySelector('.sr-chips');
  let space = null, slug = '', reveal = 50;

  function centroid(poly) {
    let x = 0, y = 0;
    for (let i = 0; i < poly.length; i += 2) { x += poly[i]; y += poly[i + 1]; }
    return [x / (poly.length / 2), y / (poly.length / 2)];
  }
  const pathOf = poly => 'M' + poly.join(' ').replace(/(\d+) (\d+)/g, '$1,$2') + 'Z';
  const pathAll = spot => spot.polys.map(pathOf).join('');

  function build() {
    slug = chapter ? chapter.dataset.activeSpace : new URLSearchParams(location.search).get('space');
    space = spaces[slug] && spaces[slug].hotspots ? spaces[slug] : null;
    host.hidden = !space;
    if (!space) return;
    const W = space.width, H = space.height;
    host.querySelector('#space-room-title').textContent = `View our interactive ${space.short}.`;
    for (const photo of host.querySelectorAll('.sr-photo')) { photo.src = asset(space.image); photo.width = W; photo.height = H; }
    host.querySelector('.sr-camera > .sr-photo').alt = space.alt;
    host.querySelector('[data-tool="spec"]').href = asset(`spec.html?space=${slug}`);
    host.querySelector('[data-tool="source"]').href = space.source;
    for (const svg of [map, lines]) { svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); }
    map.innerHTML = space.hotspots.map(spot => `<a class="sr-hot" href="#" data-id="${spot.id}" aria-label="${esc(spot.label)} by ${esc(spot.maker)}: see products"><title>${esc(spot.label)} · ${esc(spot.maker)}</title><path d="${pathAll(spot)}"/></a>`).join('');
    lines.innerHTML = space.hotspots.map(spot => `<path data-id="${spot.id}" d="${pathAll(spot)}"/>`).join('');
    labelLayer.innerHTML = space.hotspots.map(spot => {
      const [x, y] = centroid(spot.polys[0]);
      return `<button type="button" class="sr-label" data-id="${spot.id}" tabindex="-1" style="--x:${(x / W * 100).toFixed(2)}%;--y:${(y / H * 100).toFixed(2)}%"><strong>${esc(spot.maker)}</strong><span>${esc(spot.label)}</span></button>`;
    }).join('');
    chips.innerHTML = space.hotspots.map(spot => `<button type="button" data-id="${spot.id}">${esc(spot.label)}</button>`).join('');
    select.replaceChildren(...space.views.map(view => new Option(view.name, view.id)));
    setView('overview');
    setReveal(60);
  }

  function setView(id) {
    const view = space.views.find(v => v.id === id) || space.views[0];
    select.value = view.id;
    const [x, y, w] = view.cam || [0, 0, 1];
    camera.style.transform = view.cam ? `scale(${1 / w}) translate(${-x * 100}%, ${-Math.min(y, 1 - w) * 100}%)` : '';
    camera.style.setProperty('--label-scale', w);
    room.toggleAttribute('data-zoomed', !!view.cam);
    updateLabels();
  }

  function setReveal(value) {
    reveal = Math.max(0, Math.min(100, value));
    room.style.setProperty('--reveal', reveal + '%');
    handle.setAttribute('aria-valuenow', Math.round(reveal));
    handle.setAttribute('aria-valuetext', `${Math.round(reveal)} percent spec view`);
    updateLabels();
  }
  // A label shows on the spec side of the handle, or everywhere with "Show all labels".
  function updateLabels() {
    const showAll = allButton.getAttribute('aria-pressed') === 'true';
    const box = room.getBoundingClientRect();
    for (const label of labelLayer.children) {
      const r = label.getBoundingClientRect();
      const x = box.width ? (r.left + r.width / 2 - box.left) / box.width * 100 : 0;
      label.toggleAttribute('data-shown', showAll || x < reveal);
    }
  }

  // Dragging anywhere on the room moves the handle; a tap on a piece opens it.
  let drag = null;
  room.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    drag = {x: event.clientX, moved: false, id: event.pointerId, onHandle: !!event.target.closest('.sr-handle')};
  });
  room.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.moved && Math.abs(event.clientX - drag.x) < 6) return;
    if (!drag.moved) { drag.moved = true; room.setPointerCapture(event.pointerId); room.toggleAttribute('data-dragging', true); }
    const box = room.getBoundingClientRect();
    setReveal((event.clientX - box.left) / box.width * 100);
  });
  const endDrag = () => { if (drag && drag.moved) room.removeAttribute('data-dragging'); setTimeout(() => { drag = null; }); };
  room.addEventListener('pointerup', endDrag);
  room.addEventListener('pointercancel', endDrag);
  room.addEventListener('click', event => {
    const target = event.target.closest('[data-id]');
    if (!target) return;
    event.preventDefault();
    if (drag && drag.moved) return;
    open(target.dataset.id, target);
  });
  handle.addEventListener('keydown', event => {
    const step = event.shiftKey ? 25 : 5;
    const moves = {ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step};
    if (event.key in moves) { event.preventDefault(); setReveal(reveal + moves[event.key]); }
    else if (event.key === 'Home') { event.preventDefault(); setReveal(0); }
    else if (event.key === 'End') { event.preventDefault(); setReveal(100); }
  });
  // Hovering a piece, label or chip lights its outline.
  function light(id, on) {
    for (const el of host.querySelectorAll(`[data-id="${id}"]`)) el.toggleAttribute('data-lit', on);
  }
  host.addEventListener('pointerover', event => { const t = event.target.closest('[data-id]'); if (t) light(t.dataset.id, true); });
  host.addEventListener('pointerout', event => { const t = event.target.closest('[data-id]'); if (t) light(t.dataset.id, false); });
  host.addEventListener('focusin', event => { const t = event.target.closest('[data-id]'); if (t) light(t.dataset.id, true); });
  host.addEventListener('focusout', event => { const t = event.target.closest('[data-id]'); if (t) light(t.dataset.id, false); });
  chips.addEventListener('click', event => { const t = event.target.closest('[data-id]'); if (t) open(t.dataset.id, t); });
  select.addEventListener('change', () => setView(select.value));
  allButton.addEventListener('click', () => {
    allButton.setAttribute('aria-pressed', String(allButton.getAttribute('aria-pressed') !== 'true'));
    allButton.textContent = allButton.getAttribute('aria-pressed') === 'true' ? 'Hide labels' : 'Show all labels';
    updateLabels();
  });
  host.querySelector('[data-tool="board"]').addEventListener('click', () => window.calBoard && window.calBoard.open());
  addEventListener('resize', updateLabels);

  // Product drawer.
  let opener = null;
  function card(id, spot) {
    const p = products[id];
    const inBoard = window.calBoard && window.calBoard.has(id, slug);
    return `<article class="sr-card">
      <div class="sr-card-photo" ${p.cutout ? 'data-cutout' : ''}><img src="${asset(p.img)}" alt="${esc(p.name)} by ${esc(p.maker)}" loading="lazy"></div>
      <div class="sr-card-body"><p>${esc(p.maker)} · ${esc(p.kind)}</p><h4>${esc(p.name)}</h4><p class="sr-card-text">${esc(p.text)}</p>
      <div class="sr-card-actions"><button type="button" class="sr-add" data-product="${id}" data-zone="${esc(spot.zone)}" ${inBoard ? 'data-added' : ''}>${inBoard ? 'Added ✓ (add another)' : 'Add to project board'}</button>
      ${p.cat ? `<a href="${site(p.cat)}">Configure in 3D catalogue →</a>` : ''}<a href="${p.url}" target="_blank" rel="noopener">Details ↗</a></div></div>
    </article>`;
  }
  function open(id, from) {
    const spot = space.hotspots.find(item => item.id === id);
    if (!spot) return;
    opener = from;
    const others = space.hotspots.filter(item => item.zone === spot.zone && item.id !== spot.id);
    drawer.innerHTML = `
      <div class="sr-drawer-head"><div><p>${esc(space.name)} · ${esc(spot.zone)}</p><h3 id="sr-drawer-title">${esc(spot.label)}</h3><p class="sr-drawer-maker">${esc(spot.maker)}${spot.products.length > 1 ? ` and partners · ${spot.products.length} options` : ''}</p></div><button type="button" class="sr-drawer-close">Close</button></div>
      <div class="sr-cards">${spot.products.map(pid => card(pid, spot)).join('')}</div>
      ${others.length ? `<div class="sr-drawer-more"><p>Also in ${esc(spot.zone)}</p>${others.map(o => `<button type="button" data-open="${o.id}">${esc(o.label)} · ${esc(o.maker)}</button>`).join('')}</div>` : ''}
      <div class="sr-drawer-foot"><a href="${asset(`spec.html?space=${slug}`)}">Full ${esc(space.name)} spec sheet</a><a class="sr-drawer-cta" href="https://cal-ergonomics.com/start-a-project/">Start a project ↗</a></div>`;
    if (!drawer.open) drawer.showModal();
    drawer.querySelector('.sr-drawer-close').focus();
  }
  drawer.addEventListener('click', event => {
    if (event.target === drawer || event.target.closest('.sr-drawer-close')) return drawer.close();
    const add = event.target.closest('.sr-add');
    if (add && window.calBoard) {
      window.calBoard.add(add.dataset.product, slug, add.dataset.zone);
      add.toggleAttribute('data-added', true);
      add.textContent = 'Added ✓ (add another)';
    }
    const next = event.target.closest('[data-open]');
    if (next) open(next.dataset.open, opener);
  });
  drawer.addEventListener('close', () => { if (opener && opener.focus) opener.focus({preventScroll: true}); });

  if (chapter) chapter.addEventListener('spacechange', build);
  build();
})();
