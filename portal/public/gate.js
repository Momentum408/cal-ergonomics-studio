// The first script on every page the portal server sends, before the page's own scripts can read anything.
//
// The public pages keep boards, half-finished specs and configurations in browser storage under known keys. Those
// keys only ever hold a GUEST's work. While an account is confirmed (store.js does that), reads and writes of the
// same keys are answered from that person's own copy, which is encrypted at rest. The page scripts are not changed:
// when this browser has been signed in, the server sends them held back, and they start once identity is settled.
(() => {
  const SLOT = Symbol.for('cal-portal');
  if (window[SLOT]) return;
  const proto = Storage.prototype, raw = {get: proto.getItem, set: proto.setItem, remove: proto.removeItem};
  const BOARD = 'cal-project-board-v1', NAME = BOARD + '-name', HELD = 'cal-portal-held', OLD = 'cal-portal-who';
  const isWork = k => k.startsWith('cal-') && k !== 'cal-units' && !k.startsWith('cal-portal-') && k !== BOARD && k !== NAME;
  const isDraft = k => /^cal-(spec-|chair-|change-log)/.test(k); // what someone typed or chose; the rest is recently viewed and compare
  const area = s => s === localStorage ? 'local' : 'session', store = where => where === 'local' ? localStorage : sessionStorage;
  const held = document.currentScript.hasAttribute('data-held');

  // open: a guest, storage as usual. wait: not settled, nothing is read or stored. account: answered from the account.
  // closed: this page was drawn for an account that isn't confirmed right now, so its writes go nowhere.
  const gate = window[SLOT] = {
    raw, isWork, isDraft, store, BOARD, NAME, HELD,
    mode: held || raw.get.call(localStorage, 'cal-portal-for') ? 'wait' : 'open', account: null,
    known: new Map(),                     // work this page has read or written as a guest, or as nobody yet
    pending: new Map(),                   // written while nothing was settled: in memory only
    drew: {drafts: false, trail: false},  // what of the account's this page has been given
    changed() {},
    released: !held, release() {},
  };

  // Revision 3 left an account's unfinished work readable here, tagged with its owner. Out of the page's reach first;
  // store.js then has it locked.
  const old = raw.get.call(localStorage, OLD);
  if (old) {
    const kept = [localStorage, sessionStorage].flatMap(s => Object.keys(s).filter(isWork).map(k => [area(s), k, raw.get.call(s, k)]));
    if (kept.length) { raw.set.call(localStorage, HELD, JSON.stringify({owner: old, kept})); for (const [w, k] of kept) raw.remove.call(store(w), k); }
    raw.remove.call(localStorage, OLD);
  }

  const boardField = (s, k) => gate.account && s === localStorage ? (k === BOARD ? 'board' : k === NAME ? 'name' : null) : null;
  proto.getItem = function (k) {
    k = String(k);
    const f = boardField(this, k); if (f) return gate.account.data[f] ?? null;
    if (!isWork(k)) return raw.get.call(this, k);
    const id = area(this) + ':' + k;
    if (gate.mode === 'account') { const v = gate.account.data.work[id] ?? null; if (v !== null) gate.drew[isDraft(k) ? 'drafts' : 'trail'] = true; return v; }
    if (gate.mode === 'closed') return null;
    const v = gate.mode === 'open' ? raw.get.call(this, k) : gate.known.get(id) ?? null;
    if (!gate.known.has(id)) gate.known.set(id, v);
    return v;
  };
  const write = (s, k, v) => {
    const f = boardField(s, k);
    if (f) { gate.account.data[f] = v; return gate.changed(f); }
    if (!isWork(k) || gate.mode === 'open') { if (isWork(k)) gate.known.set(area(s) + ':' + k, v); return v === null ? raw.remove.call(s, k) : raw.set.call(s, k, v); }
    if (gate.mode === 'closed') return;
    const id = area(s) + ':' + k;
    if (gate.mode === 'wait') { gate.known.set(id, v); gate.pending.set(id, v); return; }
    gate.account.data.work[id] = v;
    if (isDraft(k)) { if (navigator.userActivation?.hasBeenActive !== false) { gate.drew.drafts = true; gate.account.data.typed[id] = v === null ? null : 1; gate.changed('typed', id); } }
    else gate.drew.trail = true;
    gate.changed('work', id);
  };
  proto.setItem = function (k, v) { return write(this, String(k), String(v)); };
  proto.removeItem = function (k) { return write(this, String(k), null); };

  // Start the page's own scripts, in their order, exactly once.
  gate.release = async () => {
    if (gate.released) return;
    gate.released = true;
    const loads = [];
    for (const s of document.querySelectorAll('script[type="text/cal-held"]')) {
      const run = document.createElement('script');
      for (const a of s.attributes) if (!['type', 'data-held-type'].includes(a.name)) run.setAttribute(a.name, a.value);
      if (s.dataset.heldType) run.type = s.dataset.heldType;
      run.async = false;
      if (s.src) loads.push(new Promise(done => { run.onload = run.onerror = done; }));
      else { await Promise.all(loads); run.textContent = s.textContent; }
      s.replaceWith(run);
    }
    await Promise.all(loads);
  };
  if (held) setTimeout(gate.release, 4000); // a server that doesn't answer must not leave the public page dead
})();
