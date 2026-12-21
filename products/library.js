// Product library: search, filters (kept in the URL), compare up to 3 families.
(() => {
  const data = window.calCatalog;
  const form = document.querySelector('[data-filters]');
  const grid = document.querySelector('[data-grid]');
  if (!data || !form || !grid) return;
  const byId = Object.fromEntries(data.families.map(f => [f.id, f]));
  const cards = [...grid.querySelectorAll('.card')];
  const count = document.querySelector('[data-count]');
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const hay = Object.fromEntries(data.families.map(f => [f.id, norm([f.name, f.maker, f.cat, f.need, f.choose, f.summary, f.modelNames.join(' '), f.spaces.join(' ')].join(' '))]));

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
        && terms.every(t => hay[f.id].includes(t));
      c.hidden = !ok;
      if (ok) n++;
    });
    count.textContent = n === data.families.length ? `${n} families` : `${n} of ${data.families.length} ${data.families.length === 1 ? 'family' : 'families'}`;
    if (!n) count.textContent += '. Try fewer filters, or ask Cal: support@omcal.com';
    const p = new URLSearchParams();
    for (const [k, v] of fd) if (v && v !== 'on') p.set(k, v); else if (v === 'on') p.set(k, '1');
    const url = location.pathname + (p.size ? '?' + p : '');
    if (push) history.replaceState(null, '', url);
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
      : v === 'maker' ? cards.slice().sort((a, b) => by(a).maker.localeCompare(by(b).maker) || by(a).name.localeCompare(by(b).name)) : orig;
    list.forEach(c => grid.append(c));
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
