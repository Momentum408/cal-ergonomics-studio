// Turns city building permits into leads. Permits show real, funded work, often before the furniture is chosen.
import {plain} from './score.mjs';

const HOME = /dwelling|apartment|\badu\b|residential|single.family|duplex|kitchen remodel/i;
const FITOUT = /tenant improvement|\bt\.?i\.?\b|partition|interior|remodel|renovat|build.?out|furniture|conference room|reconfigur|new (office|clinic|school|lab)/i;
// work on the building itself, which buys no furniture
const TRADE = /re-?roof|sprinkler|fire alarm|solar|photovoltaic|ev charg|water heater|\bsign\b|seismic|antenna|elevator moderni|abatement|\bhvac\b|\bahu\b|air handl|fluid cooler|exterior|enclosure|\brepair\b|\bmep submittal|deferred electrical|\bmech(anical)?\b( (&|and|modif)|:)|pneumatic|fuel tank/i;
const SPACE = /\boffices?\b|clinic|medical|dental|hospital|laborator|\blab\b|r ?& ?d|school|classroom|college|university|library|manufactur/i;
export const sectorOf = s => /clinic|medical|dental|hospital/i.test(s) ? 'healthcare' : /laborator|\blab\b|r ?& ?d|biotech|manufactur/i.test(s) ? 'lab' : /school|classroom|college|university|library/i.test(s) ? 'education' : 'office';
// use: what the city says the space is. work: what the applicant wrote.
export const wanted = (use, work, value, min) => value >= min && SPACE.test(use) && !HOME.test(use) && FITOUT.test(work) && !(TRADE.test(work) && !/partition|(?<!for |supporting )(tenant improvement|\bt\.?i\.?\b)/i.test(work));

