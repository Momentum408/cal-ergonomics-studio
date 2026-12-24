// Family page behaviour: unit toggle, project board buttons and the OM spec builder.
(() => {
  let builderReady = false;
  const main = document.querySelector('main.pp');
  if (!main) return;
  const familyId = main.dataset.family;
  const board = () => window.calBoard;
  const say = (el, msg) => { if (el) { el.textContent = msg; setTimeout(() => { if (el.textContent === msg) el.textContent = ''; }, 4000); } };

  // ---- units: inches <-> centimetres on every [data-dim]
  const inchRe = /(\d+(?:\.\d+)?)(\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(″|"|”|in\b|inches)/g;
  const toCm = text => text.replace(inchRe, (m, a, range, b) => {
    const c = v => (Math.round(parseFloat(v) * 2.54 * 10) / 10).toString();
    return range ? `${c(a)}–${c(b)} cm` : `${c(a)} cm`;
  });
  const lbRe = /(\d+(?:\.\d+)?)\s*(lbs?|pounds)\b/g;
  const toKg = text => text.replace(lbRe, (m, a) => `${Math.round(parseFloat(a) * 0.4536)} kg`);
  function setUnit(unit) {
    document.querySelectorAll('[data-dim]').forEach(el => {
      const raw = el.dataset.dim;
      el.textContent = unit === 'cm' ? toKg(toCm(raw)) : raw;
    });
    document.querySelectorAll('[data-unit]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.unit === unit)));
    try { localStorage.setItem('cal-units', unit); } catch {}
  }
  document.addEventListener('click', e => {
    const u = e.target.closest('[data-unit]');
    if (u) setUnit(u.dataset.unit);
  });
  try { if (localStorage.getItem('cal-units') === 'cm') setUnit('cm'); } catch {}

  // ---- quote requests carry the exact model (and builder spec) the visitor picked
  const quoteBase = document.querySelector('[data-quote]')?.getAttribute('href') || '';
  function setQuote(code, spec, qty) {
    if (!quoteBase) return;
    const subj = decodeURIComponent((quoteBase.match(/subject=([^&]*)/) || [, ''])[1]);
    const label = [...(document.querySelector('[data-model-select]')?.options || [])].find(o => o.value === code)?.textContent || code || '';
    const page = location.href.split('#')[0].split('?')[0] + (code ? '?m=' + encodeURIComponent(code) : '');
    const body = ['Hello Cal Ergonomics,', '', 'Please send a quote for:', subj.replace(/^Quote request: /, '') + (label ? ` · model ${label}` : ''),
      spec ? `Specification: ${spec}` : '', `Quantity: ${qty || 1}`, `Product page: ${page}`, '', 'Project / location:', 'Timeline:', '', 'Thank you'].filter((l, i, a) => l || a[i - 1] !== '').join('\n');
    const href = `mailto:support@omcal.com?subject=${encodeURIComponent(subj + (code ? ' ' + code : ''))}&body=${encodeURIComponent(body)}`;
    document.querySelectorAll('[data-quote]').forEach(a => a.setAttribute('href', href));
  }
  window.calSetQuote = setQuote;

  // ---- add to board (plain family or a named model)
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-add]');
    if (!b || !board()) return;
    // the model picked on the page (select, chip or card) travels with the line, so OM5 and OM5-EX stay separate lines
    const model = b.dataset.model || document.querySelector('[data-model-select]')?.value;
    if (model && board().addConfigured) {
      const name = document.querySelector('#pp-title')?.textContent.trim() || '';
      const label = [...(document.querySelector('[data-model-select]')?.options || [])].find(o => o.value === model)?.textContent || model;
      const chip = [...document.querySelectorAll('[data-model-chip]')].find(x => x.dataset.modelChip === model);
      const img = chip?.dataset.full ? new URL(chip.dataset.full, location.href).pathname : undefined;
      board().addConfigured(b.dataset.add, '', '', 1, {spec: model, title: `${name} ${model}`.trim(), head: label, opts: [['Model', label]], unit: null, img,
        pv: 'Model selected on the product page; your Cal rep confirms options and price', at: window.calCatalog?.sourced, link: location.href.split('#')[0].split('?')[0] + '?m=' + encodeURIComponent(model)});
    } else {
      board().add(b.dataset.add, '', model || '');
    }
  });

  // ---- product stage: thumbnails, hover zoom box, full-screen viewer, 3D, model chips
  const stage = document.querySelector('[data-stage]');
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const thumbs = stage ? [...stage.querySelectorAll('.thumb')] : [];
  const mainBtn = stage?.querySelector('.stage-view');
  const mainImg = stage?.querySelector('.stage-img');
  const caption = stage?.querySelector('[data-caption]');
  const pane = stage?.querySelector('.zoom-pane');
  const lens = stage?.querySelector('.zoom-lens');
  let current = thumbs[0] || null;
  const groupOf = () => stage?.dataset.group || 'product';
  const inGroup = g => thumbs.filter(t => t.dataset.group === g);
  function show(t) {
    if (!t || !mainImg) return;
    current = t;
    const full = t.dataset.full, w = +t.dataset.w;
    // same sharpness as full screen: let the browser pick 800 / full / zoom file for the stage's real pixel width
    const set = [];
    if (w > 840) set.push(full.replace(/\.webp$/, '-800.webp') + ' 800w');
    set.push(full + ' ' + w + 'w');
    if (t.dataset.zoom && +t.dataset.zw > w) set.push(t.dataset.zoom + ' ' + t.dataset.zw + 'w');
    mainImg.srcset = set.join(', ');
    mainImg.sizes = '(max-width:900px) 92vw, 52vw';
    mainImg.src = full;
    mainImg.width = w; mainImg.height = +t.dataset.h;
    mainImg.alt = t.dataset.label;
    mainBtn.className = 'stage-view ' + t.dataset.kind;
    if (caption) caption.textContent = t.dataset.label;
    thumbs.forEach(x => x.setAttribute('aria-current', String(x === t)));
  }
  function setGroup(g) {
    if (!stage) return;
    stage.dataset.group = g;
    stage.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === g)));
    show(inGroup(g)[0]);
  }
  if (stage) {
    if (current) thumbs.forEach(x => x.setAttribute('aria-current', String(x === current)));
    stage.addEventListener('click', e => {
      const t = e.target.closest('.thumb');
      if (t) show(t);
      const tab = e.target.closest('[data-tab]');
      if (tab) setGroup(tab.dataset.tab);
    });
    stage.querySelector('[role=tablist]')?.addEventListener('keydown', e => {
      if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const tabs = [...stage.querySelectorAll('[data-tab]')];
      const i = tabs.findIndex(b => b.getAttribute('aria-selected') === 'true');
      const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); setGroup(n.dataset.tab);
    });
    // hover zoom box (desktop): a lens on the photo, the magnified area in a box beside it
    if (fine && pane && lens) {
      const Z = 2.6;
      mainBtn.addEventListener('pointerenter', () => {
        if (!current) return;
        pane.style.backgroundImage = `url("${current.dataset.zoom || current.dataset.full}")`;
        stage.dataset.zooming = '';
      });
      mainBtn.addEventListener('pointerleave', () => { delete stage.dataset.zooming; });
      mainBtn.addEventListener('pointermove', e => {
        const r = mainImg.getBoundingClientRect();
        const ar = (+current?.dataset.w || 1) / (+current?.dataset.h || 1);
        // the image is letterboxed inside its box (object-fit: contain)
        let iw = r.width, ih = r.width / ar;
        if (ih > r.height) { ih = r.height; iw = ih * ar; }
        const ox = r.left + (r.width - iw) / 2, oy = r.top + (r.height - ih) / 2;
        const x = Math.min(1, Math.max(0, (e.clientX - ox) / iw)), y = Math.min(1, Math.max(0, (e.clientY - oy) / ih));
        const pw = pane.clientWidth, ph = pane.clientHeight;
        const bw = iw * Z, bh = ih * Z;
        pane.style.backgroundSize = `${bw}px ${bh}px`;
        pane.style.backgroundPosition = `${-(x * bw - pw / 2)}px ${-(y * bh - ph / 2)}px`;
        lens.style.width = `${pw / Z}px`; lens.style.height = `${ph / Z}px`;
        const br = mainBtn.getBoundingClientRect();
        lens.style.transform = `translate(${ox - br.left + x * iw - pw / Z / 2}px, ${oy - br.top + y * ih - ph / Z / 2}px)`;
      });
    }
  }
  // model chips swap the photo and carry the model to Add to board
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-model-chip]');
    if (!c) return;
    document.querySelectorAll('[data-model-chip]').forEach(x => x.setAttribute('aria-pressed', String(x === c)));
    const t = thumbs.find(x => x.dataset.full === c.dataset.full);
    if (t) { setGroup(t.dataset.group); show(t); }
    const code = c.dataset.modelChip;
    window.calMarkPick?.(code);
    window.calTrack?.('model_select', {product_id: location.pathname.split('/').slice(-2, -1)[0], model: code});
    document.querySelectorAll('.hero-actions [data-add], .sticky-buy [data-add]').forEach(b => { b.dataset.model = code; });
    setQuote(code);
    const sm = document.querySelector('[data-sticky-model]');
    const cn = document.querySelector('[data-cfg-name]');
    if (sm) { const o = [...(document.querySelector('[data-model-select]')?.options || [])].find(x => x.value === code); sm.textContent = 'Selected: ' + (o ? o.textContent : code); if (cn) cn.setAttribute('aria-label', 'Configure ' + sm.textContent.replace(/^Selected: /, '')); }
  });

  // model selector drives the (hidden) chips; section jump menu on phones
  document.addEventListener('change', e => {
    const sel = e.target.closest('[data-model-select]');
    if (sel) { const c = [...document.querySelectorAll('[data-model-chip]')].find(x => x.dataset.modelChip === sel.value); if (c) c.click(); }
    const j = e.target.closest('[data-jump]');
    if (j) { const t = document.querySelector(j.value); if (t) { t.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); t.setAttribute('tabindex', '-1'); t.focus({preventScroll: true}); } }
  });
  // close the More menu on outside click or Escape
  document.addEventListener('click', e => { document.querySelectorAll('.more-menu[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.more-menu[open]').forEach(d => { d.open = false; d.querySelector('summary').focus(); }); });

  document.addEventListener('click', e => {
    const mm = e.target.closest('[data-models-more]');
    if (mm) { mm.previousElementSibling.classList.add('all'); mm.remove(); }
  });
  document.addEventListener('click', e => {
    const m = e.target.closest('[data-sw-more]');
    if (!m) return;
    m.previousElementSibling.querySelectorAll('.sw-x').forEach(li => li.classList.remove('sw-x'));
    m.remove();
  });

  // full-screen viewer: arrows, swipe, click or Zoom to magnify and drag
  const lb = document.querySelector('[data-lightbox-dialog]');
  if (lb && thumbs.length) {
    const img = lb.querySelector('[data-lb-img]'), frame = lb.querySelector('[data-lb-frame]');
    const count = lb.querySelector('[data-lb-count]'), cap = lb.querySelector('[data-lb-caption]'), zb = lb.querySelector('[data-lb-zoom]');
    let list = [], idx = 0, zoom = false, px = 0.5, py = 0.5;
    const paint = () => {
      const t = list[idx];
      img.src = t.dataset.zoom || t.dataset.full; img.alt = t.dataset.label;
      count.textContent = `${idx + 1} / ${list.length} · ${{setting: 'In a setting', swatch: 'Swatch'}[t.dataset.group] || 'Product'}`;
      cap.textContent = t.dataset.label;
      setZoom(false);
    };
    const setZoom = z => {
      zoom = z; zb.setAttribute('aria-pressed', String(z)); frame.toggleAttribute('data-zoomed', z);
      img.style.transformOrigin = `${px * 100}% ${py * 100}%`;
    };
    const open = (t) => {
      list = inGroup(t.dataset.group); idx = Math.max(0, list.indexOf(t));
      paint(); lb.showModal();
    };
    const step = d => { idx = (idx + d + list.length) % list.length; paint(); };
    document.addEventListener('click', e => {
      if (e.target.closest('[data-lightbox]')) { e.preventDefault(); open(current || thumbs[0]); }
      const sw = e.target.closest('[data-swatch]');
      if (sw) {
        const all = [...document.querySelectorAll('[data-swatch]')];
        all.forEach(b => { b.dataset.group = 'swatch'; b.dataset.full = b.dataset.photo || b.querySelector('img').getAttribute('src'); b.dataset.label = b.dataset.swatch; });
        list = all; idx = all.indexOf(sw); paint(); lb.showModal(); return;
      }
      const g = e.target.closest('[data-open-setting]');
      if (g) { const t = inGroup('setting')[+g.dataset.openSetting]; if (t) open(t); }
    });
    lb.querySelector('[data-lb-prev]').addEventListener('click', () => step(-1));
    lb.querySelector('[data-lb-next]').addEventListener('click', () => step(1));
    lb.querySelector('[data-lb-close]').addEventListener('click', () => lb.close());
    zb.addEventListener('click', () => setZoom(!zoom));
    frame.addEventListener('click', e => {
      const r = img.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height;
      setZoom(!zoom);
    });
    frame.addEventListener('pointermove', e => {
      if (!zoom || e.pointerType !== 'mouse') return;
      const r = frame.getBoundingClientRect();
      px = (e.clientX - r.left) / r.width; py = (e.clientY - r.top) / r.height;
      img.style.transformOrigin = `${px * 100}% ${py * 100}%`;
    });
    lb.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    });
    let sx = null;
    frame.addEventListener('touchstart', e => { sx = e.touches.length === 1 && !zoom ? e.touches[0].clientX : null; }, {passive: true});
    frame.addEventListener('touchend', e => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
      sx = null;
    });
  }

  // 3D: model-viewer is loaded only when someone asks for it; geometry comes from the maker's CAD per model
  const v3d = document.querySelector('[data-3d-dialog]');
  const sel3d = v3d?.querySelector('[data-3d-select]');
  let mvLoading = null;
  function load3d(src) {
    const frame = v3d.querySelector('[data-3d-frame]');
    let mv = frame.querySelector('model-viewer');
    if (!mv) {
      frame.innerHTML = `<model-viewer alt="${document.querySelector('h1')?.textContent || ''} 3D model" camera-controls touch-action="pan-y" shadow-intensity="0.9" shadow-softness="0.8" exposure="1.05" environment-image="neutral" camera-orbit="-30deg 78deg auto" interaction-prompt="auto" ar ar-modes="webxr scene-viewer quick-look" ar-scale="fixed"${reduce ? '' : ' auto-rotate auto-rotate-delay="2500" rotation-per-second="18deg"'}><button slot="ar-button" class="btn ar-btn">View in your space</button><div slot="progress-bar" class="v3d-progress"></div></model-viewer><p class="v3d-loading">Loading the 3D model…</p>`;
      mv = frame.querySelector('model-viewer');
      mv.addEventListener('load', () => frame.querySelector('.v3d-loading')?.setAttribute('hidden', ''));
      mv.addEventListener('error', () => { const l = frame.querySelector('.v3d-loading'); if (l) { l.hidden = false; l.textContent = 'This 3D model could not load.'; } });
      self.ModelViewerElement = Object.assign(self.ModelViewerElement || {}, {meshoptDecoderLocation: '../vendor/meshopt-ready.js'});
      mvLoading = mvLoading || new Promise((res, rej) => { const sc = document.createElement('script'); sc.type = 'module'; sc.src = '../vendor/model-viewer.min.js'; sc.onload = res; sc.onerror = rej; document.head.append(sc); });
      mvLoading.catch(() => { frame.innerHTML = '<p class="v3d-loading">The 3D viewer could not load on this connection.</p>'; });
    }
    frame.querySelector('.v3d-loading')?.removeAttribute('hidden');
    mv.src = src;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-3d]');
    if (!b || !v3d || !sel3d) return;
    const chip = b.dataset.code || document.querySelector('[data-model-chip][aria-pressed=true]')?.dataset.modelChip;
    const opt = [...sel3d.options].find(o => o.dataset.code === chip) || sel3d.options[0];
    sel3d.value = opt.value;
    v3d.showModal();
    load3d(opt.value);
  });
  sel3d?.addEventListener('change', () => load3d(sel3d.value));
  v3d?.querySelector('[data-3d-close]').addEventListener('click', () => v3d.close());

  // dimension drawings (inline SVG so the page fonts apply)
  const dd = document.querySelector('[data-dims-dialog]');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-dims]');
    if (!b || !dd) return;
    const frame = dd.querySelector('[data-dims-frame]');
    dd.querySelector('[data-dims-title]').textContent = `${b.dataset.code} dimensions`;
    frame.innerHTML = '<p class="v3d-loading">Loading the drawing…</p>';
    dd.showModal();
    fetch(b.dataset.dims).then(r => r.ok ? r.text() : Promise.reject()).then(t => { frame.innerHTML = t; }, () => { frame.innerHTML = '<p class="v3d-loading">The drawing could not load.</p>'; });
  });
  dd?.querySelector('[data-dims-close]').addEventListener('click', () => dd.close());
  dd?.querySelector('[data-print-dims]').addEventListener('click', () => { document.body.dataset.printingDims = ''; window.print(); delete document.body.dataset.printingDims; });

  // sticky bar once the hero is out of view
  const sticky = document.querySelector('[data-sticky]'), hero = document.querySelector('[data-hero]');
  if (sticky && hero && 'IntersectionObserver' in window) {
    sticky.hidden = false;
    new IntersectionObserver(([en]) => sticky.toggleAttribute('data-on', !en.isIntersecting && en.boundingClientRect.top < 0)).observe(hero);
  }

  // share, print, compare, recently viewed
  const heroMsg = document.querySelector('[data-hero-msg]');
  document.addEventListener('click', e => {
    if (e.target.closest('[data-share]')) {
      const data = {title: document.title, url: location.href.split('#')[0]};
      if (navigator.share) navigator.share(data).catch(() => {});
      else (navigator.clipboard ? navigator.clipboard.writeText(data.url) : Promise.reject()).then(() => say(heroMsg, 'Link copied'), () => say(heroMsg, data.url));
    }
    if (e.target.closest('[data-print]')) window.print();
    const c = e.target.closest('[data-compare]');
    if (c) {
      let list = [];
      try { list = JSON.parse(localStorage.getItem('cal-compare')) || []; } catch {}
      const id = c.dataset.compare;
      list = list.includes(id) ? list.filter(x => x !== id) : [...list.filter(x => x !== id), id].slice(-3);
      try { localStorage.setItem('cal-compare', JSON.stringify(list)); } catch {}
      paintCompare(list);
      if (list.includes(id)) heroMsg.innerHTML = `Added to compare (${list.length} of 3). <a href="../index.html?compare=${list.join(',')}">Compare now</a>`;
      else say(heroMsg, 'Removed from compare');
    }
  });
  function paintCompare(list) {
    document.querySelectorAll('[data-compare]').forEach(b => { const on = list.includes(b.dataset.compare); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'In compare' : 'Compare'; });
  }
  try { paintCompare(JSON.parse(localStorage.getItem('cal-compare')) || []); } catch {}
  try {
    const KEYR = 'cal-recent';
    const prev = (JSON.parse(localStorage.getItem(KEYR)) || []).filter(x => x !== familyId);
    localStorage.setItem(KEYR, JSON.stringify([familyId, ...prev].slice(0, 9)));
    const fams = Object.fromEntries((window.calCatalog?.families || []).map(f => [f.id, f]));
    const show = prev.filter(id => fams[id]).slice(0, 4);
    const box = document.querySelector('[data-recent]');
    if (box && show.length) {
      const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
      box.querySelector('[data-recent-list]').innerHTML = show.map(id => { const f = fams[id]; return `<li class="card"><a href="../${e(id)}/index.html"><div class="card-media">${f.img ? `<img class="card-img ${e(f.kind)}" src="../${e(f.img)}" alt="" width="${f.w}" height="${f.h}" loading="lazy">` : ''}</div><p class="card-maker">${e(f.maker)}</p><h3 class="card-name">${e(f.name)}</h3></a></li>`; }).join('');
      box.hidden = false;
    }
  } catch {}

  // ---- 3D Studio: every link into it carries the model on screen, its picks, the quantity and the room
  const studioLinks = [...document.querySelectorAll('[data-studio]')];
  const studioModels = (document.querySelector('[data-studio-models]')?.dataset.studioModels || '').split(' ').filter(Boolean);
  const currentCode = v => String(v || '').replace(/\s*\(formerly [^)]*\)\s*$/, '');
  function linkStudio({model, opts = {}, studio = {}, qty = 1, room = '', line = ''}) {
    if (!studioLinks.length || !model) return;
    const list = o => Object.entries(o).map(([k, v]) => encodeURIComponent(k) + ':' + encodeURIComponent(v)).join('|');
    const p = new URLSearchParams({m: model});
    if (Object.keys(opts).length) p.set('o', list(opts));
    if (Object.keys(studio).length) p.set('s', list(studio));
    if (qty > 1) p.set('qty', qty);
    if (room) p.set('room', room);
    if (line) p.set('line', line);
    const ok = !studioModels.length || studioModels.includes(currentCode(model));
    studioLinks.forEach(a => { a.href = a.href.split(/[?#]/)[0] + (ok ? '?' + p : '') + '#' + familyId + '/' + a.dataset.studio; a.hidden = !ok; });
    const gone = document.querySelector('[data-studio-gone]');
    if (gone) { gone.hidden = ok; gone.querySelector('b').textContent = currentCode(model); }
  }
  // before the builder loads, the links follow the model select; saved picks go along when they belong to that model
  function studioFromHero() {
    const model = document.querySelector('[data-model-select]')?.value;
    let kept = {}; try { kept = JSON.parse(localStorage.getItem('cal-spec-' + familyId)) || {}; } catch {}
    linkStudio(kept.model === model ? kept : {model});
  }
  if (studioLinks.length) {
    studioFromHero();
    document.addEventListener('click', e => { if (!builderReady && e.target.closest('[data-model-chip], [data-pick]')) queueMicrotask(studioFromHero); });
    document.addEventListener('change', e => { if (!builderReady && e.target.closest('[data-model-select]')) queueMicrotask(studioFromHero); });
  }

  // ---- OM spec builder
  const dataEl = document.getElementById('family-data');
  const host = document.querySelector('[data-builder]');
  if (!dataEl || !host) return;
  // the builder's data (up to ~150 KB) loads after the page has painted, or at once when a visitor heads for it
  const loadSpec = () => (dataEl.dataset.src ? fetch(dataEl.dataset.src).then(r => r.json()) : Promise.resolve(JSON.parse(dataEl.textContent)));
  const want = new URLSearchParams(location.search).has('m') || location.hash === '#builder';
  // nothing is fetched for the first screen: the builder data loads as the visitor nears it, or heads for it
  const whenIdle = () => new Promise(res => {
    if (want || !('IntersectionObserver' in window)) return res();
    let done = false;
    const go = () => { if (!done) { done = true; io.disconnect(); res(); } };
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) go(); }, {rootMargin: '1200px 0px'});
    io.observe(host);
    document.addEventListener('click', e => { if (e.target.closest('a[href="#builder"], [data-cfg-name], [data-pick]')) go(); });
    addEventListener('hashchange', () => { if (location.hash === '#builder') go(); });
  });
  whenIdle().then(loadSpec)
    .then(builder, () => { host.innerHTML = '<p class="note">The spec builder could not load. Every model and option is listed above, and your Cal rep can build the spec with you.</p>'; });
  async function builder(fam) {
  builderReady = true;
  const KEY = 'cal-spec-' + fam.id;
  const params = new URLSearchParams(location.search);
  const catRoot = new URL('../../catalogue/Catalogue/', location.href);
  const loadScript = src => new Promise((res, rej) => { const t = document.createElement('script'); t.src = src; t.onload = res; t.onerror = rej; document.head.append(t); });
  const inStudio = studioLinks.length > 0;
  if (inStudio) await loadScript(new URL('handoff.js?v=1', catRoot)).catch(() => {});
  let state = {}, before = null, unknown = '', lost = [];
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const models = fam.models;
  const exact = code => models.find(m => m.code === code) || models.find(m => currentCode(m.code) === currentCode(code));
  if (params.get('m')) {
    const kept = state;
    // a board line's reference is the model followed by its picks: "TY608 · TYS · KR21"
    const [code, ...values] = params.get('m').split(' · ');
    state = {model: exact(code)?.code || code, opts: {}, qty: Math.min(9999, +params.get('qty') || 1), room: params.get('room') || '', line: params.get('line') || '', studio: {}};
    (params.get('o') || '').split('|').filter(Boolean).forEach(pair => {
      const i = pair.indexOf(':');
      if (i > 0) state.opts[decodeURIComponent(pair.slice(0, i))] = decodeURIComponent(pair.slice(i + 1));
    });
    const m = exact(code);
    if (!m) unknown = code;
    else {
      const groups = view(m.options);
      values.forEach(v => { const g = groups.find(g => g.options.some(o => (o.code || o.label) === v)); if (g) state.opts[g.group] = v; else lost.push(v); });
      const sent = window.calHandoff?.read(location.search)?.studio;
      if (sent) { const back = window.calHandoff.toPage(groups, sent); state.opts = {...back.opts, ...state.opts}; state.studio = back.extras; }
    }
    const same = (a, b) => JSON.stringify([a.model, Object.entries(a.opts || {}).sort(), Object.entries(a.studio || {}).sort()]) === JSON.stringify([b.model, Object.entries(b.opts || {}).sort(), Object.entries(b.studio || {}).sort()]);
    // coming back from 3D Studio is the same piece of work, so there is nothing to bring back
    const round = document.referrer.startsWith(new URL('../../catalogue/', location.href).href);
    if (!round && kept.model && Object.keys(kept.opts || {}).length && !same(kept, state)) before = kept;
  }
  const find = code => exact(code) || models[0];
  let model = find(state.model);
  let opts = state.opts || {};
  let qty = Math.max(1, +state.qty || 1);
  let studio = state.studio || {}, room = state.room || '', line = state.line || '';

  const optKey = o => o.code || o.label;
  const specText = () => [model.code, ...Object.values(opts), ...Object.values(studio)].join(' · ');
  const onBoard = () => !!line && (board()?.items || []).some(i => `${i.id}|${i.space || ''}|${i.cfg?.spec || ''}` === line);
  const clip = new Set(), open = new Set();
  let fgrade = '';
  const spec = (f, k) => (f.specs || []).find(x => x[0] === k)?.[1];
  const fabOpt = f => ({label: `${f.coll} ${f.code} ${f.name}`, code: `${f.code}`, img: f.file, grade: f.grade,
    notes: [f.grade, spec(f, 'Content'), spec(f, 'Abrasion'), spec(f, 'Cleaning Code') && 'Cleaning code ' + spec(f, 'Cleaning Code')].filter(Boolean)});
  // OM lists arms as several 'Arm Group N' lists; show them as one Arms choice.
  function view(groups) {
    const out = [], arms = {group: 'Arms', options: [], sets: []};
    groups.forEach(g => {
      if (/^arm group/i.test(g.group)) { arms.sets.push(g); arms.options.push(...g.options); }
      else out.push(/^arm options$/i.test(g.group) ? {...g, group: 'Arms'} : g);
    });
    if (arms.options.length) out.splice(Math.min(1, out.length), 0, arms);
    return out;
  }
  // Live 3D for chairs that have a catalogue model (Truly): the same viewer as the 3D studio, fed the picks below.
  const live3d = {ok: false, on: true, chair: null, viewer: null};
  if (inStudio && window.calHandoff) {
    (async () => {
      try {
        if (!window.chairCatalogue) await loadScript(new URL('chairs.js?v=r16', catRoot));
        const cat = window.chairCatalogue || (typeof chairCatalogue !== 'undefined' ? chairCatalogue : null);
        live3d.chair = cat && cat.find(c => c.slug === fam.id);
        if (!live3d.chair) return;
        if (!window.ChairOrbit) await loadScript(new URL('chair-orbit.js?v=ctl4', catRoot));
        live3d.viewer = window.ChairOrbit.createViewer(catRoot);
        live3d.ok = true; render();
      } catch (e) { console.warn('live 3D unavailable', e); }
    })();
  }
  // exactly the picks below, matched by OM's codes; anything the 3D model doesn't have is said under the picture, never replaced quietly
  const picks3d = () => live3d.chair ? window.calHandoff.toStudio(live3d.chair, {model: model.code, opts, studio}) : {indices: [], issues: {}};
  const selection3d = () => { const {indices} = picks3d(); return live3d.chair.parts.map((part, i) => ({...part.options[indices[i]], index: indices[i], group: part.key})); };
  const can3d = () => live3d.ok && window.calHandoff.control(live3d.chair, model.code) !== null;
  const studioPicks = () => Object.entries(studio).map(([key, code]) => { const part = live3d.chair?.parts.find(p => p.key === key), o = part?.options.find(o => o.code === code); return [part?.label || key, o ? o.label : code, key]; });
  function mount3d() {
    const slot = host.querySelector('[data-bld-3d]');
    if (!slot || !live3d.viewer || !can3d()) return;
    live3d.viewer.mount(slot, live3d.chair, selection3d());
  }
  // Floating preview: the model photo rides down the page beside the options, shows each pick, and has a zoom box.
  function stageHTML(picks) {
    const chip = [...document.querySelectorAll('[data-model-chip]')].find(x => x.dataset.modelChip === model.code);
    const full = chip?.dataset.full || document.querySelector('.stage-img')?.getAttribute('src') || '';
    if (!full) return '';
    const th = [...document.querySelectorAll('[data-thumbs] [data-full]')].find(t => t.dataset.full === full);
    const zoom = th?.dataset.zoom || full;
    const cut = !th || th.dataset.kind === 'cutout';
    const live = can3d() && live3d.on, hidden = live ? Object.values(picks3d().issues) : [];
    return `<figure class="bld-stage${cut ? ' cut' : ''}${live ? ' is3d' : ''}" data-bld-stage>
      ${can3d() ? `<div class="bld-mode" role="group" aria-label="Preview"><button type="button" data-bld-mode="3d" aria-pressed="${live}">Live 3D</button><button type="button" data-bld-mode="photo" aria-pressed="${!live}">Photo</button></div>` : ''}
      ${live ? `<div class="bld-view" data-bld-zoom="">
        <div class="bld-3d" data-bld-3d></div>
        <span class="bld-lens" aria-hidden="true"></span>
        <button type="button" class="bld-enlarge" aria-label="Enlarge the 3D preview">⤢</button>
      </div>` : `<button type="button" class="bld-view" data-bld-zoom="${esc(zoom)}" aria-label="Zoom into ${esc(model.label || model.code)}">
        <img src="${esc(full)}" alt="${esc(fam.name)} ${esc(model.code)}" decoding="async">
        <span class="bld-lens" aria-hidden="true"></span>
      </button>`}
      ${picks.length ? `<ul class="bld-swatches" aria-label="Your picks">${picks.map(o => `<li title="${esc(o.label)}"><img src="${esc(o.img)}" alt="" width="44" height="44" loading="lazy"><span class="vh">${esc(o.label)}</span></li>`).join('')}</ul>` : ''}
      <figcaption><strong>${esc(model.code)}</strong> <span>${picks.length ? picks.length + ' pick' + (picks.length > 1 ? 's' : '') + ' shown' : 'Pick options to see them here'}</span><span class="bld-hint">Hover to zoom · tap to enlarge</span></figcaption>
      ${live3d.ok && !can3d() ? `<p class="fine">No live 3D for ${esc(currentCode(model.code))} yet, so this is OM’s photo.</p>` : hidden.length ? `<p class="fine">Not shown in the 3D view: ${esc(hidden.map(x => x.group + ' ' + x.code.split(' | ')[0]).join(', '))}. It stays in your spec.</p>` : ''}
    </figure>`;
  }
  // zoom box follows the pointer over the floating photo; tap or Enter opens it large
  host.addEventListener('pointermove', e => {
    const v = e.target.closest('.bld-view'); if (!v || e.pointerType === 'touch') return;
    const r = v.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const lens = v.querySelector('.bld-lens');
    if (v.querySelector('[data-bld-3d]')) { if (!v.classList.contains('zooming')) { const snap = live3d.viewer?.snapshot(); if (snap) lens.style.backgroundImage = `url("${snap}")`; } }
    else if (!lens.style.backgroundImage) lens.style.backgroundImage = `url("${v.dataset.bldZoom}")`;
    lens.style.left = (x * 100) + '%'; lens.style.top = (y * 100) + '%';
    lens.style.backgroundPosition = `${x * 100}% ${y * 100}%`; v.classList.add('zooming');
  });
  host.addEventListener('pointerup', e => { const v = e.target.closest?.('.bld-view'); if (v && v.querySelector('[data-bld-3d]')) v.classList.remove('zooming'); });
  host.addEventListener('pointerleave', e => { host.querySelector('.bld-view.zooming')?.classList.remove('zooming'); }, true);
  host.addEventListener('pointerout', e => { const v = e.target.closest?.('.bld-view'); if (v && !v.contains(e.relatedTarget)) v.classList.remove('zooming'); });
  host.addEventListener('click', e => {
    const md = e.target.closest('[data-bld-mode]');
    if (md) { live3d.on = md.dataset.bldMode === '3d'; render(); return; }
    if (e.target.closest('.orbit-bar')) return;
    const v = e.target.closest('.bld-view'); if (!v) return;
    if (v.querySelector('[data-bld-3d]') && !e.target.closest('.bld-enlarge')) return;
    const st = v.closest('[data-bld-stage]'); st.classList.toggle('big');
    v.setAttribute('aria-expanded', String(st.classList.contains('big')));
  });
  function render() {
    queueMicrotask(() => window.calSetQuote?.(model.code, Object.keys(opts).length || Object.keys(studio).length ? specText() : '', qty));
    const hs = document.querySelector('[data-model-select]');
    if (hs && [...hs.options].some(o => o.value === model.code) && hs.value !== model.code) { hs.value = model.code; const c = [...document.querySelectorAll('[data-model-chip]')].find(x => x.dataset.modelChip === model.code); if (c) c.click(); }
    document.querySelectorAll('[data-pick]').forEach(b => { const c = b.closest('.model'); if (!c) return; const on = b.dataset.pick === model.code; c.classList.toggle('sel', on); on ? c.setAttribute('aria-current', 'true') : c.removeAttribute('aria-current'); b.textContent = on ? 'Configure' : 'Select & configure'; });
    const groupsView = view(model.options);
    if (fam.fabrics && model.fab && model.fab.length) groupsView.push({group: 'Fabric', fabric: true, options: model.fab.map(i => fabOpt(fam.fabrics[i]))});
    // keep only options that exist for this model
    const valid = {};
    groupsView.forEach(g => {
      const chosen = opts[g.group];
      if (chosen && g.options.some(o => optKey(o) === chosen)) valid[g.group] = chosen;
    });
    lost = [...lost, ...Object.entries(opts).filter(([g]) => !(g in valid)).map(([g, v]) => `${g} ${v}`)];
    opts = valid;
    const tile = (g, o, i, j) => {
      const v = optKey(o), on = opts[g.group] === v;
      const pic = o.img ? `<img src="${esc(o.img)}" alt="" loading="lazy" decoding="async" width="160" height="160">` : '<span class="opt-noimg" aria-hidden="true">No drawing</span>';
      const x = !on && ((g.fabric && fgrade && o.grade !== fgrade) || (clip.has(g.group) && g.options.indexOf(o) >= 8));
      return `<label class="opt${on ? ' on' : ''}${x ? ' opt-x' : ''}"><input type="radio" name="bld-${i}" value="${esc(v)}" data-group="${esc(g.group)}"${on ? ' checked' : ''}>${pic}${(() => { const m = o.label.match(/^(.+?)\s*\(([^()]{1,12})\)$/); return m ? `<span class="opt-name">${esc(m[1])}</span><span class="opt-code">${esc(m[2])}</span>` : `<span class="opt-name">${esc(o.label)}</span>${o.code && !o.label.includes(o.code) ? `<span class="opt-code">${esc(o.code.split(' | ')[0])}</span>` : ''}`; })()}</label>`;
    };
    const groups = groupsView.map((g, i) => {
      if (g.options.length > 10 && !open.has(g.group) && !(g.fabric && fgrade)) clip.add(g.group); else clip.delete(g.group);
      const grades = g.fabric ? [...new Set(g.options.map(o => o.grade))] : [];
      const gf = grades.length > 1 ? `<div class="opt-filter" role="group" aria-label="Filter fabrics by grade"><button type="button" data-fgrade="" aria-pressed="${!fgrade}">All ${g.options.length}</button>${grades.map(x => `<button type="button" data-fgrade="${esc(x)}" aria-pressed="${fgrade === x}">${esc(x)}</button>`).join('')}</div>` : '';
      const sel = g.options.find(o => optKey(o) === opts[g.group]);
      const note = sel && sel.notes && sel.notes.length ? `<p class="bld-note">${esc(sel.notes.slice(0, 2).join(' · '))}</p>` : '';
      const std = sel ? `<label class="opt-clear"><input type="radio" name="bld-${i}" value="" data-group="${esc(g.group)}"><span>Clear<span class="vh"> ${esc(g.group.toLowerCase())}</span></span></label>` : '';
      const body = g.sets
        ? g.sets.map(set => `<p class="opt-set">${esc(set.group)}</p><div class="opt-row">${set.options.map((o, j) => tile(g, o, i, j)).join('')}</div>`).join('')
        : `<div class="opt-row">${g.options.map((o, j) => tile(g, o, i, j)).join('')}</div>`;
      return `<fieldset class="bld-group"><legend>${esc(g.group.replace(/\b([A-Z])([a-z]+)\b/g, (w, a, b, i) => i ? a.toLowerCase() + b : w))} ${sel ? `<span class="opt-picked">${esc(sel.label)}</span>` : ''}</legend>${std}${gf}${body}${clip.has(g.group) ? `<button type="button" class="opt-more" data-more="${esc(g.group)}">Show all ${g.options.length} ${esc(g.group.toLowerCase())} options</button>` : ''}${note}</fieldset>`;
    }).join('');
    const modelOpts = models.map(m => `<option value="${esc(m.code)}"${m.code === model.code ? ' selected' : ''}>${esc(m.label || (m.code + ' · ' + m.group))}</option>`).join('');
    const chosen = Object.entries(opts);
    const picks = groupsView.map(g => g.options.find(o => optKey(o) === opts[g.group])).filter(o => o && o.img);
    const more = studioPicks(), spec = specText();
    const rooms = Object.entries(window.calSpaces || {});
    linkStudio({model: model.code, opts, studio, qty, room, line});
    const dims = model.dims.filter(([k]) => /height|width|seat|back|depth/i.test(k)).slice(0, 5);
    host.innerHTML = `
      <div class="bld-fields">
        ${unknown ? `<p class="bld-notice" role="status"><b>${esc(unknown)}</b> isn’t in OM’s current list for this product. Nothing was carried over. Choose a model to start.</p>` : ''}
        ${lost.length ? `<p class="bld-notice" role="status">Not offered for ${esc(currentCode(model.code))}, so not in this spec: <b>${esc(lost.join(', '))}</b>.</p>` : ''}
        ${before ? `<p class="bld-notice" role="status">This is the configuration from your link. <button type="button" class="linkish" data-bld-before>Go back to my earlier ${esc(currentCode(before.model))} spec</button></p>` : ''}
        <div class="bld-model" id="bld-current" tabindex="-1"><p><span class="vh">Configuring </span><strong>${esc(model.label || model.code)}</strong></p><details class="bld-change"><summary>Change</summary><label for="bld-model" class="vh">Model</label><select id="bld-model">${modelOpts}</select></details><p class="fine" data-saved hidden>✓ Saved on this device</p></div>
        ${groups || '<p class="muted">OM lists no separate options for this model. Fabric and finish are chosen with your rep.</p>'}
      </div>
      <div class="bld-out" aria-live="polite">
        ${stageHTML(picks)}
        <h3>Your spec</h3>
        <p class="bld-code">${esc(spec)}</p>
        ${picks.length ? `<ul class="bld-picks">${picks.map(o => `<li><img src="${esc(o.img)}" alt="" width="64" height="64" loading="lazy"><span>${esc(o.label)}</span></li>`).join('')}</ul>` : ''}
        <ul>${chosen.map(([g, v]) => `<li>${esc(g)}: ${esc(v)}</li>`).join('') || (more.length ? '' : '<li>No options specified yet</li>')}
        ${more.map(([g, v, key]) => `<li>${esc(g)}: ${esc(v)} <span class="fine">chosen in 3D Studio</span> <button type="button" class="linkish" data-studio-drop="${esc(key)}">Remove<span class="vh"> ${esc(g)}</span></button></li>`).join('')}
        ${dims.map(([k, v]) => `<li>${esc(k)}: <span data-dim="${esc(v)}">${esc(v)}</span></li>`).join('')}</ul>
        <label class="bld-qty" for="bld-qty">Quantity <input id="bld-qty" type="number" min="1" max="9999" value="${qty}"></label>
        ${rooms.length ? `<label class="bld-qty bld-room" for="bld-room">Project room <select id="bld-room"><option value="">No room yet</option>${rooms.map(([k, s]) => `<option value="${esc(k)}"${k === room ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
        <button class="btn" type="button" data-bld-add>${onBoard() ? 'Update this line on my project board' : 'Add this spec to project board'}</button>
        <button class="btn ghost" type="button" data-bld-copy>Copy spec and link</button>
        <p class="toast-inline" data-bld-msg></p>
        <p class="fine">Fabric, color and compatibility are confirmed by your Cal rep with OM. Price comes from OM’s published price list and your dealer quote.</p>
      </div>`;
    try { if (localStorage.getItem('cal-units') === 'cm') setUnit('cm'); } catch {}
    save();
    mount3d();
  }
  function link() {
    const p = new URLSearchParams();
    p.set('m', model.code);
    const o = Object.entries(opts).map(([g, v]) => encodeURIComponent(g) + ':' + encodeURIComponent(v)).join('|');
    if (o) p.set('o', o);
    if (Object.keys(studio).length) p.set('s', Object.entries(studio).map(([k, v]) => encodeURIComponent(k) + ':' + encodeURIComponent(v)).join('|'));
    if (qty > 1) p.set('qty', qty);
    return location.origin + location.pathname + '?' + p + '#builder';
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({model: model.code, opts, qty, room, studio})); } catch {}
  }
  host.addEventListener('change', e => {
    lost = [];
    if (e.target.id === 'bld-room') { room = e.target.value; save(); linkStudio({model: model.code, opts, studio, qty, room, line}); return; }
    if (e.target.id === 'bld-model') { model = find(e.target.value); unknown = ''; render(); document.getElementById('bld-current').focus(); return; }
    if (e.target.id === 'bld-qty') { qty = Math.max(1, Math.min(9999, Math.round(+e.target.value) || 1)); save(); linkStudio({model: model.code, opts, studio, qty, room, line}); return; }
    const g = e.target.dataset.group;
    if (g) { if (e.target.value) opts[g] = e.target.value; else delete opts[g];
      // no arms and an arm model rule each other out, and a pick here replaces what the studio had for the same part
      if (e.target.value && (g === 'Arms' || g === 'Armless')) delete opts[g === 'Arms' ? 'Armless' : 'Arms'];
      for (const key of window.calHandoff?.GROUPS[g] || []) if (e.target.value) delete studio[key]; render(); host.querySelector('[data-saved]').hidden = false; host.querySelector(`[data-group="${CSS.escape(g)}"]:checked`)?.focus({preventScroll: true}); }
  });
  host.addEventListener('click', e => {
    const drop = e.target.closest('[data-studio-drop]');
    if (drop) { delete studio[drop.dataset.studioDrop]; render(); document.getElementById('bld-current').focus(); return; }
    if (e.target.closest('[data-bld-before]')) { model = find(before.model); opts = before.opts || {}; qty = Math.max(1, +before.qty || 1); studio = before.studio || {}; room = before.room || ''; line = before.line || ''; before = null; render(); document.getElementById('bld-current').focus(); return; }
    const fg = e.target.closest('[data-fgrade]');
    if (fg) { fgrade = fg.dataset.fgrade; render(); host.querySelector(`[data-fgrade="${CSS.escape(fgrade)}"]`)?.focus({preventScroll: true}); return; }
    const more = e.target.closest('[data-more]');
    if (more) { open.add(more.dataset.more); render(); host.querySelector(`[data-group="${CSS.escape(more.dataset.more)}"]:checked`)?.focus({preventScroll: true}); return; }
    const msg = host.querySelector('[data-bld-msg]');
    const extra = studioPicks(), spec = specText();
    if (e.target.closest('[data-bld-add]')) {
      if (!board()) return;
      if (board().addConfigured) {
        const chip = [...document.querySelectorAll('[data-model-chip]')].find(x => x.dataset.modelChip === model.code);
        const was = onBoard() ? line : ''; line = '';
        if (was) { const u = new URL(location.href); u.searchParams.delete('line'); history.replaceState(history.state, '', u); }
        board().addConfigured(fam.id, room, '', qty, {spec, title: `${fam.name} ${model.code}`, opts: [['Model', model.code], ...Object.entries(opts), ...extra.map(([k, v]) => [k, v])], img: chip?.dataset.full ? new URL(chip.dataset.full, location.href).pathname : undefined,
          unit: null, pv: 'OM published options, ' + (window.calCatalog?.sourced || ''), at: window.calCatalog?.sourced, link: link()}, was);
        render(); say(host.querySelector('[data-bld-msg]'), was ? `Updated on your board: ${qty} × ${spec}` : `Added ${qty} × ${spec}`); return;
      } else {
        for (let i = 0; i < qty; i++) board().add(fam.id, '', spec);
      }
      say(msg, `Added ${qty} × ${spec}`);
    }
    if (e.target.closest('[data-bld-copy]')) {
      const text = `${fam.maker} ${fam.name}\n${spec}\nQty ${qty}\n${link()}`;
      (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => say(msg, 'Copied'), () => say(msg, link()));
    }
  });
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-pick]');
    if (!p) return;
    model = find(p.dataset.pick); opts = {}; render();
    document.getElementById('builder').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
    document.getElementById('bld-current').focus({preventScroll: true});
  });
  function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])); }
  document.addEventListener('change', e => { const hs = e.target.closest('[data-model-select]'); if (hs && hs.value !== model.code && models.some(m => m.code === hs.value)) { model = find(hs.value); opts = {}; render(); } });
  render();
  }
})();
// one model selection: cards, hero select, sticky bar
(function () {
  const hs = document.querySelector('[data-model-select]');
  const mark = v => document.querySelectorAll('[data-select-model]').forEach(b => {
    const on = b.dataset.selectModel === v;
    b.closest('.model')?.classList.toggle('sel', on);
    b.setAttribute('aria-pressed', on); b.textContent = on ? 'Selected' : 'Select';
    const c = b.closest('.model'); if (c) on ? c.setAttribute('aria-current', 'true') : c.removeAttribute('aria-current');
  });
  if (!hs || !document.querySelector('[data-select-model]')) return;
  const vals = new Set([...hs.options].map(o => o.value));
  document.querySelectorAll('[data-select-model]').forEach(b => { if (!vals.has(b.dataset.selectModel)) b.hidden = true; });
  mark(hs.value);
  hs.addEventListener('change', () => mark(hs.value));
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-select-model]');
    if (!b) return;
    hs.value = b.dataset.selectModel; hs.dispatchEvent(new Event('change', {bubbles: true})); mark(hs.value);
    const st = document.querySelector('[data-hero-msg]'); if (st) st.textContent = `Selected ${b.dataset.selectModel}`;
  });
})();
// sticky bar: Configure leads until the builder is on screen
(function () {
  const sb = document.querySelector('.sticky-buy.has-cfg'), bl = document.getElementById('builder');
  if (!sb || !bl || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(([en]) => sb.classList.toggle('in-bld', en.isIntersecting)).observe(bl);
})();
// find a finish / colour: filters every swatch list in the section by name or code
(function () {
  const inp = document.querySelector('[data-fin-find]');
  if (!inp) return;
  const sec = inp.closest('section'), msg = sec.querySelector('[data-fin-msg]');
  const noun = /color/i.test(inp.closest('label').textContent) ? ['color', 'colors'] : ['finish', 'finishes'];
  inp.addEventListener('input', () => {
    const q = inp.value.trim().toLowerCase();
    let hits = 0;
    sec.querySelectorAll('.swatches li').forEach(li => {
      const ok = !q || li.textContent.toLowerCase().includes(q) || (li.querySelector('[data-swatch]')?.dataset.swatch || '').toLowerCase().includes(q);
      li.classList.toggle('sw-hit', !!q && ok); li.classList.toggle('sw-miss', !!q && !ok);
      if (q && ok) hits++;
    });
    sec.querySelectorAll('.opt-group').forEach(g => {
      const n = g.querySelectorAll('.sw-hit').length;
      g.classList.toggle('fin-none', !!q && !n);
      if (q && n) g.open = true;
    });
    sec.classList.toggle('fin-q', !!q);
    msg.textContent = q ? (hits ? `${hits} matching ${hits === 1 ? noun[0] : noun[1]}` : `No ${noun[1]} match`) : '';
  });
})();
// sticky bar "Change": back to the model selector, focused
document.addEventListener('click', e => {
  if (!e.target.closest('[data-sticky-change]')) return;
  const sel = document.querySelector('[data-model-select]');
  if (!sel) return;
  sel.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center'});
  sel.focus({preventScroll: true});
});
// sticky model label only once the hero selector has scrolled away
(function () {
  const sel = document.querySelector('[data-model-select]'), sb = document.querySelector('.sticky-buy');
  if (!sel || !sb || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(([en]) => sb.classList.toggle('sel-vis', en.isIntersecting)).observe(sel);
})();

// selected card: jump back to the synced photo without moving away on selection
document.addEventListener('click', e => {
  const v = e.target.closest('[data-view-photo]');
  if (!v) return;
  const st = document.querySelector('[data-stage]');
  if (st) { st.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center'}); st.setAttribute('tabindex', '-1'); st.focus({preventScroll: true}); }
});

// analytics hooks (no vendor): product views, file opens and the quote email handoff
(function () {
  const id = location.pathname.split('/').slice(-2, -1)[0];
  window.calTrack?.('product_view', {product_id: id});
  document.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a) return;
    if (a.closest('#resources')) window.calTrack?.('resource_open', {product_id: id, host: a.hostname});
    else if (a.matches('[data-quote]')) window.calTrack?.('quote_handoff', {product_id: id, source: 'product'});
    else if (a.matches('[href="#builder"]')) window.calTrack?.('configurator_open', {product_id: id});
  });
})();

