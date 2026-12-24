// What to pursue and what to consider after a search, in words. It reads only the leads themselves and the points in
// leads/rules.json: no outside service, no credits, and the same list always gives the same answer.
import {reach} from './outreach.mjs';
import {searches} from './linkedin.mjs';

const FRESH = 7 * 864e5, base = id => `/portal/team/leads/${id}`;
// the quickest honest way in: a published phone or email, else the company to look people up at
export function wayIn(l) {
  const all = (l.contacts || []).map((_, i) => ({...reach(l, i), i})), order = k => all.filter(c => c[k] && !c.confirm).concat(all.filter(c => c[k] && c.confirm));
  const [phone] = order('phone'), [mail] = order('email'), [firm] = searches(l), who = c => c.name ? `${c.name} at ${c.firm}` : c.firm;
  if (phone) return {text: `Call ${who(phone)}`, href: `${base(l.id)}/call?c=${phone.i}`};
  if (mail) return {text: `Email ${who(mail)}`, href: `${base(l.id)}/email?c=${mail.i}`};
  return firm ? {text: `Find people at ${firm.firm}`, href: `${base(l.id)}/find?c=0`} : null;
}
const part = (l, name) => l.s.parts.find(p => p.name === name);
// what holds a lead back, the most important first
function doubts(l, way) {
  const out = [];
  if (l.caution) out.push(l.caution);
  if (!way) out.push('No company is named yet, so there is nobody to call.');
  if (part(l, 'Timing').points <= 12) { const w = part(l, 'Timing').why; out.push(w[0].toUpperCase() + w.slice(1) + '.'); }
  if (!l.sqft && !l.value) out.push('The size is not known yet. Ask first.');
  if (l.s.band === 'Fair' && !out.length) { const low = ['Size', 'Fit', 'Place'].map(n => part(l, n)).sort((a, b) => a.points - b.points)[0]; out.push(low.why[0].toUpperCase() + low.why.slice(1) + '.'); }
  return out;
}
// rows are scored and best first; taken holds the leads already in the pipeline
export function summary(rows, {now = Date.now(), added = [], taken = new Set(), max = 5} = {}) {
  const open = rows.filter(l => l.kind === 'project' && l.s.band !== 'Weak' && !taken.has(l.id)).map(l => {
    const way = wayIn(l); return {l, way, doubts: doubts(l, way), fresh: added.includes(l.id) || now - Date.parse(l.foundOn) < FRESH, why: ['Size', 'Timing', 'Place'].map(n => part(l, n)).sort((a, b) => b.points - a.points).slice(0, 2).map(p => p.why)};
  });
  // new leads first, and at most three of one kind of space while others are waiting
  const mixed = a => { const seen = {}, first = [], later = []; for (const x of a) ((seen[x.l.sector] = (seen[x.l.sector] || 0) + 1) <= 3 ? first : later).push(x); return [...first, ...later].slice(0, max); };
  const newFirst = a => [...a.filter(x => x.fresh), ...a.filter(x => !x.fresh)], sure = open.filter(x => x.l.s.band === 'Strong' && !x.doubts.length), rest = open.filter(x => !sure.includes(x) && x.doubts.length);
  return {pursue: mixed(newFirst(sure)), consider: mixed(newFirst(rest)), more: {pursue: Math.max(0, sure.length - max), consider: Math.max(0, rest.length - max)}};
}
