// Carries one configuration between a product page's builder and the 3D Studio, in both directions.
// The two list the same OM options under different names, so everything is matched by OM's own code. Nothing is ever
// swapped for something similar: a pick the other side doesn't have comes back as an issue that the reader sees.
//
// Link parameters (public product codes only; the project name and tag never go in a link):
//   m     published model code        o     the product page's picks,  Group:code|Group:code
//   qty   quantity                    s     the studio's parts,        part:code|part:code*   (* = studio default)
//   room  project board space         line  the board line this came from, so adding it again updates that line
(root => {
  const norm = v => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const codeOf = v => String(v ?? '').split(' | ')[0];
  const current = v => String(v ?? '').replace(/\s*\(formerly [^)]*\)\s*$/, '').trim();
  // product page group -> studio parts it decides
  const GROUPS = {'Mechanism': ['mechanism'], 'Seat Sizes': ['seat'], 'Arms': ['arms'], 'Armless': ['arms'], 'PolyBack and Nameplate Color': ['polyback', 'nameplate'],
    'Base Package': ['base'], 'Caster': ['casters'], 'Memory Foam': ['foam'], 'Truly. Yoke Color': ['yoke'], 'Cylinder': ['cylinder'], 'Headrest': ['nameplate'], 'Fire Barrier': ['fire']};
  const pairs = (list, split) => String(list || '').split('|').filter(Boolean).map(p => { const i = p.indexOf(':'); return i > 0 ? [split(p.slice(0, i)), split(p.slice(i + 1))] : null; }).filter(p => p && p[0] && p[1]);
  const text = v => { try { return decodeURIComponent(v); } catch { return ''; } };
  const join = o => Object.entries(o || {}).map(([k, v]) => encodeURIComponent(k) + ':' + encodeURIComponent(v)).join('|');
  const count = v => { const n = +v; return Number.isInteger(n) && n >= 1 && n <= 9999 ? n : null; };

  function read(search) {
    const p = new URLSearchParams(search);
    if (!p.get('m') && !p.get('s')) return null;
    return {model: (p.get('m') || '').slice(0, 80), opts: Object.fromEntries(pairs(p.get('o'), text)), studio: Object.fromEntries(pairs(p.get('s'), text)),
      qty: count(p.get('qty')), room: /^[\w-]{1,40}$/.test(p.get('room') || '') ? p.get('room') : '', line: (p.get('line') || '').slice(0, 200)};
  }
  function write({model, opts, studio, qty, room, line}) {
    const p = new URLSearchParams();
    if (model) p.set('m', model);
    if (Object.keys(opts || {}).length) p.set('o', join(opts));
    if (Object.keys(studio || {}).length) p.set('s', join(studio));
    if (qty > 1) p.set('qty', qty);
    if (room) p.set('room', room);
    if (line) p.set('line', line);
    return p.toString();
  }
  // studio control code for a published model ("TY68b8 (formerly TY688)" -> 8b), or null when the studio has no such model
  function control(chair, model) {
    if (!chair.modelCode) return null;
    const part = chair.parts.find(p => p.key === 'mechanism');
    return part.options.find(o => norm(chair.modelCode.replace('{mechanism}', o.code)) === norm(current(model)))?.code ?? null;
  }

  // product page -> studio: option indices, plus one issue per part the studio can't show as picked
  function toStudio(chair, {model, opts = {}, studio = {}}) {
    const indices = chair.defaults.slice(), issues = {};
    const set = (key, code, group) => {
      const i = chair.parts.findIndex(p => p.key === key);
      if (i < 0) return false;
      const at = chair.parts[i].options.findIndex(o => norm(o.code) === norm(codeOf(code)) || (o.order && norm(o.order) === norm(codeOf(code))));
      if (at >= 0) { indices[i] = at; delete issues[key]; return true; }
      issues[key] = {group: group || chair.parts[i].label, code: String(code)};
      return false;
    };
    // a nameplate follows the polyback colour unless something says otherwise
    for (const [group, code] of Object.entries(opts)) if (group !== 'Headrest') for (const key of GROUPS[group] || []) set(key, code, group);
    for (const [key, code] of Object.entries(studio)) set(key, String(code).replace(/\*$/, ''));
    if (opts.Headrest) set('nameplate', opts.Headrest, 'Headrest');
    for (const group of Object.keys(opts)) if (!GROUPS[group]) issues[group] = {group, code: String(opts[group])};
    if (model) {
      const code = control(chair, model);
      if (code === null) issues.mechanism = {group: 'Model', code: current(model), model: true};
      else set('mechanism', code);
    }
    return {indices, issues};
  }

  // studio parts -> product page picks. What the page doesn't list stays as a studio choice; studio defaults it doesn't list are dropped.
  function toPage(groups, studio) {
    const opts = {}, extras = {};
    for (const [key, raw] of Object.entries(studio)) {
      const std = /\*$/.test(raw), code = raw.replace(/\*$/, '');
      if (key === 'nameplate' && norm(code) === 'N' + norm(String(studio.polyback || '').replace(/\*$/, ''))) continue;
      const want = key === 'nameplate' && norm(code) === 'HRD' ? 'THR' : key === 'fire' && norm(code) === 'CA133' ? 'TB133-1' : key === 'fire' && norm(code) === 'TB133' ? 'TB133-3' : code;
      let hit = null;
      for (const g of groups) {
        if (!(GROUPS[g.group] || []).includes(key) || (key === 'nameplate' && g.group !== 'Headrest')) continue;
        const o = g.options.find(o => norm(codeOf(o.code || o.label)) === norm(want));
        if (o) { hit = [g.group, o.code || o.label]; break; }
      }
      if (hit) opts[hit[0]] = hit[1]; else if (!std) extras[key] = code;
    }
    return {opts, extras};
  }

  const api = {read, write, control, toStudio, toPage, current, GROUPS};
  if (typeof module !== 'undefined') module.exports = api; else root.calHandoff = api;
})(typeof window === 'undefined' ? globalThis : window);