// Compare specs: pick models, highlight differences, print a specification schedule or download CSV.
// Desktop: one matrix with a checkbox per model. Phones: "N models selected · Edit" and a transposed table
// (dimensions as rows, the picked models as columns) so the values are visible without sideways scrolling.
(function () {
  const box = document.querySelector('.cmp-specs'), table = box?.querySelector('.cmp-table');
  if (!table) return;
  const rows = [...table.tBodies[0].rows];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const cellText = c => [...c.childNodes].map(n => n.nodeType === 3 ? n.textContent : n.tagName === 'BR' ? ' / ' : n.classList?.contains('vh') ? '' : n.textContent).join('').replace(/\s+/g, ' ').trim();
  const dimHead = [...table.tHead.rows[0].cells].slice(1).map(c => c.textContent.trim());
  table.tHead.rows[0].insertAdjacentHTML('afterbegin', '<th scope="col"><span class="vh">Include</span></th>');
  const nameOf = r => r.querySelector('th').textContent.trim();
  rows.forEach(r => r.insertAdjacentHTML('afterbegin', `<td class="cmp-pick"><input type="checkbox" checked aria-label="Include ${esc(nameOf(r))}"></td>`));
  const boxOf = r => r.cells[0].querySelector('input');
  const bar = document.createElement('div');
  bar.className = 'cmp-bar';
  bar.innerHTML = `<p class="cmp-n" aria-live="polite"></p>
    <button type="button" class="btn small ghost" data-cmp-diff aria-pressed="false">Highlight differences</button>
    <button type="button" class="btn small ghost cmp-only" data-cmp-only aria-pressed="false">Selected only</button>
    <button type="button" class="textlink" data-cmp-all>Select all</button><button type="button" class="textlink" data-cmp-none>Clear</button>`;
  const wrap = table.closest('.cmp-wrap');
  wrap.before(bar);
  const mob = document.createElement('div');
  mob.className = 'cmp-mobile';
  mob.innerHTML = `<details class="cmp-edit"><summary></summary><ul>${rows.map((r, i) => `<li><label><input type="checkbox" data-cmp-i="${i}" checked> ${esc(nameOf(r))}</label></li>`).join('')}</ul></details><div class="cmp-t-wrap"></div>`;
  wrap.after(mob);
  const exp = document.createElement('p');
  exp.className = 'cmp-exp';
  exp.innerHTML = '<button type="button" class="btn small ghost" data-cmp-print>Print schedule</button><button type="button" class="btn small ghost" data-cmp-csv>Download CSV</button>';
  mob.after(exp);
  const picked = () => rows.filter(r => boxOf(r).checked);
  const on = sel => bar.querySelector(sel).getAttribute('aria-pressed') === 'true';
  function render() {
    const ps = picked(), hl = on('[data-cmp-diff]'), only = on('[data-cmp-only]');
    rows.forEach(r => { [...r.cells].forEach(c => { c.classList.remove('cmp-diff'); c.querySelector('.cmp-dmark')?.remove(); }); r.classList.toggle('cmp-on', ps.includes(r)); r.hidden = only && !ps.includes(r); });
    mob.querySelectorAll('[data-cmp-i]').forEach(x => { x.checked = boxOf(rows[+x.dataset.cmpI]).checked; });
    const n = `${ps.length} of ${rows.length} models selected`;
    bar.querySelector('.cmp-n').textContent = n;
    mob.querySelector('summary').textContent = `${ps.length} model${ps.length === 1 ? '' : 's'} selected · Edit`;
    const diffCols = new Set();
    for (let i = 2; i < rows[0].cells.length; i++) if (new Set(ps.map(r => cellText(r.cells[i]))).size > 1) diffCols.add(i);
    if (hl) ps.forEach(r => diffCols.forEach(i => { r.cells[i].classList.add('cmp-diff'); r.cells[i].insertAdjacentHTML('beforeend', '<span class="vh cmp-dmark"> (differs)</span>'); }));
    // transposed phone table: codes as columns, dimensions as rows
    const code = r => nameOf(r).split(' — ')[0];
    // groups of three models per table keep every value readable at 320-430 px
    const cell = (r, k) => [...r.cells[k + 2].childNodes].filter(x => !x.classList?.contains('cmp-dmark')).map(x => x.nodeType === 3 ? esc(x.textContent) : x.outerHTML).join('');
    const groups = []; for (let i = 0; i < ps.length; i += 3) groups.push(ps.slice(i, i + 3));
    // highlight what differs inside each group of three; a row that differs only against another group gets a quiet marker
    const inGroup = (g, k) => new Set(g.map(r => cellText(r.cells[k + 2]))).size > 1;
    const scope = hl && ps.length > 1 ? `<p class="cmp-scope">${groups.length > 1 ? `Highlighted: values that differ within each group. <span class="cmp-else" aria-hidden="true"></span> Marked rows differ from models in another group.` : `Highlighted: values that differ across the ${ps.length} selected models.`}</p>` : '';
    mob.querySelector('.cmp-t-wrap').innerHTML = ps.length ? scope + groups.map((g, gi) => `${groups.length > 1 ? `<p class="cmp-grp">Models ${gi * 3 + 1}–${gi * 3 + g.length} of ${ps.length}</p>` : ''}<table class="cmp-t"><caption class="vh">Selected models ${gi * 3 + 1} to ${gi * 3 + g.length} by dimension</caption><thead><tr><th scope="col"><span class="vh">Dimension</span></th>${g.map(r => `<th scope="col" title="${esc(nameOf(r))}">${esc(code(r))}</th>`).join('')}${'<td></td>'.repeat(3 - g.length)}</tr></thead><tbody>${
      dimHead.map((d, k) => { const here = hl && inGroup(g, k), other = hl && !here && diffCols.has(k + 2);
        return `<tr class="${here ? 'cmp-diff-row' : other ? 'cmp-else-row' : ''}"><th scope="row">${esc(d.replace(/\S+$/, ''))}<span class="cmp-lab">${esc((d.match(/\S+$/) || [''])[0])}${other ? '<span class="cmp-else" aria-hidden="true"></span>' : ''}</span>${here ? '<span class="vh"> (differs in this group)</span>' : other ? '<span class="vh"> (differs from another group)</span>' : ''}</th>${g.map(r => `<td>${cell(r, k)}</td>`).join('')}${'<td></td>'.repeat(3 - g.length)}</tr>`; }).join('')
    }</tbody></table>`).join('') + `<p class="cmp-names">${ps.map(r => `<span><b>${esc(code(r))}</b> ${esc(nameOf(r).split(' — ')[1] || '')}</span>`).join('')}</p>` : '<p class="cmp-names">Pick at least one model.</p>';
  }
  table.addEventListener('change', render);
  mob.addEventListener('change', e => { const x = e.target.closest('[data-cmp-i]'); if (x) { boxOf(rows[+x.dataset.cmpI]).checked = x.checked; render(); } });
  document.addEventListener('click', e => { if (e.target.closest('[data-unit]')) setTimeout(render, 0); });
  const data = () => [['Model', ...dimHead], ...picked().map(r => [...r.cells].slice(1).map(cellText))];
  const fam = document.querySelector('h1')?.textContent.trim() || document.title;
  const maker = ((document.querySelector('.sticky-buy p')?.textContent || '').split(' · ')[0] || '').trim();
  const page = location.href.split('#')[0].split('?')[0];
  box.addEventListener('click', e => {
    const t = e.target;
    if (t.closest('[data-cmp-diff], [data-cmp-only]')) { const b = t.closest('button'); b.setAttribute('aria-pressed', String(b.getAttribute('aria-pressed') !== 'true')); render(); }
    else if (t.closest('[data-cmp-all]')) { rows.forEach(r => { boxOf(r).checked = true; }); render(); }
    else if (t.closest('[data-cmp-none]')) { rows.forEach(r => { boxOf(r).checked = false; }); render(); }
    else if (t.closest('[data-cmp-csv]')) {
      const q = v => `"${String(v).replace(/"/g, '""')}"`;
      const csv = [['Manufacturer', 'Family', ...data()[0], 'Source'].map(q).join(','), ...data().slice(1).map(r => [maker, fam, ...r, page].map(q).join(','))].join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})); a.download = fam.replace(/[^\w]+/g, '-').toLowerCase() + '-specs.csv'; a.click();
      window.calTrack?.('compare_export', {format: 'csv', models: picked().length});
    } else if (t.closest('[data-cmp-print]')) {
      const [h, ...body] = data();
      const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(fam)} specification schedule</title><style>
        body{font:11pt/1.4 Helvetica,Arial,sans-serif;color:#19392d;margin:0}@page{size:Letter;margin:.6in}
        h1{font:400 22pt Georgia,serif;margin:0 0 .2em}p{margin:0 0 .8em;color:#44554b}table{width:100%;border-collapse:collapse;margin-top:.6em}
        th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #c5cec3;vertical-align:top}thead th{font-size:9pt;text-transform:uppercase;letter-spacing:.06em}
        footer{margin-top:1.4em;font-size:8.5pt;color:#5b6b60}</style></head><body>
        <p>Cal Ergonomics · Specification schedule · ${new Date().toISOString().slice(0, 10)}</p><h1>${esc(maker ? maker + ' ' : '')}${esc(fam)}</h1>
        <p>${body.length} model${body.length === 1 ? '' : 's'} · dimensions as published by the manufacturer · <span>${esc(page)}</span></p>
        <table><thead><tr>${h.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map((x, i) => i ? `<td>${esc(x)}</td>` : `<th>${esc(x)}</th>`).join('')}</tr>`).join('')}</tbody></table>
        <footer>Verify dimensions, options and lead times with your Cal Ergonomics rep before ordering. Cal Ergonomics · 21730 Stevens Creek Blvd, Suite 103, Cupertino, CA 95014 · (408) 253-0985 · support@omcal.com</footer></body></html>`;
      const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.append(f);
      const d = f.contentDocument; d.open(); d.write(html); d.close(); f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 1000);
      window.calTrack?.('compare_export', {format: 'print', models: picked().length});
    }
  });
  window.calCompareHTML = () => data();
  render();
})();
// one selected model across the page: hero select, model cards and sticky bar agree from first paint
(function () {
  const mark = code => document.querySelectorAll('[data-pick]').forEach(b => {
    const c = b.closest('.model'); if (!c) return;
    const on = b.dataset.pick === code;
    c.classList.toggle('sel', on); on ? c.setAttribute('aria-current', 'true') : c.removeAttribute('aria-current');
    b.textContent = on ? 'Configure' : 'Select & configure';
  });
  window.calMarkPick = mark;
  const hs = document.querySelector('[data-model-select]');
  if (hs && document.querySelector('[data-pick]')) mark(hs.value);
})();
