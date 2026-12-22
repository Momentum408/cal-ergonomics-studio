// Turns city building permits into leads. Permits show real, funded work, often before the furniture is chosen.
import {plain} from './score.mjs';
const YES = /\boffices?\b|tenant improvement|\bt\.?i\.?\b|workplace|clinic|medical|dental|laborator|\blabs?\b|school|classroom|college|university|library|conference/i;
const HOME = /dwelling|apartment|\badu\b|residential|single.family|duplex|kitchen remodel|bathroom|\bunits?\b.*\bbedroom/i;
const TRADE = /re-?roof|sprinkler|fire alarm|solar|photovoltaic|ev charg|water heater|\bsign\b|seismic|demolition only|antenna|elevator moderni/i;
const FITOUT = /tenant improvement|\bt\.?i\.?\b|partition|interior|remodel|renovat|build.?out|furniture|new (office|clinic|school|lab)/i;
export const sectorOf = s => /clinic|medical|dental|hospital|health/i.test(s) ? 'healthcare' : /laborator|\blabs?\b|r&d|biotech/i.test(s) ? 'lab' : /school|classroom|college|university|library/i.test(s) ? 'education' : /city hall|county of|federal|courthouse/i.test(s) ? 'government' : 'office';
export const wanted = (words, value, min) => value >= min && YES.test(words) && FITOUT.test(words) && !HOME.test(words) && !(TRADE.test(words) && !/tenant improvement|partition/i.test(words));
const day = v => { const s = String(v ?? ''), us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : ''; };
const money = v => Number(String(v ?? '').replace(/[$,]/g, '')) || 0;
const nice = s => String(s ?? '').replace(/\s+/g, ' ').trim();

// several permits at one address are one job
function oneEach(list) {
  const by = new Map();
  for (const l of list) { const had = by.get(l.key); if (!had || l.value > had.value) by.set(l.key, l); }
  return [...by.values()];
}
export function fromSanFrancisco(rows, min) {
  return oneEach(rows.map(r => {
    const value = money(r.revised_cost) || money(r.estimated_cost), words = nice(r.description), address = nice([r.street_number, r.street_name, r.street_suffix].filter(Boolean).join(' '));
    if (!address || !wanted(`${words} ${r.proposed_use ?? ''}`, value, min)) return null;
    return {org: '', address, city: 'San Francisco', sector: sectorOf(`${words} ${r.proposed_use ?? ''}`), value, what: `Permit ${r.permit_number}, ${nice(r.status) || 'status not given'}: ${words}`, signalDate: day(r.issued_date) || day(r.filed_date), record: true,
      key: `permit:sf:${plain(address)}`, sources: [{title: `San Francisco building permit ${r.permit_number}`, url: `https://data.sfgov.org/resource/i98e-djp9.json?permit_number=${encodeURIComponent(r.permit_number)}`}]};
  }).filter(Boolean));
}
// San José's headings have changed spacing and case before, so they are matched loosely
export function fromSanJose(rows, min) {
  return oneEach(rows.map(raw => {
    const r = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.toUpperCase().replace(/[^A-Z]/g, ''), v]));
    const value = money(r.PERMITVALUATION), address = nice(r.GXLOCATION).replace(/,.*$/, '').replace(/\s+(SAN JOSE|CA)\b.*$/i, '').trim(), title = nice(r.FOLDERNAME), kind = nice(r.WORKDESCRIPTION), use = nice(r.SUBDESCRIPTION || r.FOLDERDESC);
    const words = [title, kind, use].filter(Boolean).join(', ');
    if (!address || !wanted(words, value, min)) return null;
    return {org: '', address, city: 'San Jose', sector: sectorOf(words), value, sqft: money(r.SQUAREFOOTAGE) || null, what: `Permit ${nice(r.FOLDERNUMBER)}: ${words}`, signalDate: day(r.ISSUEDATE), record: true,
      key: `permit:sj:${plain(address)}`, sources: [{title: `San José building permit ${nice(r.FOLDERNUMBER)}`, url: 'https://data.sanjoseca.gov/dataset/last-30-days-building-permits'}]};
  }).filter(Boolean));
}
async function getJson(url) {
  const r = await fetch(url, {headers: {accept: 'application/json', 'user-agent': 'lead-finder/1.0'}, signal: AbortSignal.timeout(60000)});
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}
export const CITIES = {
  async sf({days, min, now = Date.now()}) {
    const since = new Date(now - days * 864e5).toISOString().slice(0, 10), size = 5000, rows = [];
    for (let offset = 0; ; offset += size) {
      const page = await getJson('https://data.sfgov.org/resource/i98e-djp9.json?' + new URLSearchParams({$where: `issued_date >= '${since}' OR filed_date >= '${since}'`, $order: ':id', $limit: size, $offset: offset}));
      rows.push(...page); if (page.length < size) return {read: rows.length, leads: fromSanFrancisco(rows, min)};
    }
  },
  async sj({min}) { // the city's own list already covers just the last 30 days
    const size = 5000, rows = [];
    for (let offset = 0; ; offset += size) {
      const page = (await getJson('https://data.sanjoseca.gov/api/3/action/datastore_search?' + new URLSearchParams({resource_id: '045b3678-e923-4002-b696-300955bc6d06', limit: size, offset}))).result.records;
      rows.push(...page); if (page.length < size) return {read: rows.length, leads: fromSanJose(rows, min)};
    }
  }
};
