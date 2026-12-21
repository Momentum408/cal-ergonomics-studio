// Project board: a shortlist that clients and designers build while browsing
// the spaces. Stored in this browser (localStorage); can be shared as a link,
// copied, downloaded as CSV, printed to PDF or emailed to Cal Ergonomics.
(() => {
  const KEY = 'cal-project-board-v1';
  const EMAIL = 'support@omcal.com';
  const products = window.calProducts || {};
  const spaces = window.calSpaces || {};
  const base = new URL('.', document.currentScript.src);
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
  const has = (id, space) => items.some(item => item.id === id && item.space === space && !item.cfg);
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const cfgOk = c => c && typeof c.spec === 'string' && Array.isArray(c.opts) && Number.isFinite(+c.unit);

  function add(id, space, zone) {
    if (!products[id]) return;
    const found = items.find(item => item.id === id && item.space === space && !item.cfg);
    if (found) found.qty += 1;
    else items.push({id, space, zone: zone || '', qty: 1, note: ''});
    save();
    toast(`${products[id].name} added to your project board`);
  }

  // Configured products (from the catalogue customizer) are written straight into the same storage.
  function addConfigured(id, space, zone, qty, cfg) {
    if (!products[id] || !cfgOk(cfg)) return;
    const probe = {id, space, cfg}, found = items.find(item => keyOf(item) === keyOf(probe));
    if (found) found.qty += qty || 1;
    else items.push({id, space, zone: zone || '', qty: qty || 1, note: '', cfg});
    save();
  }

  // Shared links carry the board in ?board=… so a designer can hand a list to a client.
  function encode() {
    const compact = items.map(i => i.cfg ? [i.id, i.space, i.zone, i.qty, i.note, i.cfg] : [i.id, i.space, i.zone, i.qty, i.note]);
    return btoa(unescape(encodeURIComponent(JSON.stringify(compact)))).replace(/=+$/, '');
  }
  function importShared() {
    const params = new URLSearchParams(location.search);
    const shared = params.get('board');
    if (!shared) return;
    try {
      const rows = JSON.parse(decodeURIComponent(escape(atob(shared))));
      let added = 0;
      for (const [id, space, zone, qty, note, cfg] of rows) {
        const item = {id, space, zone, qty: Math.max(1, +qty || 1), note: note || ''};
        if (cfgOk(cfg)) item.cfg = cfg;
        if (!products[id] || items.some(other => keyOf(other) === keyOf(item))) continue;
        items.push(item); added++;
      }
      params.delete('board');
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
      ref: item.cfg ? item.cfg.spec : '', options: item.cfg ? item.cfg.opts.map(([k, v]) => k + ': ' + v).join('; ') : '',
      unit: item.cfg ? +item.cfg.unit : null, ext: item.cfg ? +item.cfg.unit * item.qty : null,
      source: item.cfg ? item.cfg.pv : '', date: item.cfg ? item.cfg.at : ''
    };
  });
  function asText() {
    const lines = rows().map(r => `${r.qty} × ${r.name} (${r.maker}, ${r.kind})${r.space ? ` · ${r.space}${r.zone ? ' / ' + r.zone : ''}` : ''}${r.note ? ` · Note: ${r.note}` : ''}` +
      (r.ref ? `\n    Configuration reference: ${r.ref}\n    ${r.options}\n    List ${money(r.unit)} each, ${money(r.ext)} for ${r.qty} · ${r.source} · configured ${r.date}\n    ${r.url}` : ''));
    const priced = rows().filter(r => r.ref);
    if (priced.length) lines.push('', `Estimated list for configured items: ${money(priced.reduce((s, r) => s + r.ext, 0))} (public list estimate, not a dealer quote).`);
    return lines.join('\n');
  }
  function asCSV() {
    const cell = value => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const head = ['Space', 'Zone', 'Manufacturer', 'Product', 'Type', 'Quantity', 'Configuration reference', 'Options', 'Unit list (USD)', 'Extended list (USD)', 'Price source', 'Configured on', 'Notes', 'Link'];
    return [head, ...rows().map(r => [r.space, r.zone, r.maker, r.name, r.kind, r.qty, r.ref, r.options, r.unit ?? '', r.ext ?? '', r.source, r.date, r.note, r.url])].map(line => line.map(cell).join(',')).join('\r\n');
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
    <div class="board-head"><div><p>Your shortlist</p><h2 id="board-title">Project board</h2></div><button type="button" class="board-close">Close</button></div>
    <label class="board-project">Project name <input type="text" placeholder="e.g. Valley Clinic, 2nd floor" autocomplete="off"></label>
    <div class="board-list"></div>
    <p class="board-empty">Nothing here yet. Tap a piece of furniture in any space and choose <b>Add to project board</b>.</p>
    <div class="board-actions">
      <button type="button" data-act="email" class="board-primary">Send to Cal Ergonomics</button>
      <button type="button" data-act="share">Copy share link</button>
      <button type="button" data-act="copy">Copy as text</button>
      <button type="button" data-act="csv">Download CSV</button>
      <button type="button" data-act="print">Print / save PDF</button>
      <button type="button" data-act="clear" class="board-clear">Clear</button>
    </div>
    <p class="board-foot">Saved in this browser. Your Cal Ergonomics rep reviews quantities, finishes and lead times with you.</p>`;
  const live = document.createElement('div');
  live.className = 'board-toast';
  live.setAttribute('role', 'status');
  document.body.append(button, dialog, live);
  const list = dialog.querySelector('.board-list');
  const projectName = dialog.querySelector('.board-project input');
  projectName.value = localStorage.getItem(KEY + '-name') || '';
  projectName.addEventListener('input', () => { try { localStorage.setItem(KEY + '-name', projectName.value); } catch {} });

  let toastTimer = 0;
  function toast(message) {
    live.textContent = message;
    live.toggleAttribute('data-show', true);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => live.removeAttribute('data-show'), 2600);
  }

  const esc = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
  function render() {
    const total = items.reduce((sum, item) => sum + item.qty, 0);
    button.querySelector('b').textContent = total;
    button.toggleAttribute('data-filled', total > 0);
    dialog.querySelector('.board-empty').hidden = items.length > 0;
    dialog.querySelectorAll('[data-act]').forEach(el => { if (el.dataset.act !== 'print') el.disabled = !items.length; });
    list.replaceChildren();
    const bySpace = new Map();
    for (const item of items) {
      const name = spaces[item.space] ? spaces[item.space].name : 'Other';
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
        row.innerHTML = `<img src="${new URL(product.img, base).href}" alt="" loading="lazy" ${product.cutout ? 'data-cutout' : ''}>
          <div class="board-info"><p>${product.maker} · ${item.zone || product.kind}</p><h4>${item.cfg ? esc(item.cfg.title) : product.name}</h4>${item.cfg ? `<p class="board-cfg"><code>${esc(item.cfg.spec)}</code><br>${esc(item.cfg.opts.slice(0, 6).map(([k, v]) => v).join(' · '))}<br>List ${money(item.cfg.unit)} each · <b>${money(item.cfg.unit * item.qty)}</b> · ${esc(item.cfg.pv)} · configured ${esc(item.cfg.at)} · <a href="${esc(item.cfg.link)}">Open configuration</a></p>` : ''}
          <input type="text" class="board-note" placeholder="Notes: finish, fabric, room…" aria-label="Notes for ${product.name}"></div>
          <div class="board-qty"><button type="button" aria-label="Fewer ${product.name}">−</button><input type="number" min="1" inputmode="numeric" aria-label="Quantity of ${product.name}"><button type="button" aria-label="More ${product.name}">+</button></div>
          <button type="button" class="board-remove" aria-label="Remove ${product.name}">✕</button>`;
        const qty = row.querySelector('.board-qty input');
        qty.value = item.qty;
        const note = row.querySelector('.board-note');
        note.value = item.note;
        note.addEventListener('change', () => { item.note = note.value; save(); });
        qty.addEventListener('change', () => { item.qty = Math.max(1, Math.round(+qty.value) || 1); save(); });
        const [less, more] = row.querySelectorAll('.board-qty button');
        less.addEventListener('click', () => { item.qty = Math.max(1, item.qty - 1); save(); });
        more.addEventListener('click', () => { item.qty += 1; save(); });
        row.querySelector('.board-remove').addEventListener('click', () => { items = items.filter(other => keyOf(other) !== keyOf(item)); save(); });
        section.append(row);
      }
      list.append(section);
    }
  }

  async function copy(text, message) {
    try { await navigator.clipboard.writeText(text); toast(message); }
    catch { prompt('Copy this:', text); }
  }
  dialog.addEventListener('click', event => {
    if (event.target === dialog) return dialog.close();
    const act = event.target.closest('[data-act]');
    if (!act) return;
    const title = projectName.value.trim() || 'Project board';
    if (act.dataset.act === 'share') {
      const url = new URL(location.href);
      url.searchParams.set('board', encode());
      copy(url.href, 'Share link copied');
    } else if (act.dataset.act === 'copy') copy(`${title}\n\n${asText()}`, 'List copied');
    else if (act.dataset.act === 'csv') {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([asCSV()], {type: 'text/csv'}));
      link.download = title.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    } else if (act.dataset.act === 'print') {
      document.body.toggleAttribute('data-printing-board', true);
      window.print();
      document.body.removeAttribute('data-printing-board');
    } else if (act.dataset.act === 'email') {
      const url = new URL(location.href);
      url.searchParams.set('board', encode());
      const body = `Hello Cal Ergonomics,\n\nI'd like to talk about this project.\n\n${title}\n\n${asText()}\n\nOpen the board: ${url.href}\n`;
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent('Project board: ' + title)}&body=${encodeURIComponent(body)}`;
    } else if (act.dataset.act === 'clear') {
      if (confirm('Remove everything from your project board?')) { items = []; save(); }
    }
  });
  dialog.querySelector('.board-close').addEventListener('click', () => dialog.close());
  button.addEventListener('click', () => dialog.showModal());

  if (location.hash === '#project-board') setTimeout(() => dialog.showModal(), 0);
  window.calBoard = {add, addConfigured, has, open: () => dialog.showModal(), onChange: fn => listeners.add(fn), get items() { return items; }};
  render();
  importShared();
})();
