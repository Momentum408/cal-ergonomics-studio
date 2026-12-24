// Design firms, from the architects and designers named on the leads: who is on the most projects right now.
import {RULES, plain} from '../../leads/lib/score.mjs';
import {searches} from './linkedin.mjs';
import {searchKey} from './people.mjs';
import {reach} from './outreach.mjs';

export const ACTIVE_DAYS = 365; // a project counts while its permit or news is this recent
// "RMW", "RMW Arch" and "RMW Architecture & Interior" are one firm in the city's list; RULES.same_firm holds the ones no rule can tell
export const firmKey = f => { const k = plain(f).replace(/( (arch|architects?|architecture|interiors?|design|and|inc|llp|llc))+$/, ''); return RULES.same_firm[k] || k; };

export function designFirms(rows, {looked = new Map(), now = Date.now()} = {}) {
  const by = new Map(), at = f => { const k = firmKey(f); if (!by.has(k)) by.set(k, {key: k, names: [], projects: [], contacts: [], find: [], about: null}); return by.get(k); };
  for (const l of rows) {
    if (l.kind === 'designer' && l.org) { const f = at(l.org); f.names.push(l.org); f.about = l; }
    if (l.kind !== 'project' || now - Date.parse(l.signalDate) > ACTIVE_DAYS * 864e5) continue;
    for (const name of new Map((l.team || []).filter(t => t.role === 'Architect').map(t => [firmKey(t.firm), t.firm])).values()) { const f = at(name); f.names.push(name); f.projects.push(l); }
  }
  for (const [key, f] of by) {
    // the spelling used most, then the shortest
    const uses = n => f.names.filter(x => x === n).length; f.name = [...new Set(f.names)].sort((a, b) => uses(b) - uses(a) || a.length - b.length || a.localeCompare(b))[0];
    f.projects.sort((a, b) => b.signalDate.localeCompare(a.signalDate));
    f.value = f.projects.reduce((n, l) => n + (l.value || 0), 0);
    const leads = [...f.projects, ...f.about ? [f.about] : []], seen = new Set();
    for (const l of leads) (l.contacts || []).forEach((c, i) => { const id = plain(`${c.name} ${c.name ? '' : c.title}`); if (firmKey(c.firm) === key && !seen.has(id)) { seen.add(id); f.contacts.push({...reach(l, i), i, lead: l.id}); } });
    if (f.contacts[0]) f.name = f.contacts[0].firm; // their own site's spelling beats a permit's
    // where to look for people: a list already paid for first, then the plainest spelling
    f.find = leads.flatMap(l => searches(l).map((g, n) => ({lead: l.id, n, firm: g.firm, had: looked.get(searchKey(g))}))).filter(g => firmKey(g.firm) === key).sort((a, b) => (b.had ?? -1) - (a.had ?? -1) || a.firm.length - b.firm.length)[0] || null;
  }
  return [...by.values()].sort((a, b) => b.projects.length - a.projects.length || b.value - a.value || a.name.localeCompare(b.name));
}
