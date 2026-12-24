// Product library: search, filters (kept in the URL), compare up to 3 families.
(() => {
  const data = window.calCatalog;
  const form = document.querySelector('[data-filters]');
  const grid = document.querySelector('[data-grid]');
  if (!data || !form || !grid) return;
  const byId = Object.fromEntries(data.families.map(f => [f.id, f]));
  const cards = [...grid.querySelectorAll('.card')];
  const featured = cards.slice();
  // Group by genre (section) then type; the curated order stays available as "Featured".
  const genres = window.calGenres || [];
  const gOf = {}, tIdx = {};
  genres.forEach(([sl, nm, cats], gi) => cats.forEach((c, ti) => { gOf[c] = gi; tIdx[c] = ti; }));
  const gKey = c => { const t = c.dataset.cat; return [gOf[t] ?? 99, tIdx[t] ?? 99]; };
  cards.sort((a, b) => { const x = gKey(a), y = gKey(b); return x[0] - y[0] || x[1] - y[1] || featured.indexOf(a) - featured.indexOf(b); });
  cards.forEach(c => grid.append(c));
  function regroup() {
    grid.querySelectorAll('.grp').forEach(h => h.remove());
    grid.querySelectorAll('.t-first').forEach(c => { c.classList.remove('t-first'); delete c.dataset.tlabel; });
    grid.querySelectorAll('.t-run, .r-head').forEach(c => c.classList.remove('t-run', 'r-head'));
    const mode = document.querySelector('[data-sort]')?.value || '';
    const searching = (new FormData(form).get('q') || '').trim();
    grid.classList.toggle('grouped', !mode && !searching);
    const chips = document.querySelectorAll('[data-gchip]');
    const seenG = new Set();
    if (mode || searching) { chips.forEach(a => a.hidden = false); return; }
    let lastG = -1, lastT = null;
    const counts = {};
    [...grid.querySelectorAll('.card')].forEach(c => { if (!c.hidden) { const t = c.dataset.cat; counts[t] = (counts[t] || 0) + 1; } });
    [...grid.querySelectorAll('.card')].forEach(c => {
      if (c.hidden) return;
      const t = c.dataset.cat, g = gOf[t] ?? 99;
      if (g !== lastG) {
        const [sl, nm, cats] = genres[g] || ['other', 'Other', []];
        const n = cats.reduce((s, x) => s + (counts[x] || 0), 0);
        const h = document.createElement('li'); h.className = 'grp grp-g'; h.id = 'g-' + sl;
        h.innerHTML = `<h2>${nm}</h2><span>${n} ${n === 1 ? 'family' : 'families'}</span>`;
        c.before(h); lastG = g; lastT = null; seenG.add(sl);
      }
      // type label rides on the first card of each type, so small types share a row
      if (t !== lastT && (genres[g]?.[2].length || 0) > 1) {
        c.classList.add('t-first'); c.dataset.tlabel = `${t} · ${counts[t]}`;
      }
      lastT = t;
    });
    chips.forEach(a => a.hidden = !seenG.has(a.dataset.gchip));
    headRows();
  }
  // Only rows that start a type get heading space, and a type's rule runs on only beside its own heading.
  function headRows() {
    const shown = [...grid.querySelectorAll('.card')].filter(c => !c.hidden);
    shown.forEach(c => c.classList.remove('r-head', 't-run'));
    if (!grid.classList.contains('grouped')) return;
    const rows = new Map();
    shown.forEach(c => { const y = c.offsetTop; rows.set(y, [...(rows.get(y) || []), c]); });
    rows.forEach(row => {
      if (!row.some(c => c.classList.contains('t-first'))) return;
      let named = false;
      row.forEach(c => { c.classList.add('r-head'); named = named || c.classList.contains('t-first'); if (named) c.classList.add('t-run'); });
    });
  }
  // fade the edge of the type chips while more of them wait to the right
  const chipRow = document.querySelector('[data-genres]');
  const chipEdge = () => chipRow?.classList.toggle('more', chipRow.scrollWidth - chipRow.clientWidth - chipRow.scrollLeft > 8);
  chipRow?.addEventListener('scroll', chipEdge, { passive: true });
  addEventListener('resize', chipEdge);
  requestAnimationFrame(chipEdge);
  let cols = 0;
  addEventListener('resize', () => {
    const n = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    if (n !== cols) { cols = n; headRows(); }
  });
  const count = document.querySelector('[data-count]');
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hay = Object.fromEntries(data.families.map(f => [f.id, norm([f.name, f.maker, f.cat, f.need, f.choose, f.summary, f.modelNames.join(' '), f.spaces.join(' ')].join(' '))]));
  // search: everyday words, model codes and small typos all find the right family
  const SYN = {chair: ['seating', 'chair'], chairs: ['seating', 'chair'], sit: ['height-adjustable', 'height adjustable', 'sit'], stand: ['height-adjustable', 'height adjustable', 'stand'],
    standing: ['height-adjustable', 'height adjustable'], laboratory: ['lab'], labs: ['lab'], esd: ['esd', 'electrostatic'], acoustic: ['acoustic'], sound: ['acoustic'],
    soundproof: ['acoustic', 'booth'], phone: ['booth', 'phone'], pod: ['booth', 'pod'], light: ['light'], lamp: ['light'], power: ['power'], sofa: ['lounge', 'sofa'],
    couch: ['lounge', 'sofa'], whiteboard: ['whiteboard', 'board'], divider: ['divider', 'privacy'], partition: ['divider', 'privacy', 'panel'], sign: ['sign'], hospital: ['healthcare'],
    medical: ['healthcare'], school: ['education'], classroom: ['education', 'training'], office: ['corporate', 'office'], outdoor: ['outdoor', 'exterior'], umbrella: ['umbrella', 'shade'],
    mouse: ['mouse', 'pointing'], stool: ['stool'], bench: ['bench'], table: ['table'], desk: ['desk'], workstation: ['workstation', 'benching', 'desk']};
  const codes = Object.fromEntries(data.families.map(f => [f.id, f.modelNames.map(m => norm(m).replace(/[^a-z0-9]/g, '')).filter(c => /\d/.test(c))]));
  const words = [...new Set(Object.values(hay).join(' ').split(/[^a-z0-9-]+/).filter(w => w.length > 3))];
  const near = (a, b) => { // one edit apart (typo)
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, d = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++d > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
    return d + (a.length - i) + (b.length - j) <= 1;
  };
  const fixCache = {};
  const fix = t => fixCache[t] ??= (t.length >= 5 ? words.find(w => near(t, w) || near(t, w.replace(/s$/, ''))) : null);
  function hit(id, t) {
    const h = hay[id];
    if (h.includes(t)) return true;
    const base = t.replace(/(es|s)$/, '');
    if (base.length > 2 && h.includes(base)) return true;
    if ((SYN[t] || SYN[base] || []).some(x => h.includes(x))) return true;
    const tc = t.replace(/[^a-z0-9]/g, '');
    if (/\d/.test(tc) && tc.length >= 3) { // model codes: TY64a8 finds Truly (TY6..), OM5EX finds OM5-EX
      if (codes[id].some(c => c.includes(tc) || tc.includes(c) || (c.slice(0, 3) === tc.slice(0, 3) && /^[a-z]+\d/.test(tc.slice(0, 3))))) return true;
    }
    const f = fix(t);
    return !!f && h.includes(f);
  }

  // compare checkboxes
  const picked = new Set();
  cards.forEach(c => {
    const label = document.createElement('label');
    label.className = 'pick';
    label.innerHTML = `<input type="checkbox">Select<span class="vh"> ${byId[c.dataset.id].name}</span>`;
    c.append(label);
    label.querySelector('input').addEventListener('change', e => {
      if (e.target.checked) {
        if (picked.size >= 3) { e.target.checked = false; announce('You can compare up to 3 at a time'); return; }
        picked.add(c.dataset.id);
      } else picked.delete(c.dataset.id);
      save(); updateBar();
    });
  });

  function readUrl() {
    const p = new URLSearchParams(location.search);
    for (const el of form.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') el.checked = p.get(el.name) === '1';
      else if (p.has(el.name)) el.value = p.get(el.name);
    }
  }
  function apply(push) {
    const fd = new FormData(form);
    const q = norm(fd.get('q')).trim();
    const terms = q.split(/\s+/).filter(Boolean);
    let n = 0;
    cards.forEach(c => {
      const f = byId[c.dataset.id];
      const ok = (!fd.get('space') || f.spaces.includes(fd.get('space')))
        && (!fd.get('cat') || f.cat === fd.get('cat'))
        && (!fd.get('maker') || f.makerSlug === fd.get('maker'))
        && (!fd.get('cad') || f.cad)
        && (!fd.get('price') || f.price)
        && terms.every(t => hit(f.id, t));
      c.hidden = !ok;
      if (ok) n++;
    });
    // a search that names a model code shows that model on the card and links straight to it
    cards.forEach(c => {
      let tag = c.querySelector('.card-match');
      const f = byId[c.dataset.id];
      const hitModel = c.hidden ? null : terms.map(t => t.replace(/[^a-z0-9]/g, '')).filter(t => t.length >= 3 && /\d/.test(t))
        .map(t => f.modelNames.find(m => norm(m).replace(/[^a-z0-9]/g, '') === t)).find(Boolean);
      if (!hitModel) { if (tag) tag.remove(); return; }
      if (!tag) { tag = document.createElement('a'); tag.className = 'card-match'; c.append(tag); }
      tag.href = `${f.id}/index.html?m=${encodeURIComponent(hitModel)}`;
      tag.innerHTML = `Exact model <b>${hitModel.replace(/[&<>]/g, '')}</b> <span aria-hidden="true">→</span><span class="vh"> in ${f.name.replace(/[&<>]/g, '')}</span>`;
    });
    // an exact model code gets one full-width answer: that model's photo, its family and a direct link
    const exactT = terms.map(t => t.replace(/[^a-z0-9]/g, '')).filter(t => t.length >= 3 && /\d/.test(t));
    let ex = null;
    for (const c of cards) {
      if (c.hidden) continue;
      const f = byId[c.dataset.id];
      const i = f.modelNames.findIndex(m => exactT.includes(norm(m).replace(/[^a-z0-9]/g, '')));
      if (i >= 0) { ex = {f, i, c}; break; }
    }
    let box = document.querySelector('[data-exact]');
    if (!box) { box = document.createElement('section'); box.className = 'exact'; box.dataset.exact = ''; box.setAttribute('aria-label', 'Exact model match'); grid.before(box); }
    box.hidden = !ex;
    grid.classList.toggle('has-exact', !!ex && n === 1);
    document.querySelector('.lib-tools')?.classList.toggle('lone', n <= 1);
    if (ex && box.dataset.code !== ex.f.modelNames[ex.i]) window.calTrack?.('search_exact_model', {product_id: ex.f.id, model: ex.f.modelNames[ex.i]});
    box.dataset.code = ex ? ex.f.modelNames[ex.i] : '';
    if (ex) {
      const {f, i} = ex, code = f.modelNames[i], [desc, im] = (f.mi && f.mi[i]) || ['', ''];
      const e = s => String(s).replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
      const src = im ? `media/${f.id}/${im}` : f.img;
      const href = `${f.id}/index.html?m=${encodeURIComponent(code)}`;
      box.innerHTML = `<a class="exact-media" href="${e(href)}" tabindex="-1" aria-hidden="true"><img src="${e(src)}" alt="" loading="lazy"></a>
        <div class="exact-text"><p class="exact-k">Exact model match</p><h2><a href="${e(href)}">${e(code)}</a></h2>
        <p class="exact-d">${e(desc ? desc[0].toUpperCase() + desc.slice(1) : f.cat)}</p><p class="exact-f">${e(f.maker)} · ${e(f.name)}</p>
        <p class="exact-act"><a class="btn" href="${e(href)}">View ${e(code)} <span aria-hidden="true">→</span></a>
        <a class="textlink" href="${e(f.id)}/index.html">All ${f.models} ${e(f.name)} models</a></p></div>
        <dl class="exact-facts"><div><dt>Best for</dt><dd>${e(f.need)}</dd></div>${f.docs.length ? `<div><dt>Files</dt><dd>${e(f.docs.slice(0, 4).join(', '))}</dd></div>` : ''}${f.certs.length ? `<div><dt>Certifications</dt><dd>${e(f.certs.join(', '))}</dd></div>` : ''}</dl>`;
    }
    // best matches first while searching: name, then model code, then category; the curated order otherwise
    const score = c => { const f = byId[c.dataset.id], nm = norm(f.name + ' ' + f.maker), ct = norm(f.cat);
      return terms.reduce((s, t) => s + (nm.includes(t) ? 4 : 0) + (codes[f.id].some(x => x.startsWith(t.replace(/[^a-z0-9]/g, ''))) ? 3 : 0) + (ct.includes(t.replace(/s$/, '')) ? 2 : 0) + ((SYN[t] || []).some(x => x !== t && (nm.includes(x) || ct.includes(x))) ? 3 : 0), 0); };
    const order = terms.length ? [...cards].sort((a, b) => score(b) - score(a) || cards.indexOf(a) - cards.indexOf(b)) : cards;
    if (order.some((c, i) => grid.children[i] !== c)) order.forEach(c => grid.append(c));
    if (ex && n === 1) count.textContent = '1 exact model match';
    else count.textContent = n === data.families.length ? `${n} families` : `${n} of ${data.families.length} ${data.families.length === 1 ? 'family' : 'families'}`;
    if (!n && !ex) count.textContent += '. Try fewer filters, or ask Cal: support@omcal.com';
    const p = new URLSearchParams();
    for (const [k, v] of fd) if (v && v !== 'on') p.set(k, v); else if (v === 'on') p.set(k, '1');
    const url = location.pathname + (p.size ? '?' + p : '');
    if (push) history.replaceState(null, '', url);
    regroup();
  }
  // filters: open on desktop, a collapsible sheet on phones; count active filters; Clear only when needed
  const fmore = form.querySelector('[data-fmore]'), fclear = form.querySelector('.f-clear'), fcount = form.querySelector('[data-fcount]');
  if (fmore && matchMedia('(min-width:701px)').matches) fmore.open = true;
  function filterState() {
    const fd = new FormData(form); let n = 0;
    for (const [k, v] of fd) if (k !== 'q' && v) n++;
    if (fcount) fcount.textContent = n ? `(${n})` : '';
    if (fclear) fclear.hidden = !(n || fd.get('q'));
  }
  form.addEventListener('input', filterState);
  form.addEventListener('reset', () => setTimeout(filterState));
  // compare mode: selection controls only appear after "Compare products"
  const cmpBtn = document.querySelector('[data-cmp-mode]');
  cmpBtn?.addEventListener('click', () => {
    const on = cmpBtn.getAttribute('aria-pressed') !== 'true';
    cmpBtn.setAttribute('aria-pressed', String(on)); grid.classList.toggle('cmp-on', on);
    cmpBtn.textContent = on ? 'Done comparing' : 'Select to compare';
    count.textContent = on ? 'Select up to 3 products to compare' : count.textContent;
    if (!on) setTimeout(() => apply(false), 0);
  });
  // sort
  const sortSel = document.querySelector('[data-sort]');
  const orig = cards.slice();
  sortSel?.addEventListener('change', () => {
    const v = sortSel.value, by = f => byId[f.dataset.id];
    const list = v === 'az' ? cards.slice().sort((a, b) => by(a).name.localeCompare(by(b).name))
      : v === 'maker' ? cards.slice().sort((a, b) => by(a).maker.localeCompare(by(b).maker) || by(a).name.localeCompare(by(b).name)) : v === 'featured' ? featured : orig;
    list.forEach(c => grid.append(c));
    regroup();
  });
  readUrl();
  apply(false);
  filterState();
  form.addEventListener('input', () => apply(true));
  form.addEventListener('submit', e => e.preventDefault());
  form.addEventListener('reset', () => setTimeout(() => apply(true)));

  // compare
  const bar = document.querySelector('[data-compare]');
  const dlg = document.querySelector('.compare-dialog');
  function updateBar() {
    bar.hidden = picked.size === 0;
    bar.querySelector('[data-compare-n]').textContent = picked.size;
  }
  function announce(msg) { count.textContent = msg; setTimeout(() => apply(false), 2500); }
  function save() { try { localStorage.setItem('cal-compare', JSON.stringify([...picked])); } catch {} }
  bar.querySelector('[data-compare-clear]').addEventListener('click', () => {
    picked.clear(); grid.querySelectorAll('.pick input').forEach(i => (i.checked = false)); save(); updateBar();
  });
  bar.querySelector('[data-compare-open]').addEventListener('click', () => {
    const fs = [...picked].map(id => byId[id]);
    const SP = {corporate: 'Corporate', healthcare: 'Healthcare', education: 'Education', labs: 'Labs', esd: 'ESD', government: 'Government', publicspaces: 'Public spaces'};
    const row = (label, fn) => `<tr><th scope="row">${label}</th>${fs.map(f => `<td>${fn(f)}</td>`).join('')}</tr>`;
    const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
    dlg.querySelector('[data-compare-body]').innerHTML = `<div style="overflow-x:auto"><table class="cmp"><thead><tr><th></th>${fs.map(f => `<th scope="col">${f.img ? `<img src="${e(f.img)}" alt="">` : ''}<br><a href="${e(f.id)}/index.html">${e(f.name)}</a><br><small>${e(f.maker)}</small></th>`).join('')}</tr></thead><tbody>
      ${row('Type', f => e(f.cat))}
      ${row('The need', f => e(f.need))}
      ${row('Choose it when', f => e(f.choose))}
      ${row('Tradeoff', f => e(f.tradeoff))}
      ${row('Models', f => f.models || 'Ask Cal')}
      ${row('Spaces', f => f.spaces.map(s => SP[s]).join(', '))}
      ${row('Certifications', f => e(f.certs.join(', ') || 'Not published on this family'))}
      ${row('Files', f => e(f.docs.join(', ') || 'On request'))}
      ${row('', f => `<button class="btn" type="button" data-add-cmp="${e(f.id)}">Add to board</button>`)}
    </tbody></table></div>`;
    dlg.showModal();
  });
  dlg.addEventListener('click', e => {
    if (e.target.closest('[data-compare-close]')) dlg.close();
    const a = e.target.closest('[data-add-cmp]');
    if (a && window.calBoard) window.calBoard.add(a.dataset.addCmp, '', '');
  });
  // picks made on family pages (or a shared ?compare= link) carry over
  const fromUrl = new URLSearchParams(location.search).get('compare');
  let start = [];
  try { start = fromUrl ? fromUrl.split(',') : (JSON.parse(localStorage.getItem('cal-compare')) || []); } catch {}
  start.filter(id => byId[id]).slice(0, 3).forEach(id => {
    picked.add(id);
    const i = grid.querySelector(`.card[data-id="${CSS.escape(id)}"] .pick input`);
    if (i) i.checked = true;
  });
  save(); updateBar();
  if (picked.size && cmpBtn) cmpBtn.click();
  if (fromUrl && picked.size) bar.querySelector('[data-compare-open]').click();
})();
