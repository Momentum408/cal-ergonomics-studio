// The weekly people lookup for design firms. The first rep to open the dashboard after Monday's lead search starts it, with
// their own access; it runs behind the page, busiest firm first, and only for firms nobody has looked up. The database
// decides how many credits it may use. Nobody is saved to a lead and nothing is sent.
import {designFirms} from './firms.mjs';
import {searches} from './linkedin.mjs';
import {MAX_PEOPLE, searchKey} from './people.mjs';

export const ASK_EVERY = 10 * 60000, PAUSE = 30000, MAX_FIRMS = 12, WAITS = 3; // one firm can take four questions, and they allow ten a minute
export function firmLookup({api, finder, rowsOf, pause = PAUSE, now = Date.now, note = () => {}}) {
  let asked = -Infinity;
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const run = async ctx => {
    let left = await api.rpc(ctx.token, 'start_firm_lookup'); if (!(left > 0)) return 0;
    const [rows, kept] = await Promise.all([rowsOf(ctx), api.get(ctx.token, 'people_searches?select=key,people')]);
    const next = designFirms(rows, {looked: new Map(kept.map(s => [s.key, s.people.length])), now: now()}).filter(f => f.find && f.find.had === undefined).slice(0, MAX_FIRMS);
    let firms = 0, waits = 0;
    for (const f of next) {
      if (left <= 0) break;
      if (firms++) await wait(pause);
      const g = searches(rows.find(l => l.id === f.find.lead))[f.find.n], size = Math.min(MAX_PEOPLE, left);
      let found; // over their limit: wait it out, a few times at most, so that a run ends within the ten minutes it has
      while (!found) try { found = await finder.find(g, size); } catch (e) { if (!e.busy || ++waits > WAITS) throw e; await wait(pause * 2); }
      await api.rpc(ctx.token, 'save_firm_people', {p_key: searchKey(g), p_firm: g.firm, p_people: found.people, p_left: found.left}); left -= found.people.length;
    }
    await api.rpc(ctx.token, 'finish_firm_lookup'); return firms;
  };
  // never waits and never fails the page; a lookup that stops half way is picked up on a later visit
  return ctx => {
    if (!finder.on || !ctx.staff.includes('rep') || now() - asked < ASK_EVERY) return null;
    asked = now(); return run(ctx).then(n => { if (n) note('Weekly people lookup'); return n; }, e => { console.error('firm lookup stopped:', e.message); note('Weekly people lookup', 'stopped'); return null; });
  };
}
