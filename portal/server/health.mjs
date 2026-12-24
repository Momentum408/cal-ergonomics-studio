// How the server itself is doing, for the developer's System health page. It counts pages and problems in memory and
// reports them once a minute. A report holds addresses without ids, codes and counts: never what a person typed, whose
// page it was, or the text of an error, because a database error can quote the data it was about.
export const SLOW = 1500, EVERY = 60000;
const ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
export const placeOf = path => String(path).split('?')[0].replace(ID, 'ID').replace(/\b[0-9a-f]{32,}\b/gi, 'ID').replace(/[^\w./: -]/g, '').slice(0, 160) || '/';
// where in our own code it broke: a file and a line, not the message
export const codeOf = e => { const at = /\/((?:portal|leads)\/[\w./-]+\.mjs):(\d+)/.exec(e?.stack || ''); return `${String(e?.code || e?.name || 'Error').replace(/[^\w -]/g, '').slice(0, 40)}${at ? ` at ${at[1]}:${at[2]}` : ''}`.slice(0, 160); };

export function health(send) {
  let pages = new Map(), events = new Map(), busy = null;
  const event = (kind, place, what, times = 1) => { const k = JSON.stringify([kind, place, what]), e = events.get(k); if (e) e.times += times; else if (events.size < 400) events.set(k, {kind, place: placeOf(place), what: String(what).slice(0, 160), times}); };
  const add = p => { const q = pages.get(p.page); if (!q) { if (pages.size < 400) pages.set(p.page, {...p}); return; } for (const k of ['shown', 'slow', 'failed', 'total']) q[k] += p[k]; q.longest = Math.max(q.longest, p.longest); };
  const flush = () => busy ||= (async () => {
    if (!pages.size && !events.size) return;
    const p = [...pages.values()], e = [...events.values()]; pages = new Map(); events = new Map();
    try { await send(p, e); } catch { p.forEach(add); e.forEach(x => event(x.kind, x.place, x.what, x.times)); } // kept for the next try
  })().finally(() => { busy = null; });
  return {
    page(path, ms, failed) { ms = Math.round(ms); add({page: placeOf(path), shown: 1, slow: ms >= SLOW ? 1 : 0, failed: failed ? 1 : 0, total: ms, longest: ms}); },
    error: (place, e) => event('error', place, typeof e === 'string' ? e : codeOf(e)),
    job: (name, problem) => event('job', name, problem || 'ok'),
    start: () => event('start', 'server', 'started'),
    flush,
    every() { setInterval(flush, EVERY).unref(); },
  };
}
