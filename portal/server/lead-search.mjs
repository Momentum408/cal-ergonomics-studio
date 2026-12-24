// "Find new leads": reads the cities' public permit lists now and compares them with the leads already on the list.
// The news and new contacts need the weekly search (leads/FINDER.md). Nobody is contacted from here.
import {CITIES} from '../../leads/lib/permits.mjs';
import {attach} from '../../leads/lib/contacts.mjs';
import {RULES, plain} from '../../leads/lib/score.mjs';
import {importLeads} from '../../leads/lib/store.mjs';

const PLACES = [['San Francisco', 'sf', 250000], ['San José', 'sj', 100000]]; // the same floors as the weekly search
const within = (ms, job) => { let t; return Promise.race([job, new Promise((_, no) => { t = setTimeout(() => no(new Error('took too long')), ms); })]).finally(() => clearTimeout(t)); };
const area = l => RULES.place.near[2].includes(plain(l.city)) ? 'South Bay' : 'San Francisco';

export async function findLeads(known, {cities = CITIES, now = Date.now(), wait = 50000} = {}) {
  const before = new Map(known.map(l => [l.id, JSON.stringify(l)])), data = {leads: structuredClone(known)}, failed = [];
  const answers = await Promise.allSettled(PLACES.map(([, c, min]) => within(wait, cities[c]({days: 30, min}))));
  answers.forEach((a, i) => {
    if (a.status === 'fulfilled' && a.value.read) return importLeads(data, a.value.leads, now);
    console.error('Lead search', PLACES[i][0], a.reason?.message || 'answered with no permits'); failed.push(PLACES[i][0]); // an empty list means the source changed, not a quiet month
  });
  // a company already on another lead brings its contacts along, also under the permit's own spelling of its name
  const spelled = (l, role) => { const f = (l.team || []).filter(t => t.role === role).map(t => t.firm); return f.length === 1 && new Set((l.contacts || []).filter(c => c.role === role).map(c => c.firm)).size === 1 ? f : []; };
  const fresh = data.leads.filter(l => !before.has(l.id));
  attach({leads: fresh, contacts: known.flatMap(l => (l.contacts || []).map(({role, ...c}) => ({...c, also: spelled(l, role), area: area(l)})))});
  return {changed: data.leads.filter(l => before.get(l.id) !== JSON.stringify(l)), failed};
}
