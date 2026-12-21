// Family page behaviour: unit toggle, project board buttons and the OM spec builder.
(() => {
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

  // ---- add to board (plain family or a named model)
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-add]');
    if (!b || !board()) return;
    const model = b.dataset.model;
    if (model && board().addConfigured) {
      board().addConfigured(b.dataset.add, '', '', 1, {spec: model, title: model, opts: [['Model', model]], at: window.calCatalog?.sourced, link: location.pathname});
    } else {
      board().add(b.dataset.add, '', model || '');
    }
  });

  // ---- OM spec builder
  const dataEl = document.getElementById('family-data');
  const host = document.querySelector('[data-builder]');
  if (!dataEl || !host) return;
  (dataEl.dataset.src ? fetch(dataEl.dataset.src).then(r => r.json()) : Promise.resolve(JSON.parse(dataEl.textContent)))
    .then(builder, () => { host.innerHTML = '<p class="note">The spec builder could not load. Every model and option is listed above, and your Cal rep can build the spec with you.</p>'; });
  function builder(fam) {
  const KEY = 'cal-spec-' + fam.id;
  const params = new URLSearchParams(location.search);
  let state = {};
  try { state = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  if (params.get('m')) {
    state = {model: params.get('m'), opts: {}};
    (params.get('o') || '').split('|').filter(Boolean).forEach(pair => {
      const i = pair.indexOf(':');
      if (i > 0) state.opts[decodeURIComponent(pair.slice(0, i))] = decodeURIComponent(pair.slice(i + 1));
    });
  }
  const models = fam.models;
  const find = code => models.find(m => m.code === code) || models[0];
  let model = find(state.model);
  let opts = state.opts || {};
  let qty = Math.max(1, +state.qty || 1);

  const optKey = o => o.code || o.label;
  // OM lists arms as several 'Arm Group N' lists; show them as one Arms choice.
  function view(groups) {
    const out = [], arms = {group: 'Arms', options: [], sets: []};
    groups.forEach(g => {
      if (/^arm group/i.test(g.group)) { arms.sets.push(g); arms.options.push(...g.options); }
      else out.push(g);
    });
    if (arms.options.length) out.splice(Math.min(1, out.length), 0, arms);
    return out;
  }
  function render() {
    const groupsView = view(model.options);
    // keep only options that exist for this model
    const valid = {};
    groupsView.forEach(g => {
      const chosen = opts[g.group];
      if (chosen && g.options.some(o => optKey(o) === chosen)) valid[g.group] = chosen;
    });
    opts = valid;
    const groups = groupsView.map((g, i) => {
      const id = `bld-${i}`;
      const one = o => `<option value="${esc(optKey(o))}"${opts[g.group] === optKey(o) ? ' selected' : ''}>${esc(o.label)}</option>`;
      const choices = g.sets ? g.sets.map(set => `<optgroup label="${esc(set.group)}">${set.options.map(one).join('')}</optgroup>`).join('') : g.options.map(one).join('');
      const sel = g.options.find(o => optKey(o) === opts[g.group]);
      const note = sel && sel.notes && sel.notes.length ? `<span class="bld-note">${esc(sel.notes.slice(0, 2).join(' · '))}</span>` : '';
      return `<label for="${id}">${esc(g.group)}<select id="${id}" data-group="${esc(g.group)}"><option value="">Standard / decide later</option>${choices}</select>${note}</label>`;
    }).join('');
    const modelOpts = models.map(m => `<option value="${esc(m.code)}"${m.code === model.code ? ' selected' : ''}>${esc(m.code)} · ${esc(m.group)}</option>`).join('');
    const chosen = Object.entries(opts);
    const spec = [model.code, ...chosen.map(([, v]) => v)].join(' · ');
    const dims = model.dims.filter(([k]) => /height|width|seat|back|depth/i.test(k)).slice(0, 5);
    host.innerHTML = `
      <div class="bld-fields">
        <label for="bld-model">Model<select id="bld-model">${modelOpts}</select></label>
        ${groups || '<p class="muted">OM lists no separate options for this model. Fabric and finish are chosen with your rep.</p>'}
      </div>
      <div class="bld-out" aria-live="polite">
        <h3>Your spec</h3>
        <p class="bld-code">${esc(spec)}</p>
        <ul>${chosen.map(([g, v]) => `<li>${esc(g)}: ${esc(v)}</li>`).join('') || '<li>Standard options</li>'}
        ${dims.map(([k, v]) => `<li>${esc(k)}: <span data-dim="${esc(v)}">${esc(v)}</span></li>`).join('')}</ul>
        <label class="bld-qty" for="bld-qty">Quantity <input id="bld-qty" type="number" min="1" max="999" value="${qty}"></label>
        <button class="btn" type="button" data-bld-add>Add this spec to project board</button>
        <button class="btn ghost" type="button" data-bld-copy>Copy spec and link</button>
        <p class="toast-inline" data-bld-msg></p>
        <p class="fine">Fabric, color and compatibility are confirmed by your Cal rep with OM. Price comes from OM’s published price list and your dealer quote.</p>
      </div>`;
    try { if (localStorage.getItem('cal-units') === 'cm') setUnit('cm'); } catch {}
    save();
  }
  function link() {
    const p = new URLSearchParams();
    p.set('m', model.code);
    const o = Object.entries(opts).map(([g, v]) => encodeURIComponent(g) + ':' + encodeURIComponent(v)).join('|');
    if (o) p.set('o', o);
    return location.origin + location.pathname + '?' + p + '#builder';
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({model: model.code, opts, qty})); } catch {}
  }
  host.addEventListener('change', e => {
    if (e.target.id === 'bld-model') { model = find(e.target.value); render(); return; }
    if (e.target.id === 'bld-qty') { qty = Math.max(1, Math.min(999, +e.target.value || 1)); save(); return; }
    const g = e.target.dataset.group;
    if (g) { if (e.target.value) opts[g] = e.target.value; else delete opts[g]; render(); document.querySelector(`[data-group="${CSS.escape(g)}"]`)?.focus(); }
  });
  host.addEventListener('click', e => {
    const msg = host.querySelector('[data-bld-msg]');
    const spec = [model.code, ...Object.values(opts)].join(' · ');
    if (e.target.closest('[data-bld-add]')) {
      if (!board()) return;
      if (board().addConfigured) {
        board().addConfigured(fam.id, '', '', qty, {spec, title: `${fam.name} ${model.code}`, opts: [['Model', model.code], ...Object.entries(opts)],
          unit: null, pv: 'OM published options, ' + (window.calCatalog?.sourced || ''), at: window.calCatalog?.sourced, link: link()});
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
    document.getElementById('bld-model').focus({preventScroll: true});
  });
  function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])); }
  render();
  }
})();
