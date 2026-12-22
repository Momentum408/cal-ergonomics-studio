// Project board: a shortlist that clients and designers build while browsing
// the spaces. Stored in this browser (localStorage); can be shared as a link,
// copied, downloaded as CSV, printed to PDF or emailed to Cal Ergonomics.
// Analytics hooks, no vendor: window.calTrack records events in window.calEvents and fires a
// 'cal:track' DOM event. Nothing is sent anywhere until Cal picks a tool and a consent banner.
// Properties never include project names, notes or personal details (docs/refinement/analytics-events.md).
window.calTrack = window.calTrack || ((name, props = {}) => {
  const d = {event: name, ...props, ts: Date.now()};
  (window.calEvents = window.calEvents || []).push(d);
  document.dispatchEvent(new CustomEvent('cal:track', {detail: d}));
});
(() => {
  const KEY = 'cal-project-board-v1', DEFAULT_PV = 'OM Seating July 2026 list pricing';
  const EMAIL = 'support@omcal.com';
  const products = window.calProducts || {};
  const spaces = window.calSpaces || {};
  const base = new URL('.', document.currentScript.src);
  // Links handed to clients always point at the deployed site, also from a local preview.
  const publicURL = href => {
    const url = new URL(href);
    if (/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(url.hostname)) return 'https://momentum408.github.io/cal-ergonomics-studio' + url.pathname + url.search + url.hash;
    return url.href;
  };
  let items = load();
  const listeners = new Set();

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {}
    render();
    listeners.forEach(fn => fn(items));
  }
  // A configured chair (item.cfg) is its own line: two different Truly builds in one room stay separate.
  const keyOf = item => item.id + '|' + (item.space || '') + '|' + (item.cfg ? item.cfg.spec : '');
  // opening a line to configure it keeps its room and quantity, and remembers which line to update
  const openHref = item => {
    const c = item.cfg, raw = new URL((c && c.link) || products[item.id].url || `../products/${item.id}/index.html`, base);
    // always this site, also when the line was saved from another copy of it
    const own = raw.href.match(/^https?:\/\/[^?#]*?\/((?:products|catalogue)\/[^?#]*.*)$/), url = own ? new URL('../' + own[1], base) : raw;
    if (c && /^Model selected/.test(c.pv || '')) url.hash = 'builder';
    if (/\/(products|catalogue)\//.test(url.pathname)) { url.searchParams.set('qty', item.qty); if (item.space) url.searchParams.set('room', item.space); url.searchParams.set('line', keyOf(item)); }
    return url.href;
  };
  const has = (id, space) => items.some(item => item.id === id && item.space === space && !item.cfg);
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const headOf = c => c.head || (c.opts || []).slice(0, 4).map(([, v]) => v).join(' · ');
  const unitsWord = (n, kind) => n + ' ' + (/chair|seat|stool/i.test(kind || '') ? (n === 1 ? 'chair' : 'chairs') : (n === 1 ? 'unit' : 'units'));
  const cfgOk = c => c && typeof c.spec === 'string' && (c.opts === undefined || Array.isArray(c.opts)) && (c.unit == null || Number.isFinite(+c.unit));
  const priced = c => c && c.unit != null && Number.isFinite(+c.unit);

  function add(id, space, zone) {
    if (!products[id]) return;
    const found = items.find(item => item.id === id && item.space === space && !item.cfg);
    if (found) found.qty += 1;
    else items.push({id, space, zone: zone || '', qty: 1, note: ''});
    save();
    window.calTrack('board_add', {product_id: id, configured: false});
    toast(`${products[id].name} added to your project board`);
  }

  // Configured products (from the catalogue customizer) are written straight into the same storage.
  // `line` is the key of the board line this configuration was opened from: that line is updated in place, with its note.
  function addConfigured(id, space, zone, qty, cfg, line) {
    if (!products[id] || !cfgOk(cfg)) return;
    const old = line ? items.findIndex(item => keyOf(item) === line) : -1;
    if (old >= 0) {
      const [was] = items.splice(old, 1), next = {...was, space, zone: space === was.space ? was.zone : '', qty: qty || 1, cfg};
      const twin = items.find(item => keyOf(item) === keyOf(next));
      if (twin) twin.qty += next.qty; else items.splice(old, 0, next);
      window.calTrack('board_add', {product_id: id, configured: true, model: cfg.spec});
      save();
      toast(`${cfg.title || products[id].name} updated on your project board`);
      return;
    }
    const probe = {id, space, cfg}, found = items.find(item => keyOf(item) === keyOf(probe));
    if (found) found.qty += qty || 1;
    else items.push({id, space, zone: zone || '', qty: qty || 1, note: '', cfg});
    window.calTrack('board_add', {product_id: id, configured: true, model: cfg.spec});
    save();
    toast(found ? `${cfg.title || products[id].name}: quantity now ${found.qty}` : `${cfg.title || products[id].name} added to your project board`);
  }

  // Shared links carry the board in ?board=… so a designer can hand a list to a client.
  function encode() {
    // links carry codes, not descriptions: [spec, unit, headline, date(, price list)]; the option list, title and reopen link are rebuilt on arrival
    const lean = c => { const a = [c.spec, c.unit, c.head || '', c.at || '']; if (c.pv && c.pv !== DEFAULT_PV) a.push(c.pv); if (typeof c.img === 'string' && c.img.includes('/products/media/')) { if (a.length === 4) a.push(''); a.push(c.img.split('/products/media/')[1]); } return a; };
    const trim = a => { while (a.length && (a[a.length - 1] === '' || a[a.length - 1] == null)) a.pop(); return a; };
    const compact = items.map(i => trim(i.cfg ? [i.id, i.space, i.zone, i.qty, i.note, lean(i.cfg)] : [i.id, i.space || '', i.zone || '', i.qty, i.note || '']));
    return btoa(unescape(encodeURIComponent(JSON.stringify(compact)))).replace(/=+$/, '');
  }
  function importShared() {
    const params = new URLSearchParams(location.search);
    const shared = params.get('board');
    if (!shared) return;
    // the project name travels with the board link; a name already typed here is kept
    const pn = (params.get('project') || '').slice(0, 80);
    if (pn && !projectName.value.trim()) { projectName.value = pn; try { localStorage.setItem(KEY + '-name', pn); } catch {} }
    try {
      const rows = JSON.parse(decodeURIComponent(escape(atob(shared))));
      let added = 0;
      for (let [id, space = '', zone = '', qty, note = '', cfg] of rows) {
        const item = {id, space, zone, qty: Math.max(1, +qty || 1), note: note || ''};
        if (Array.isArray(cfg)) { const [spec, unit, head, at, pv, img] = cfg; cfg = {...(typeof img === 'string' && /^[\w\/.-]+\.webp$/.test(img) ? {img: new URL('../products/media/' + img, base).pathname} : {}), spec: String(spec || ''), unit: unit == null || unit === '' ? null : +unit, head: head || '', at: at || '', pv: pv || DEFAULT_PV, title: ((products[id] && products[id].name) || '') + ' ' + String(spec || '').split('-')[0]}; }
        if (cfgOk(cfg)) { item.cfg = cfg; if (!cfg.opts) cfg.opts = []; if (!cfg.link && !priced(cfg) && products[id]) cfg.link = publicURL(new URL((window.calCatalog?.families || []).some(f => f.id === id) ? `../products/${id}/index.html?m=${encodeURIComponent(cfg.spec)}` : products[id].url, base).href); if (!cfg.link) cfg.link = publicURL(new URL(`catalogue/index.html?ref=${encodeURIComponent(cfg.spec)}&qty=${item.qty}#${id}/inspect`, document.baseURI).href); }
        if (!products[id] || items.some(other => keyOf(other) === keyOf(item))) continue;
        items.push(item); added++;
      }
      params.delete('board'); params.delete('project');
      history.replaceState(null, '', location.pathname + (params.size ? '?' + params : '') + location.hash);
      save();
      if (added) toast(`${added} shared item${added > 1 ? 's' : ''} added to your project board`);
    } catch {}
  }

  const rows = () => items.map(item => {
    const product = products[item.id];
    return {
      space: spaces[item.space] ? spaces[item.space].name : '',
      zone: item.zone, maker: product.maker, name: item.cfg ? item.cfg.title : product.name, kind: product.kind,
      qty: item.qty, note: item.note, url: item.cfg ? item.cfg.link : product.url,
      ref: item.cfg ? item.cfg.spec : '', head: item.cfg ? headOf(item.cfg) : '', options: item.cfg ? (item.cfg.opts || []).map(([k, v]) => k + ': ' + v).join('; ') : '',
      unit: priced(item.cfg) ? +item.cfg.unit : null, ext: priced(item.cfg) ? +item.cfg.unit * item.qty : null,
      source: item.cfg ? item.cfg.pv : '', date: item.cfg ? item.cfg.at : ''
    };
  });
  // what the rep receives: complete configurations, chosen models without options, families without a model
  function readiness() {
    const r = {full: 0, ref: 0, fam: 0};
    for (const item of items) item.cfg ? (/^Model selected/.test(item.cfg.pv || '') ? r.ref++ : r.full++) : r.fam++;
    return r;
  }
  // One set of totals for the screen, text, CSV, email and print, so every handoff agrees.
  function totals() {
    const all = rows(), priced = all.filter(r => r.unit != null), open = all.filter(r => r.unit == null);
    return {lines: all.length, units: all.reduce((s, r) => s + r.qty, 0), subtotal: priced.reduce((s, r) => s + r.ext, 0), priced, open};
  }
  function asText() {
    const lines = rows().map(r => `${r.qty} × ${r.name} (${r.maker}, ${r.kind})${r.space ? ` · ${r.space}${r.zone ? ' / ' + r.zone : ''}` : ''}${r.note ? ` · Note: ${r.note}` : ''}` +
      (r.ref && /^Model selected/.test(r.source) ? `\n    Model reference: ${r.head} (options not chosen yet; price on request)\n    ${publicURL(r.url)}` : r.ref ? `\n    ${r.head}\n    Configuration reference: ${r.ref}\n    ${r.options}\n    ${r.unit != null ? `List ${money(r.unit)} each, ${money(r.ext)} for ${r.qty} · ` : 'Price on request · '}${r.source} · configured ${r.date}\n    ${publicURL(r.url)}` : '\n    Family only: model not chosen yet (your rep can help; price on request)'));
    const t = totals();
    lines.push('', `${t.lines} product line${t.lines === 1 ? '' : 's'} · ${t.units} unit${t.units === 1 ? '' : 's'}`);
    if (t.priced.length) lines.push(`Configured list subtotal: ${money(t.subtotal)} (public list estimate, not a dealer quote).`);
    if (t.open.length) lines.push(`Not in the subtotal (${t.open.length} unpriced line${t.open.length === 1 ? '' : 's'}): ${t.open.map(r => r.name + ' × ' + r.qty).join(', ')}.`);
    return lines.join('\n');
  }
  function asCSV() {
    const cell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const head = ['Space', 'Zone', 'Manufacturer', 'Product', 'Type', 'Quantity', 'Configuration reference', 'Options', 'Unit list (USD)', 'Extended list (USD)', 'Price source', 'Configured on', 'Notes', 'Link'];
    const t = totals();
    const body = rows().map(r => [r.space, r.zone, r.maker, r.name, r.kind, r.qty, r.ref, r.options, r.unit ?? '', r.ext ?? 'Price on request', r.source, r.date, r.note, publicURL(r.url)]);
    const foot = [['', '', '', 'Configured list subtotal', '', t.units, '', '', '', t.subtotal, 'Public list estimate, not a dealer quote', '', t.open.length ? 'Unpriced: ' + t.open.map(r => r.name + ' × ' + r.qty).join(', ') : '', '']];
    return [head, ...body, ...foot].map(line => line.map(cell).join(',')).join('\r\n');
  }

  // Interface: a floating button and a dialog.
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'board-fab';
  button.innerHTML = '<span>Project board</span><b>0</b>';
  const dialog = document.createElement('dialog');
  dialog.className = 'board';
  dialog.setAttribute('aria-labelledby', 'board-title');
  dialog.innerHTML = `
    <div class="board-head"><div><p>Saved in this browser</p><h2 id="board-title">Project board</h2></div><button type="button" class="board-close">Close</button></div>
    <label class="board-project">Project name <input type="text" placeholder="e.g. Valley Clinic, 2nd floor" autocomplete="off"></label>
    <div class="board-list"></div>
    <div class="board-summary" aria-live="polite"></div>
    <p class="board-empty">Nothing here yet. Tap a piece of furniture in any space and choose <b>Add to project board</b>.</p>
    <div class="board-actions">
      <button type="button" data-act="review" class="board-primary" aria-describedby="board-mail-note">Review quote request</button>
      <details class="board-more"><summary>Share &amp; export</summary><div class="board-menu">
      <button type="button" data-act="share">Copy share link</button>
      <button type="button" data-act="copy">Copy as text</button>
      <button type="button" data-act="csv">Download CSV</button>
      <button type="button" data-act="print">Print / save PDF</button></div></details>
      <button type="button" data-act="clear" class="board-clear">Clear board</button>
    </div>
    <p class="board-mail-note" id="board-mail-note">Shows the request first. Nothing is sent until you send it.</p>
    <section class="board-review" aria-labelledby="board-review-h" hidden>
      <h3 id="board-review-h" tabindex="-1">Review your request</h3>
      <p class="board-review-to">To Cal Ergonomics · <span data-review-subject></span></p>
      <p class="board-review-sum" data-review-sum></p>
      <ol class="board-review-list" data-review-list></ol>
      <details class="board-email"><summary>View exact email text</summary>
        <label class="vh" for="board-review-text">Exact email text</label>
        <textarea id="board-review-text" readonly rows="14"></textarea></details>
      <div class="board-actions board-review-act">
        <p class="board-review-long" data-review-long hidden></p>
        <button type="button" data-act="email" class="board-primary">Open in email app</button>
        <button type="button" data-act="copyreq">Copy request</button>
        <button type="button" data-act="txt">Download as text</button>
        <button type="button" data-act="back" class="board-clear">Back to board</button>
      </div>
      <p class="board-foot">Nothing is sent from this site: your email app opens with this text, and you send it from there. No email app? Copy the request into any email to ${EMAIL}, or call <a href="tel:+14082530985">(408) 253-0985</a>.</p>
    </section>`;
  const live = document.createElement('div');
  live.className = 'board-toast';
  live.setAttribute('role', 'status');
  document.body.append(button, dialog, live);
  const list = dialog.querySelector('.board-list');
  const projectName = dialog.querySelector('.board-project input');
  projectName.value = localStorage.getItem(KEY + '-name') || '';
  projectName.addEventListener('input', () => { try { localStorage.setItem(KEY + '-name', projectName.value); } catch {} });

  let toastTimer = 0;
  function toast(message, undo) {
    (dialog.open ? dialog : document.body).append(live); // a modal dialog makes the page inert, so the toast lives inside it while open
    live.replaceChildren(message);
    if (undo) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Undo';
      b.addEventListener('click', () => { undo(); live.removeAttribute('data-show'); });
      live.append(' ', b);
    }
    live.toggleAttribute('data-show', true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => live.removeAttribute('data-show'), undo ? 6000 : 2600);
  }

  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  function render() {
    const total = items.reduce((sum, item) => sum + item.qty, 0);
    button.querySelector('b').textContent = total;
    button.toggleAttribute('data-filled', total > 0);
    dialog.querySelector('.board-empty').hidden = items.length > 0;
    dialog.querySelectorAll('[data-act]').forEach(el => { if (el.dataset.act !== 'print') el.disabled = !items.length; });
    list.replaceChildren();
    const t = totals(), summary = dialog.querySelector('.board-summary');
    summary.hidden = !items.length;
    const st = readiness(), part = (n, one, many) => n ? `${n} ${n === 1 ? one : many}` : '';
    const ready = [part(st.full, 'full configuration', 'full configurations'), part(st.ref, 'model reference', 'model references'), part(st.fam, 'family needs a model', 'families need a model')].filter(Boolean).join(' · ');
    summary.innerHTML = items.length ? `<p><b>${t.lines} product line${t.lines === 1 ? '' : 's'} · ${t.units} unit${t.units === 1 ? '' : 's'}</b></p><p class="board-ready">${ready}${st.ref || st.fam ? '. Your rep can help complete the specification.' : '.'}</p>` +
      (t.priced.length ? `<p class="board-subtotal"><span>Configured list subtotal</span><b>${money(t.subtotal)}</b></p>` : '') +
      (t.open.length ? `<p class="board-open"><span>${t.priced.length ? `${t.open.length} more line${t.open.length === 1 ? '' : 's'} need a quote (not in the subtotal)` : 'Pricing from your Cal Ergonomics rep'}</span></p>` : '') +
      (t.priced.length ? '<p class="board-fine">Public list estimate from manufacturer list prices, not a dealer quote.</p>' : '') : '';
    const bySpace = new Map();
    for (const item of items) {
      const name = spaces[item.space] ? spaces[item.space].name : 'Unassigned items';
      if (!bySpace.has(name)) bySpace.set(name, []);
      bySpace.get(name).push(item);
    }
    for (const [name, group] of bySpace) {
      const section = document.createElement('section');
      section.innerHTML = `<h3>${name}</h3>`;
      for (const item of group) {
        const product = products[item.id];
        const row = document.createElement('div');
        row.className = 'board-row';
        const c = item.cfg;
        // a configuration's own picture: a 3D snapshot, or the saved model's photo from this site
        const thumb = c && typeof c.thumb === 'string' && c.thumb.startsWith('data:image/') ? c.thumb
          : c && typeof c.img === 'string' && /\/products\/media\/[\w\/.-]+\.webp$/.test(c.img) && new URL(c.img, base).origin === location.origin ? new URL(c.img, base).href : '';
        row.innerHTML = `<figure class="board-thumb"><img src="${thumb || new URL(product.img, base).href}" alt="${thumb ? esc('This configuration: ' + headOf(c)) : ''}" loading="lazy" ${product.cutout || thumb ? 'data-cutout' : ''}>${c && !thumb ? '<figcaption>Family photo</figcaption>' : ''}</figure>
          <div class="board-info"><div class="board-title"><div><p>${product.maker} · ${c ? product.name : esc(item.zone || product.kind)}</p><h4>${c ? esc(headOf(c)) : product.name}</h4></div><button type="button" class="board-remove" aria-label="Remove ${esc(c ? c.title + ', ' + headOf(c) : product.name)}">✕</button></div>
          ${c ? `<p class="board-head-line">${/^Model selected/.test(c.pv || '') ? `<span class="board-kind">Model reference · <a href="${esc(openHref(item))}">Configure options</a></span>` : '<span class="board-kind done">Full configuration</span>'}</p>
          ${priced(c) ? `<p class="board-price"><span>${unitsWord(item.qty, product.kind)} · ${money(c.unit)} each</span><b>${money(c.unit * item.qty)}</b></p>` : `<p class="board-price board-unpriced"><span>${unitsWord(item.qty, product.kind)}</span><b>Price on request</b></p>`}
          ${(c.opts || []).filter(([k]) => k !== 'Model').length ? `<details class="board-cfg"><summary>Configuration reference <code>${esc(c.spec)}</code></summary>${c.opts && c.opts.length ? `<ul>${c.opts.map(([k, v]) => `<li><span>${esc(k)}</span> ${esc(v)}</li>`).join('')}</ul>` : `<p><a href="${esc(openHref(item))}">Open this configuration</a> to see every option.</p>`}<p>${esc(c.pv)} · configured ${esc(c.at)} · <a href="${esc(openHref(item))}">Open configuration</a></p></details>` : ""}` : `<p class="board-price board-unpriced"><span>${unitsWord(item.qty, product.kind)} · <a href="${esc(new URL(product.url || ('../products/' + item.id + '/index.html'), base).href)}">Choose a model</a></span><b>Price on request</b></p>`}
          <details class="board-note-d"${item.note ? ' open' : ''}><summary>${item.note ? 'Note' : 'Add note'}</summary><input type="text" class="board-note" placeholder="Finish, fabric, room…" aria-label="Notes for ${esc(c ? c.title : product.name)}"></details></div>
          <div class="board-qty"><button type="button" aria-label="Fewer ${product.name}">−</button><input type="number" min="1" inputmode="numeric" aria-label="Quantity of ${product.name}"><button type="button" aria-label="More ${product.name}">+</button></div>`;
        const qty = row.querySelector('.board-qty input');
        qty.value = item.qty;
        const note = row.querySelector('.board-note');
        note.value = item.note;
        note.addEventListener('change', () => { item.note = note.value; save(); });
        qty.addEventListener('change', () => { item.qty = Math.max(1, Math.round(+qty.value) || 1); save(); });
        const [less, more] = row.querySelectorAll('.board-qty button');
        less.addEventListener('click', () => { item.qty = Math.max(1, item.qty - 1); save(); });
        more.addEventListener('click', () => { item.qty += 1; save(); });
        row.querySelector('.board-remove').addEventListener('click', () => {
          const at = items.indexOf(item);
          items = items.filter(other => keyOf(other) !== keyOf(item)); save();
          toast(`Removed ${c ? c.title : product.name}`, () => { items.splice(Math.min(at, items.length), 0, item); save(); });
        });
        section.append(row);
      }
      list.append(section);
    }
  }

  // the email handoff: full text when it fits, otherwise totals + board link with the full list on the clipboard
  function emailDraft(title) {
      const url = new URL(location.href);
      url.searchParams.set('board', encode()); if (projectName.value.trim()) url.searchParams.set('project', projectName.value.trim()); url.hash = 'project-board';
      const link = publicURL(url.href), full = `Hello Cal Ergonomics,\n\nI'd like to talk about this project.\n\n${title}\n\n${asText()}\n\nOpen the board: ${link}\n`;
      // long boards: some mail apps cut long links, so the email carries the totals and the board link, and the full list goes to the clipboard
      const t = totals(), short = `Hello Cal Ergonomics,\n\nProject: ${title}\n${t.lines} product line${t.lines === 1 ? '' : 's'} · ${t.units} unit${t.units === 1 ? '' : 's'}${t.priced.length ? `\nConfigured list subtotal: ${money(t.subtotal)}` : ''}${t.open.length ? `\n${t.open.length} additional line${t.open.length === 1 ? '' : 's'} need pricing.` : ''}\n\nPlease review the project board and confirm available options, dealer pricing, freight and lead times.\n\nOpen the complete project board, including configured specifications and available list prices:\n${link}\n`;
      const body = full.length > 1800 ? short : full;
    return {body, full, short, subject: title === 'Project board' ? 'Quote request: project board' : 'Quote request: ' + title};
  }
  // Print is a document of its own (Letter, branded, totals, no form controls), not the dialog with buttons hidden.
  function printHTML(title) {
    const t = totals(), today = new Date().toLocaleDateString('en-US', {year: 'numeric', month: 'long', day: 'numeric'});
    const groups = new Map();
    for (const r of rows()) { const k = r.space || 'Unassigned items'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
    const hy = t => esc(t).replace(/-/g, '-<wbr>');
    // short board ID from the board's contents, printed on every page with the page number
    let h = 2166136261; for (const ch of JSON.stringify(rows().map(r => [r.name, r.ref, r.qty, r.space]))) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
    const boardId = 'PB-' + h.toString(36).toUpperCase().padStart(7, '0').slice(0, 7);
    const body = [...groups].map(([space, list]) => `<table><thead><tr class="room"><th colspan="5">${esc(space)} <span>· ${list.length} line${list.length === 1 ? '' : 's'}</span></th></tr><tr><th>Qty</th><th>Product</th><th>Configuration</th><th class="n">Unit list</th><th class="n">Extended</th></tr></thead><tbody>` +
      list.map(r => `<tr><td>${r.qty}</td><td><b>${esc(r.name)}</b><br><small>${esc(r.maker)} · ${esc(r.zone || r.kind)}</small></td><td>${r.ref ? `<b>${esc(r.head)}</b><br><code>${hy(r.ref)}</code><br><small>${esc(r.source)} · configured ${esc(r.date)}</small>` : '<i>Not configured. Your rep confirms options and price.</i>'}${r.note ? `<br><small>Note: ${esc(r.note)}</small>` : ''}</td><td class="n">${r.unit != null ? money(r.unit) : '—'}</td><td class="n">${r.unit != null ? money(r.ext) : 'On request'}</td></tr>`).join('') + '</tbody></table>').join('');
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)} · Cal Ergonomics project board</title><style>
@page{size:letter;margin:.5in .55in .6in;@bottom-left{content:'${esc(title).replace(/'/g, '’')} · ${boardId}';font:7.5pt system-ui,sans-serif;color:#555}@bottom-right{content:'Page ' counter(page) ' of ' counter(pages);font:7.5pt system-ui,sans-serif;color:#555}}body{font:9.5pt/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2a24;margin:0}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.5pt solid #19392d;padding-bottom:6pt;margin-bottom:10pt}
header p{margin:0;font-size:8.5pt;letter-spacing:.08em;text-transform:uppercase;color:#4c6a55}header h1{margin:1pt 0 0;font-size:15pt}header span{font-size:8.5pt;color:#555;text-align:right}
.sum{display:grid;grid-template-columns:1fr auto;gap:2pt 12pt;border:.75pt solid #c9d1c6;border-radius:4pt;padding:6pt 9pt;margin-bottom:10pt;break-inside:avoid}.sum b{font-size:12pt}.sum .r{text-align:right}
table{width:100%;border-collapse:collapse;margin-top:10pt}thead{display:table-header-group}tr.room th{font-size:10.5pt;letter-spacing:0;text-transform:none;color:#19392d;border-bottom:0;padding:0 4pt 3pt}tr.room span{font-weight:400;font-size:8.5pt;color:#555}th{font-size:7.5pt;text-transform:uppercase;letter-spacing:.05em;text-align:left;color:#555;border-bottom:.75pt solid #999;padding:3pt 4pt}
td{vertical-align:top;padding:5pt 4pt;border-bottom:.5pt solid #d8ddd5}tr{break-inside:avoid}.n{text-align:right;white-space:nowrap}code{font:8pt ui-monospace,Menlo,Consolas,monospace;overflow-wrap:normal;word-break:normal}small{color:#4a564d;font-size:8pt}
footer{margin-top:10pt;padding-top:5pt;border-top:.75pt solid #999;font-size:8pt;color:#555;break-inside:avoid}</style></head><body>
<header><div><p>Cal Ergonomics · Project board</p><h1>${esc(title)}</h1></div><span>${today} · ${boardId}<br>${t.lines} line${t.lines === 1 ? '' : 's'} · ${t.units} unit${t.units === 1 ? '' : 's'}</span></header>
<div class="sum">${t.priced.length ? `<span>Configured list subtotal (${t.priced.length} line${t.priced.length === 1 ? '' : 's'})</span><b class="r">${money(t.subtotal)}</b>` : ''}${t.open.length ? `<span>Not in the subtotal: ${esc(t.open.map(r => r.name + ' × ' + r.qty).join(', '))}</span><span class="r">Price on request</span>` : ''}</div>
${body}
<footer>${rows().some(r => /TB133/.test(r.ref)) ? 'OM offers TB133 only where permitted. Confirm project requirements and local restrictions with Cal Ergonomics before ordering.<br>' : ''}Public list estimate from manufacturer list prices, not a dealer quote. Dealer net pricing, freight, installation and tax are not included. Verify configuration references with your Cal Ergonomics rep before ordering.<br>Cal Ergonomics · 21730 Stevens Creek Blvd, Suite 103, Cupertino, CA 95014 · (408) 253-0985 · ${EMAIL}</footer></body></html>`;
  }
  function printBoard(title) {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    document.body.append(frame);
    const doc = frame.contentDocument; doc.open(); doc.write(printHTML(title)); doc.close();
    frame.contentWindow.focus(); frame.contentWindow.print();
    setTimeout(() => frame.remove(), 1000);
  }

  async function copy(text, message) {
    try { await navigator.clipboard.writeText(text); toast(message); return; } catch {}
    // no clipboard permission (older browsers, embedded views): copy through a selected text box inside the dialog
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:absolute;left:-9999px;top:0';
    (dialog.open ? dialog : document.body).append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
    if (ok) return toast(message);
    const box = dialog.querySelector('#board-review-text');
    if (dialog.open && !dialog.querySelector('.board-review').hidden) { box.value = text; box.closest('details').open = true; box.focus(); box.select(); toast('Text selected: copy it with your keyboard or long-press'); }
    else toast('Copy did not work in this browser. Use Download CSV or Print instead.');
  }
  function review(on, title) {
    const panel = dialog.querySelector('.board-review');
    panel.hidden = !on;
    dialog.querySelectorAll('.board-list, .board-summary, .board-actions:not(.board-review-act), .board-mail-note, .board-project, .board-empty').forEach(el => el.classList.toggle('board-off', on));
    if (on) {
      const {body, subject} = emailDraft(title);
      panel.querySelector('[data-review-subject]').textContent = subject;
      panel.querySelector('textarea').value = body;
      const {short} = emailDraft(title), long = body === short && body !== emailDraft(title).full, n = items.length;
      const note = panel.querySelector('[data-review-long]');
      note.hidden = !long;
      note.textContent = long ? `The email includes a summary and the board link. Copy or download the full request for all ${n} product lines.` : '';
      panel.querySelector('[data-act=email]').textContent = long ? 'Open summary in email app' : 'Open in email app';
      panel.querySelector('[data-act=copyreq]').textContent = 'Copy full request';
      panel.querySelector('[data-act=txt]').textContent = 'Download full request';
      const t = totals(), st = readiness();
      panel.querySelector('[data-review-sum]').textContent = `${t.lines} product line${t.lines === 1 ? '' : 's'} · ${t.units} unit${t.units === 1 ? '' : 's'}` + (projectName.value.trim() ? ` · ${projectName.value.trim()}` : '');
      // the schedule a rep reads: quantity, model, and what is still open, from the same items as the email
      panel.querySelector('[data-review-list]').innerHTML = items.map(item => {
        const p = products[item.id], c = item.cfg;
        const status = !c ? 'Model selection needed' : /^Model selected/.test(c.pv || '') ? 'Options not selected yet' : 'Full configuration' + (c.spec ? ` · ${c.spec}` : '');
        return `<li><b>${item.qty} ×</b> <span><strong>${esc(c ? headOf(c) : p.name)}</strong><small>${esc(p.maker)} · ${esc(c ? p.name : p.kind)}</small><em class="${c && !/^Model selected/.test(c.pv || '') ? 'ok' : ''}">${esc(status)}</em>${item.note ? `<small>Note: ${esc(item.note)}</small>` : ''}</span></li>`;
      }).join('');
      panel.querySelector('h3').focus();
    } else dialog.querySelector('[data-act=review]').focus();
  }
  dialog.addEventListener('click', event => {
    if (event.target === dialog) return dialog.close();
    const act = event.target.closest('[data-act]');
    if (!act) return;
    const title = projectName.value.trim() || 'Project board';
    window.calTrack({share: 'board_share', email: 'quote_handoff', review: 'quote_review', copyreq: 'quote_handoff', txt: 'board_export', copy: 'board_export', csv: 'board_export', print: 'board_export'}[act.dataset.act] || 'board_action',
      {action: act.dataset.act, lines: items.length});
    if (act.dataset.act === 'share') {
      const url = new URL(location.href);
      url.searchParams.set('board', encode()); if (projectName.value.trim()) url.searchParams.set('project', projectName.value.trim()); url.hash = 'project-board';
      copy(publicURL(url.href), 'Share link copied');
    } else if (act.dataset.act === 'copy') copy(`${title}\n\n${asText()}`, 'List copied');
    else if (act.dataset.act === 'review') review(true, title);
    else if (act.dataset.act === 'back') review(false);
    else if (act.dataset.act === 'txt') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([`To: ${EMAIL}\nSubject: ${emailDraft(title).subject}\n\n${emailDraft(title).full}`], {type: 'text/plain'}));
      a.download = title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '-quote-request.txt'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    else if (act.dataset.act === 'copyreq') copy(emailDraft(title).full, 'Request copied. Paste it into an email to ' + EMAIL);
    else if (act.dataset.act === 'csv') {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([asCSV()], {type: 'text/csv'}));
      link.download = title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    } else if (act.dataset.act === 'print') {
      printBoard(title);
    } else if (act.dataset.act === 'email') {
      const {body, full, short, subject} = emailDraft(title);
      // the email stays compact; the full detail is one tap away (Copy list, Print, CSV) instead of a manual paste step
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      toast('Your email app should open with this request. It is not sent until you press Send there.');
    } else if (act.dataset.act === 'clear') {
      if (confirm('Remove everything from your project board?')) { items = []; save(); }
    }
  });
  dialog.querySelector('.board-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { if (!dialog.querySelector('.board-review').hidden) review(false); });
  button.addEventListener('click', () => dialog.showModal());

  if (location.hash === '#project-board') setTimeout(() => dialog.showModal(), 0);
  // another tab changed the board: reload it here so counts and lines agree everywhere
  addEventListener('storage', e => { if (e.key === KEY) { items = load(); render(); listeners.forEach(fn => fn(items)); } });
  dialog.addEventListener('click', e => { if (e.target.closest('.board-menu [data-act]')) dialog.querySelector('.board-more').open = false; });
  window.calBoard = {add, addConfigured, has, printHTML, emailDraft, asText, asCSV, open: () => dialog.showModal(), onChange: fn => listeners.add(fn), get items() { return items; }};
  render();
  importShared();
})();