const day = v => { const s = String(v ?? ''), us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return us ? `${us[3]}-${us[1].padStart(2, '0')}-${us[2].padStart(2, '0')}` : /^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : ''; };
const money = v => Number(String(v ?? '').replace(/[$,]/g, '')) || 0;
const nice = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const title = s => nice(s).toLowerCase().replace(/(^|[\s'-])[a-z]/g, c => c.toUpperCase()).replace(/'S\b/g, "'s");

// "l15:", "16th flr", "27/f", "level 20", "ste 1750": which part of the building, since each floor can be another tenant
export function partOf(s) {
  const suite = s.match(/\b(?:suite|ste\.?)\s*#?\s*([a-z]?\d+[a-z]?)/i);
  if (suite) return `suite ${suite[1].toUpperCase()}`;
  const floor = s.match(/\b(\d+)(?:st|nd|rd|th)?\s*(?:\/\s*f\b|fl\b|flr\b|floor\b)/i) || s.match(/\b(?:level|l)\s?(\d+)\b/i);
  return floor ? `floor ${+floor[1]}` : '';
}
// several permits for one floor are one job: keep the largest
function oneEach(list) {
  const by = new Map();
  for (const l of list) { const had = by.get(l.key); if (!had || l.value > had.value) by.set(l.key, l); }
  return [...by.values()];
}
const COMPANY = /\b(inc|llc|corp|company|co|construction|contractors?|builders?|solutions|dept|services)\b/i;
const NO_NAME = 'The permit does not name the tenant. Find out who is moving in.';

export function fromSanFrancisco(rows, min) {
  const seen = new Set(), out = [];
  for (const r of rows) {
    const value = money(r.revised_cost) || money(r.estimated_cost), work = nice(r.description);
    const street = title([r.street_number, r.street_name?.replace(/^0+(?=\d)/, ''), r.street_suffix].filter(Boolean).join(' '));
    if (!street || seen.has(r.permit_number) || !wanted(nice(r.proposed_use), work, value, min)) continue; // a corner building is listed once per street
    seen.add(r.permit_number);
    const part = partOf(work);
    out.push({org: '', address: [street, part].filter(Boolean).join(', '), city: 'San Francisco', sector: sectorOf(r.proposed_use), value,
      what: `Permit ${r.permit_number}, ${nice(r.status) || 'status not given'}: ${work}`, caution: NO_NAME, signalDate: day(r.issued_date) || day(r.filed_date), record: true,
      key: `permit:sf:${plain(`${street} ${part}`)}`, sources: [{title: `San Francisco building permit ${r.permit_number}`, url: `https://data.sf.gov/resource/i98e-djp9.json?permit_number=${encodeURIComponent(r.permit_number)}`}]});
  }
  return oneEach(out);
}

// "(STAR) EXAMPLE CO (BEPM 100%) TENANT IMPROVEMENT" names the tenant once the city's codes are removed
export function tenantOf(s) {
  const name = nice(nice(s).replace(/\([^)]*\)/g, ' ').replace(/\bSRP\b/g, ' ')).replace(/\s*\b(market.ready|spec suite|tenant improvement|office ti|ti|conference room|interior|remodel|renovation|new)\b.*$/i, '').replace(/[-–:,#\s]+$/, '');
  if (!/[a-z]{2}/i.test(name) || /^(office|suite|floor|level|bldg|building|mob)\b/i.test(name)) return '';
  return name.split(' ').map(w => w.length > 3 ? title(w) : w).join(' ');
}
export function fromSanJose(rows, min) {
  const out = [];
  for (const r of rows) {
    const value = money(r.PERMITVALUATION), use = nice(r.SUBTYPEDESCRIPTION), work = nice(r.FOLDERNAME);
    const [street, unit] = title(String(r.gx_location ?? '').replace(/,.*$/, '')).split(/ (?=\d+$)/);
    // the city files air-conditioning swaps as "Tenant Improvement" too, so its label only counts when the title is silent
    const words = TRADE.test(work) ? work : `${work} ${nice(r.WORKDESCRIPTION)}`;
    if (!street || !/commercial/i.test(r.FOLDERDESC) || !wanted(use, words, value, min)) continue;
    const org = tenantOf(work), sqft = money(r.SQUAREFOOTAGE);
    const builder = title(String(r.APPLICANT ?? '').trim().split(/\s{2,}/)[0]); // the company; the person's name after it is left out
    out.push({org, address: [street, unit && `unit ${unit}`].filter(Boolean).join(', '), city: 'San Jose', sector: sectorOf(use), value,
      sqft: sqft >= 1000 ? sqft : null, // smaller figures are placeholders
      what: `Permit ${nice(r.FOLDERNUMBER)}, ${use.toLowerCase()}: ${work}.${COMPANY.test(builder) ? ` Applicant: ${builder.replace(/\.$/, '')}.` : ''}`, caution: org ? '' : NO_NAME, signalDate: day(r.ISSUEDATE), record: true,
      key: `permit:sj:${plain(`${street} ${unit ?? ''}`)}`, sources: [{title: `San José building permit ${nice(r.FOLDERNUMBER)}`, url: 'https://data.sanjoseca.gov/dataset/last-30-days-building-permits'}]});
  }
  return oneEach(out);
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
      const page = await getJson('https://data.sf.gov/resource/i98e-djp9.json?' + new URLSearchParams({$where: `issued_date >= '${since}' OR filed_date >= '${since}'`, $order: ':id', $limit: size, $offset: offset}));
      rows.push(...page);
      if (page.length < size) return {read: rows.length, leads: fromSanFrancisco(rows, min)};
    }
  },
  async sj({min}) { // the city's own list already covers just the last 30 days
    const size = 5000, rows = [];
    for (let offset = 0; ; offset += size) {
      const page = (await getJson('https://data.sanjoseca.gov/api/3/action/datastore_search?' + new URLSearchParams({resource_id: '045b3678-e923-4002-b696-300955bc6d06', limit: size, offset}))).result.records;
      rows.push(...page);
      if (page.length < size) return {read: rows.length, leads: fromSanJose(rows, min)};
    }
  }
};
