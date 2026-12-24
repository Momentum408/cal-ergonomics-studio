// Interactive room for every non-corporate space on the homepage, laid out
// like Corporate's tech office: drag the handle to reveal the product labels,
// and every piece in the photo is clickable. A click opens a drawer with the
// products for that piece, each one addable to the project board.
// On phones the labels become numbered markers that match the list below.
(() => {
  const spaces = window.calSpaces, products = window.calProducts;
  const chapter = document.getElementById('office-chapter');
  const host = document.getElementById('space-room');
  if (!spaces || !host) return;
  const base = new URL('.', document.currentScript.src);
  const root = new URL('../', base);
  const asset = path => new URL(path, base).href;
  const site = path => /^https?:/.test(path) ? path : new URL(path, root).href;
  // the scroll catalog page and product for a hotspot (its first product that the catalog carries)
  const catHref = spot => {
    const map = window.calSectionOf || {};
    // Sunline booths open the 3D booth catalog.
    if ((spot.products || []).includes('sun-booth')) return site('catalogue/index.html?category=booths');
    // Sunline Select cubicles open the 3D cubicle catalog (photos of every Select layout).
    if ((spot.products || []).includes('sunline-select')) return site('catalogue/index.html?category=cubicles#select-1200');
    const pid = (spot.products || []).find(p => map[p]);
    return pid ? site(`products/sections/${map[pid][0]}/index.html#${map[pid][1]}`) : '';
  };
  const esc = text => String(text).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const compact = matchMedia('(max-width: 700px)');
  const coarse = matchMedia('(pointer: coarse)');

  host.innerHTML = `
    <h2 id="space-room-title">Explore the furniture in this room.</h2>
    <div class="sr-guide">
      <p id="sr-hint"></p>
      <button type="button" class="sr-all" aria-pressed="false">Show all labels</button>
    </div>
    <div class="sr-room" style="--reveal:50%">
      <div class="sr-camera">
        <img class="sr-photo" alt="" draggable="false" decoding="async">
        <img class="sr-occupied" alt="" draggable="false" decoding="async" hidden>
        <video class="sr-occupied sr-people-loop" muted loop playsinline preload="none" disablepictureinpicture aria-hidden="true" hidden></video>
        <svg class="sr-lines" aria-hidden="true"></svg>
        <svg class="sr-map" role="group" aria-label="Furniture in this room" aria-describedby="sr-hint"></svg>
        <div class="sr-labels"></div>
      </div>
      <div class="sr-handle" tabindex="0" role="slider" aria-label="Reveal the product labels" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><svg width="30" height="20" viewBox="0 0 30 20" fill="none" aria-hidden="true"><path d="M10 4 4 10l6 6M20 4l6 6-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="sr-handle-tip" aria-hidden="true">Drag</span></div>
    </div>
    <p class="sr-note">Illustrated room showing typical applications. Exact models, finishes and ratings are confirmed with your Cal Ergonomics rep.</p>
    <div class="sr-tools">
      <a class="sr-tool" data-tool="spec" href="#"><b>Selection schedule</b><span>Review furniture options by zone and manufacturer. Print or save a preliminary schedule.</span><em>View selection schedule →</em></a>
      <button type="button" class="sr-tool" data-tool="board"><b>Project board</b><span>Shortlist products, add quantities and notes, and share your selection with your rep.</span><em>Open project board →</em></button>
      <a class="sr-tool" data-tool="source" href="#" target="_blank" rel="noopener"><b class="sr-guide-title">Space guide</b><span class="sr-guide-text">Planning notes and product applications for this kind of space.</span><em>Read the guide ↗</em></a>
    </div>
    <p class="sr-proof"><b>Supporting furniture projects since 1988.</b> From our Cupertino showroom, we help dealers and designers compare products, coordinate finishes and confirm specifications with each manufacturer. <a href="https://cal-ergonomics.com/start-a-project/">Request pricing &amp; specification help ↗</a></p>`;
  const drawer = document.createElement('dialog');
  drawer.className = 'sr-drawer';
  drawer.setAttribute('aria-labelledby', 'sr-drawer-title');
  document.body.append(drawer);

  const room = host.querySelector('.sr-room');
  const map = host.querySelector('.sr-map');
  const lines = host.querySelector('.sr-lines');
  const labelLayer = host.querySelector('.sr-labels');
  const handle = host.querySelector('.sr-handle');
  const allButton = host.querySelector('.sr-all');
  let space = null, slug = '', reveal = 50;

  function centroid(poly) {
    let x = 0, y = 0;
    for (let i = 0; i < poly.length; i += 2) { x += poly[i]; y += poly[i + 1]; }
    return [x / (poly.length / 2), y / (poly.length / 2)];
  }
  function bounds(poly) {
    const xs = poly.filter((_, i) => i % 2 === 0), ys = poly.filter((_, i) => i % 2);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  // The label sits over the biggest outline of a piece.
  const mainPoly = spot => spot.polys.reduce((a, b) => { const A = bounds(a), B = bounds(b); return (B[2] - B[0]) * (B[3] - B[1]) > (A[2] - A[0]) * (A[3] - A[1]) ? b : a; });
  const straight = poly => 'M' + poly.join(' ').replace(/(\d+) (\d+)/g, '$1,$2') + 'Z';
  // Closed Catmull-Rom curve through the traced points, for chairs and other
  // rounded pieces; boxes (8 numbers or fewer) stay straight.
  function curved(poly) {
    const pts = [];
    for (let i = 0; i < poly.length; i += 2) pts.push([poly[i], poly[i + 1]]);
    const n = pts.length, k = 0.08, f = v => v.toFixed(1);
    let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += `C${f(p1[0] + (p2[0] - p0[0]) * k)},${f(p1[1] + (p2[1] - p0[1]) * k)} ${f(p2[0] - (p3[0] - p1[0]) * k)},${f(p2[1] - (p3[1] - p1[1]) * k)} ${f(p2[0])},${f(p2[1])}`;
    }
    return d + 'Z';
  }
  let curve = false;
  const pathOf = poly => curve && poly.length > 8 ? curved(poly) : straight(poly);
  const pathAll = spot => { curve = !!spot.smooth; return spot.polys.map(pathOf).join(''); };

  function hint() {
    host.querySelector('#sr-hint').textContent = showingAll()
      ? (compact.matches ? 'Tap a number to compare products.' : 'Select a labelled piece to compare products and save options to your project board.')
      : compact.matches
      ? (space?.occupied ? 'Drag right to reveal products. Tap a number for details.' : 'Tap a number for details, or swipe the photo to reveal them.')
      : `${coarse.matches ? 'Swipe' : 'Drag the handle'} to ${space?.occupied ? 'clear the room and ' : ''}reveal product labels. Select any piece to compare options and save it to your project board.`;
  }

  function build() {
    slug = chapter ? chapter.dataset.activeSpace : new URLSearchParams(location.search).get('space');
    space = spaces[slug] && spaces[slug].hotspots ? spaces[slug] : null;
    host.hidden = !space;
    if (!space) return;
    const W = space.width, H = space.height;
    host.querySelector('#space-room-title').textContent = `Explore the furniture in this ${space.short}.`;
    hint();
    const photo = host.querySelector('.sr-photo');
    photo.src = asset(space.image); photo.width = W; photo.height = H; photo.alt = space.alt;
    // Like Corporate: the right of the handle shows the room in use; dragging
    // reveals the same room empty, with every piece labelled and clickable.
    const occupied = host.querySelector('.sr-occupied');
    occupied.hidden = !space.occupied;
    if (space.occupied) { occupied.src = asset(space.occupied); occupied.width = W; occupied.height = H; }
    // The people move a little: a short locked-camera loop over the same still (poster), paused off screen.
    const loop = host.querySelector('.sr-people-loop');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    loop.pause(); loop.hidden = true; loop.removeAttribute('src');
    if (space.occupied && space.occupiedVideo && !still) {
      loop.poster = asset(space.occupied); loop.width = W; loop.height = H;
      loop.src = asset(space.occupiedVideo); loop.hidden = false;
      if (!loop._io) {
        loop._io = new IntersectionObserver(([e]) => {
          if (e.isIntersecting && !document.hidden) loop.play().catch(() => {}); else loop.pause();
        }, { threshold: .15 });
        loop._io.observe(room);
        document.addEventListener('visibilitychange', () => { if (document.hidden) loop.pause(); });
      }
      if (room.getBoundingClientRect().top < innerHeight) loop.play().catch(() => {});
    }
    room.style.aspectRatio = `${W} / ${H}`;
    host.querySelector('[data-tool="spec"]').href = asset(`spec.html?space=${slug}`);
    host.querySelector('[data-tool="source"]').href = space.source;
    host.querySelector('.sr-guide-title').textContent = `${space.name.split(/ [&/]/)[0].replace(/ spaces$/, '')} space guide`;
    if (space.guide) host.querySelector('.sr-guide-text').textContent = space.guide;
    for (const svg of [map, lines]) { svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('preserveAspectRatio', 'none'); }
    map.innerHTML = space.hotspots.map(spot => `<a class="sr-hot" href="${catHref(spot) || '#'}" data-id="${spot.id}" aria-label="${esc(spot.label)} by ${esc(spot.maker)}: open in the product catalog"><title>${esc(spot.label)} · ${esc(spot.maker)}</title><path d="${pathAll(spot)}"/></a>`).join('');
    lines.innerHTML = space.hotspots.map(spot => `<path data-id="${spot.id}" d="${pathAll(spot)}"/>`).join('');
    labelLayer.innerHTML = space.hotspots.map((spot, i) =>
      `<button type="button" class="sr-label" data-id="${spot.id}" tabindex="-1"><i>${i + 1}</i><strong>${esc(spot.maker)}</strong><span>${esc(spot.label)}</span></button>`).join('');
    setAll(false);
    setReveal(50);  // Artur: sliders start in the middle of the photo
    requestAnimationFrame(spreadLabels);
  }

  // Desktop labels sit just above their piece, so they don't cover it; phone
  // markers sit on the piece. Where two would overlap, push one along until
  // they clear.
  function spreadLabels() {
    if (!space) return;
    const box = room.getBoundingClientRect();
    if (!box.width) return;
    const sx = box.width / space.width, sy = box.height / space.height;
    const items = [...labelLayer.children].map(label => {
      const spot = space.hotspots.find(s => s.id === label.dataset.id);
      const poly = mainPoly(spot);
      const [x, y] = centroid(poly), [, top] = bounds(poly);
      const tap = compact.matches ? 40 : 0;
      const w = Math.max(label.offsetWidth, tap), h = Math.max(label.offsetHeight, tap);
      const cy = compact.matches ? y * sy : top * sy - label.offsetHeight / 2 - (spot.leader ? 30 : 6);
      const lx = compact.matches ? 0 : (spot.lx || 0) * sx;
      if (spot.pm && compact.matches) return {label, spot, cx: spot.pm[0] * sx, cy: spot.pm[1] * sy, w, h, hx: spot.pm[0] * sx, hy: spot.pm[1] * sy, ax: spot.pm[0] * sx, ay: spot.pm[1] * sy, lh: label.offsetHeight};
      if (spot.at && !compact.matches) return {label, spot, cx: spot.at[0] * sx, cy: spot.at[1] * sy, w, h, hx: x * sx, hy: y * sy, ax: x * sx, ay: y * sy, lh: label.offsetHeight};
      return {label, spot, cx: x * sx + lx, cy, w, h, hx: x * sx, hy: cy, ax: x * sx, ay: compact.matches ? y * sy : top * sy, lh: label.offsetHeight};
    }).sort((a, b) => a.cy - b.cy);
    const placed = [];
    const clash = item => placed.find(o => Math.abs(o.cx - item.cx) < (o.w + item.w) / 2 + 4 && Math.abs(o.cy - item.cy) < (o.h + item.h) / 2 + 3);
    const fit = item => {
      item.cx = Math.max(item.w / 2 + 2, Math.min(box.width - item.w / 2 - 2, item.cx));
      item.cy = Math.max(item.h / 2 + 2, Math.min(box.height - item.h / 2 - 2, item.cy));
    };
    for (const item of items) {
      fit(item);
      const home = {x: item.cx, y: item.cy};
      search: for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) {
        item.cx = home.x; item.cy = home.y; fit(item);
        for (let tries = 0, hit; (hit = clash(item)) && tries < 12; tries++) {
          if (dy) item.cy = hit.cy + dy * ((hit.h + item.h) / 2 + 3);
          else item.cx = hit.cx + dx * ((hit.w + item.w) / 2 + 4);
          fit(item);
        }
        if (!clash(item)) break search;
      }
      item.label.style.setProperty('--x', (item.cx / box.width * 100).toFixed(2) + '%');
      item.label.style.setProperty('--y', (item.cy / box.height * 100).toFixed(2) + '%');
      placed.push(item);
    }
    // A short leader joins a label to its piece when it had to move, or when
    // the piece is small and far back (spot.leader).
    lines.querySelectorAll('.sr-leader').forEach(el => el.remove());
    for (const item of placed) {
      const moved = Math.hypot(item.cx - item.hx, item.cy - item.hy) > (compact.matches ? 14 : 10);
      if (!moved && !item.spot.leader) continue;
      const below = item.ay > item.cy;
      const ey = compact.matches ? item.cy : item.cy + (below ? 1 : -1) * item.lh / 2;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('class', 'sr-leader'); line.dataset.id = item.spot.id;
      line.setAttribute('x1', (item.cx / sx).toFixed(1)); line.setAttribute('y1', (ey / sy).toFixed(1));
      line.setAttribute('x2', (item.ax / sx).toFixed(1)); line.setAttribute('y2', (item.ay / sy).toFixed(1));
      lines.append(line);
      if (!compact.matches) {
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('class', 'sr-leader'); dot.dataset.id = item.spot.id;
        dot.setAttribute('cx', (item.ax / sx).toFixed(1)); dot.setAttribute('cy', (item.ay / sy).toFixed(1)); dot.setAttribute('r', (2.5 / sx).toFixed(1));
        lines.append(dot);
      }
    }
    updateLabels();
  }

  function setReveal(value) {
    reveal = Math.max(0, Math.min(100, value));
    room.style.setProperty('--reveal', reveal + '%');
    handle.setAttribute('aria-valuenow', Math.round(reveal));
    handle.setAttribute('aria-valuetext', `Labels shown on ${Math.round(reveal)} percent of the photo`);
    updateLabels();
  }
  const showingAll = () => allButton.getAttribute('aria-pressed') === 'true';
  function setAll(on) {
    allButton.setAttribute('aria-pressed', String(on));
    allButton.textContent = on ? 'Back to slider' : (compact.matches ? `Show all ${space ? space.hotspots.length : ''}`.trim() : 'Show all labels');
    room.toggleAttribute('data-all', on);
    hint();
    updateLabels();
  }
  // A label shows left of the handle, or everywhere with "Show all labels".
  function updateLabels() {
    const box = room.getBoundingClientRect();
    for (const label of labelLayer.children) {
      const r = label.getBoundingClientRect();
      const x = box.width ? (r.left + r.width / 2 - box.left) / box.width * 100 : 0;
      label.toggleAttribute('data-shown', showingAll() || x < reveal);
      label.toggleAttribute('data-under-handle', compact.matches && !showingAll() && Math.abs(x - reveal) * box.width / 100 < 32);
    }
  }

  // Dragging anywhere on the room moves the handle; a tap on a piece opens it.
  let drag = null;
  const touched = () => room.setAttribute('data-touched', '');
  room.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    drag = {x: event.clientX, moved: false, id: event.pointerId};
  });
  room.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.moved && Math.abs(event.clientX - drag.x) < 6) return;
    if (!drag.moved) {
      drag.moved = true; touched();
      if (showingAll()) setAll(false);
      room.setPointerCapture(event.pointerId); room.toggleAttribute('data-dragging', true);
    }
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
    if (event.key in moves) { event.preventDefault(); touched(); setReveal(reveal + moves[event.key]); }
    else if (event.key === 'Home') { event.preventDefault(); setReveal(0); }
    else if (event.key === 'End') { event.preventDefault(); setReveal(100); }
  });
  // Hovering a piece, label or link lights its outline everywhere.
  function light(id, on) {
    for (const el of host.querySelectorAll(`[data-id="${id}"]`)) el.toggleAttribute('data-lit', on);
  }
  host.addEventListener('pointerover', event => { const t = event.target.closest('[data-id]'); if (t) light(t.dataset.id, true); });
  host.addEventListener('pointerout', event => { const t = event.target.closest('[data-id]'); if (t) light(t.dataset.id, false); });
  host.addEventListener('focusin', event => { const t = event.target.closest('[data-id]'); if (t) light(t.dataset.id, true); });
  host.addEventListener('focusout', event => { const t = event.target.closest('[data-id]'); if (t) light(t.dataset.id, false); });
  allButton.addEventListener('click', () => { touched(); setAll(!showingAll()); });
  host.querySelector('[data-tool="board"]').addEventListener('click', () => window.calBoard && window.calBoard.open());
  // Phones: the floating board button docks into the Project board card while
  // the catalogue and tools are on screen, so it never covers a product row.
  const boardCount = () => {
    const n = window.calBoard ? window.calBoard.items.reduce((sum, item) => sum + (+item.qty || 1), 0) : 0;
    host.querySelector('[data-tool="board"] em').textContent = n ? `Open project board · ${n} →` : 'Open project board →';
  };
  if (window.calBoard) { window.calBoard.onChange(boardCount); boardCount(); }
  const docked = new Set();
  const dock = new IntersectionObserver(entries => {
    for (const e of entries) e.isIntersecting ? docked.add(e.target) : docked.delete(e.target);
    document.body.toggleAttribute('data-board-dock', docked.size > 0);
  });
  host.querySelectorAll('.sr-tools,.sr-proof,.sr-note').forEach(el => dock.observe(el));
  addEventListener('resize', spreadLabels);
  compact.addEventListener('change', () => { hint(); requestAnimationFrame(spreadLabels); });

  // A caption link in the film above points at one piece: show it lit.
  document.addEventListener('space-spot', event => {
    if (!space) return;
    const id = event.detail;
    setReveal(100);
    light(id, true);
    room.setAttribute('data-focus', id);
    setTimeout(() => { light(id, false); room.removeAttribute('data-focus'); }, 2600);
  });

  // Product drawer.
  let opener = null, dSpace = null, dSlug = '';
  function card(id, spot) {
    const p = products[id];
    const inBoard = window.calBoard && window.calBoard.has(id, dSlug);
    return `<article class="sr-card">
      <div class="sr-card-photo" ${p.cutout ? 'data-cutout' : ''}><img src="${asset(p.img)}" alt="${esc(p.name)} by ${esc(p.maker)}" loading="lazy"></div>
      <div class="sr-card-body"><p>${esc(p.maker)} · ${esc(p.kind)}</p><h4>${esc(p.name)}</h4>${p.use ? `<dl class="sr-facts"><div><dt>Application</dt><dd>${esc(p.use)}</dd></div><div><dt>Consider when</dt><dd>${esc(p.when)}</dd></div></dl>` : `<p class="sr-card-text">${esc(p.text)}</p>`}
      <div class="sr-card-actions"><button type="button" class="sr-add" data-product="${id}" data-zone="${esc(spot.zone)}" ${inBoard ? 'data-added' : ''}>${inBoard ? 'Added ✓ (add another)' : 'Add to project board'}</button>
      ${p.cat ? `<a href="${site(p.cat)}">Configure in 3D →</a>` : ''}<a class="sr-maker-link" href="${p.url}" target="_blank" rel="noopener">Manufacturer details ↗</a></div></div>
    </article>`;
  }
  function open(id, from, key) {
    dSpace = key ? window.calSpaces[key] : space; dSlug = key || slug;
    const space_ = dSpace;
    const spot = space_.groups.find(item => item.id === id);
    if (!spot) return;
    // every piece in the room opens its product in the scrollable product catalog
    const target = catHref(spot);
    if (target) { location.href = target; return; }
    opener = from;
    const makers = [...new Set(spot.products.map(pid => products[pid].maker))];
    const others = space_.groups.filter(item => item.zone === spot.zone && item.id !== spot.id);
    drawer.innerHTML = `
      <div class="sr-drawer-head"><div><p>${esc(space_.name)} · ${esc(spot.zone)}</p><h3 id="sr-drawer-title">${esc(spot.label)}</h3><p class="sr-drawer-maker">${esc(makers.join(' · '))} · ${spot.products.length > 1 ? `${spot.products.length} options to compare` : '1 product'}${spot.related ? ` · ${spot.related.products.length} related` : ''}</p></div><button type="button" class="sr-drawer-close">Close</button></div>
      <p class="sr-drawer-note">${esc(space_.drawerNote || 'Confirm configuration, finishes, warranty and lead time for your selection with your Cal Ergonomics rep.')}</p>
      <div class="sr-cards">${spot.products.map(pid => card(pid, spot)).join('')}</div>
      ${spot.related ? `<div class="sr-related"><p>${esc(spot.related.title)}</p><div class="sr-cards">${spot.related.products.map(pid => card(pid, spot)).join('')}</div></div>` : ''}
      ${others.length ? `<div class="sr-drawer-more"><p>Also in ${esc(spot.zone)}</p>${others.map(o => `<button type="button" data-open="${o.id}">${esc(o.label)} · ${esc(o.maker)}</button>`).join('')}</div>` : ''}
      <div class="sr-drawer-foot"><a href="${asset(`spec.html?space=${dSlug}`)}" aria-label="${esc(space_.name)} selection schedule"><span class="sr-long">${esc(space_.name)} </span>Selection schedule</a><a class="sr-drawer-cta" href="https://cal-ergonomics.com/start-a-project/" aria-label="Request pricing and specification help">Request pricing<span class="sr-long"> &amp; spec help</span> ↗</a></div>`;
    if (!drawer.open) drawer.showModal();
    drawer.querySelector('.sr-drawer-close').focus();
  }
  drawer.addEventListener('click', event => {
    if (event.target === drawer || event.target.closest('.sr-drawer-close')) return drawer.close();
    const add = event.target.closest('.sr-add');
    if (add && window.calBoard) {
      window.calBoard.add(add.dataset.product, dSlug, add.dataset.zone);
      add.toggleAttribute('data-added', true);
      add.textContent = 'Added ✓ (add another)';
    }
    const next = event.target.closest('[data-open]');
    if (next) open(next.dataset.open, opener, dSlug);
  });
  // Other rooms on the page (the Corporate office) open the same drawer.
  window.calOpenDrawer = (key, id, from) => open(id, from, key);
  drawer.addEventListener('close', () => { if (opener && opener.focus) opener.focus({preventScroll: true}); });

  if (chapter) chapter.addEventListener('spacechange', build);
  build();
})();
