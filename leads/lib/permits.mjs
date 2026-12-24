// Turns city building permits into leads. Permits show real, funded work, often before the furniture is chosen.
import {plain} from './score.mjs';

const HOME = /dwelling|apartment|\badu\b|residential|single.family|duplex|kitchen remodel/i;
const FITOUT = /tenant improvement|\bt\.?i\.?\b|partition|interior|remodel|renovat|build.?out|furniture|conference room|reconfigur|new (office|clinic|school|lab)/i;
// work on the building itself, which buys no furniture
const TRADE = /re-?roof|sprinkler|fire alarm|solar|photovoltaic|ev charg|water heater|\bsign\b|seismic|antenna|elevator moderni|abatement|\bhvac\b|\bahu\b|air handl|fluid cooler|exterior|enclosure|\brepair\b|\bmep submittal|deferred electrical|\bmech(anical)?\b( (&|and|modif)|:)|pneumatic|fuel tank|tool install|chiller|transformer|freezer|\bpv\b|battery/i;
const PLANT = /\b(tool|equipment|rack|chiller|pv) install|\bdi water\b/i; // San José titles for machines, filed as tenant improvements
const SPACE = /\boffices?\b|clinic|medical|dental|hospital|laborator|\blab\b|r ?& ?d|school|classroom|college|university|library|manufactur|day.?care|child care|nursing/i;
export const sectorOf = s => /clinic|medical|dental|hospital|nursing/i.test(s) ? 'healthcare' : /laborator|\blab\b|r ?& ?d|biotech|manufactur/i.test(s) ? 'lab' : /school|classroom|college|university|library|day.?care|child care/i.test(s) ? 'education' : 'office';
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
// "19,379 sf", "+- 2362 s.f.", "4000 sq": the largest size the applicant wrote. Smaller than 1,000 is a detail, not the space.
export const sqftOf = s => { const all = [...s.matchAll(/(\d{1,3}(?:,\d{3})+|\d{4,6})\s*(?:s\.?\s?f\b|sq\b|square f)/gi)].map(m => money(m[1])).filter(n => n >= 1000); return all.length ? Math.max(...all) : null; };
// several permits for one floor are one job: keep the largest
function oneEach(list) {
  const by = new Map();
  for (const l of list) { const had = by.get(l.key); if (!had || l.value > had.value) by.set(l.key, l); }
  return [...by.values()];
}
const COMPANY = /\b(inc|llc|llp|lp|corp|corporation|company|co|trust|construction|contractors?|builders?|solutions|dept|services|partners|properties)\b/i;
const KEEP = /^(LLC|LLP|LP|TI|USA|SJ|CA|II|III|IV|HGA|DGA|DPR|BCCI|GCI|NBBJ|HOK|SOM|RMW|ASD|AP|MBH|WRNS|AIA)$/i;
// company names only: the people named on a permit are left out
export const firm = s => {
  const n = nice(s).replace(/,(?=\S)/g, ', ').replace(/[.,\s*]+$/, ''), plainCase = n === n.toUpperCase() || n === n.toLowerCase();
  return n.split(' ').map((w, i) => KEEP.test(w.replace(/\W/g, '')) || i === 0 && /^[a-z&]{1,3}$/i.test(w) && !/^(the|san|los|bay|new|old|big|key|sun|art|one|all)$/i.test(w) ? w.toUpperCase() : plainCase ? title(w) : w).join(' ');
};
const sentence = s => s.charAt(0).toUpperCase() + s.slice(1);
// the shorthand applicants use, written out
const written = s => nice(s.replace(/\bt\.\s?i\.?(?=[\s,;:)]|$)|\bti\b/gi, 'tenant improvement').replace(/\(e\)|\be\)/gi, 'existing').replace(/\(n\)|\bn\)/gi, 'new').replace(/\bmep\b/gi, 'mechanical, electrical and plumbing'));
const team = pairs => pairs.filter(([, f]) => f).filter(([r, f], i, all) => all.findIndex(([a, b]) => a === r && plain(b) === plain(f)) === i).map(([role, f]) => ({role, firm: f}));
const NO_NAME = 'The permit does not name the tenant. Find out who is moving in.';
const NO_TENANT = 'The owner is fitting this out before a tenant has signed, so the building owner chooses any furniture.';
const warn = (org, work) => org ? '' : /market.?ready|spec.suite|speculative/i.test(work) ? NO_TENANT : NO_NAME;

const SF_ROLES = {lessee: 'Tenant', architect: 'Architect', contractor: 'Contractor', engineer: 'Engineer'};
export function fromSanFrancisco(rows, min) {
  const seen = new Set(), out = [];
  for (const r of rows) {
    const value = money(r.revised_cost) || money(r.estimated_cost), work = nice(r.description);
    const street = title([r.street_number, r.street_name?.replace(/^0+(?=\d)/, ''), r.street_suffix].filter(Boolean).join(' '));
    if (!street || seen.has(r.permit_number) || !wanted(nice(r.proposed_use), work, value, min)) continue; // a corner building is listed once per street
    seen.add(r.permit_number);
    const part = partOf(work);
    out.push({org: '', address: [street, part].filter(Boolean).join(', '), city: 'San Francisco', area: nice(r.neighborhoods_analysis_boundaries), sector: sectorOf(r.proposed_use), value,
      permit: r.permit_number, status: r.issued_date ? 'Permit issued' : 'Permit filed, not issued yet', sqft: sqftOf(work), what: sentence(written(work)), caution: warn('', work), signalDate: day(r.issued_date) || day(r.filed_date), record: true,
      key: `permit:sf:${plain(`${street} ${part}`)}`, sources: [{title: `San Francisco building permit ${r.permit_number}`, url: `https://data.sf.gov/resource/i98e-djp9.json?permit_number=${encodeURIComponent(r.permit_number)}`}]});
  }
  return oneEach(out);
}

// The city keeps the companies on a permit in a second list. An architect often specifies the furniture, so they are worth knowing.
const person = c => c.last_name && plain(c.firm_name).startsWith(plain(`${c.first_name ?? ''} ${c.last_name}`)); // someone working under their own name
export function addTeam(leads, contacts) {
  const by = Map.groupBy(contacts, c => c.permit_number);
  return leads.map(l => { const t = team((by.get(l.permit) || []).filter(c => SF_ROLES[c.role] && !person(c)).map(c => [SF_ROLES[c.role], firm(c.firm_name)]).sort((a, b) => Object.values(SF_ROLES).indexOf(a[0]) - Object.values(SF_ROLES).indexOf(b[0]))), tenant = t.find(x => x.role === 'Tenant')?.firm; return {...l, team: t, ...(tenant && {org: tenant, caution: ''})}; });
}

// "(STAR) EXAMPLE CO (BEPM 100%) TENANT IMPROVEMENT" names the tenant once the city's codes are removed
export function tenantOf(s) {
  const name = nice(nice(s).replace(/\([^)]*\)/g, ' ').replace(/\bSRP\b/g, ' ')).replace(/\s*\b(market.ready|spec suite|tenant improvement|office ti|ti|conference room|partitions?|ada upgrades?|interior|remodel|renovation|new)\b.*$/i, '').replace(/[-–:,#\s]+$/, '');
  if (!/[a-z]{2}/i.test(name) || /^(office|suite|floor|level|bldg|building|mob)\b/i.test(name)) return '';
  return name.split(' ').map(w => w.length > 3 ? title(w) : w).join(' ');
}
// what is left of the title without the city's codes and the tenant's name
const plainWork = (work, org) => { const s = nice(work.replace(/\([^)]*\)/g, ' ')).toLowerCase(), t = org.toLowerCase(); return (t && s.startsWith(t) ? s.slice(t.length) : s).replace(/^[\s\-–:,]+/, '') || 'tenant improvement'; };
const part = s => String(s ?? '').trim().split(/\s{2,}/)[0]; // San José writes "COMPANY  Person"
export function fromSanJose(rows, min) {
  const out = [];
  for (const r of rows) {
    const value = money(r.PERMITVALUATION), use = nice(r.SUBTYPEDESCRIPTION), work = nice(r.FOLDERNAME).replace(/\brefile code case\s*/i, '');
    const [street, unit] = title(String(r.gx_location ?? '').replace(/,.*$/, '')).split(/ (?=\d+$)/);
    // the city files air-conditioning swaps as "Tenant Improvement" too, so its label only counts when the title is silent
    const words = TRADE.test(work) ? work : `${work} ${nice(r.WORKDESCRIPTION)}`;
    if (!street || !/commercial/i.test(r.FOLDERDESC) || PLANT.test(work) || !wanted(use, words, value, min)) continue;
    const org = tenantOf(work), sqft = money(r.SQUAREFOOTAGE);
    const owner = firm(part(r.OWNERNAME)), builder = firm(part(r.CONTRACTOR)) || firm(part(r.APPLICANT));
    out.push({org, address: [street, unit && `unit ${unit}`].filter(Boolean).join(', '), city: 'San Jose', sector: sectorOf(use), value,
      sqft: sqft >= 1000 ? sqft : null, // smaller figures are placeholders
      status: 'Permit issued', what: `${sentence(written(plainWork(work, org)))}. The city lists the space as ${use.toLowerCase()}.`, team: team([['Contractor', COMPANY.test(builder) && builder], ['Building owner', COMPANY.test(owner) && owner]]), caution: warn(org, work), signalDate: day(r.ISSUEDATE), record: true,
      key: `permit:sj:${plain(`${street} ${unit ?? ''}`)}`, sources: [{title: `San José building permit ${nice(r.FOLDERNUMBER)}`, url: 'https://data.sanjoseca.gov/dataset/active-building-permits'}]});
  }
  return oneEach(out);
}

async function getJson(url) {
  const r = await fetch(url, {headers: {accept: 'application/json', 'user-agent': 'lead-finder/1.0'}, signal: AbortSignal.timeout(60000)});
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}
// Clinics, schools and labs file far fewer permits than offices, so they are searched further back and at a lower cost.
export const OTHER = {days: 180, min: 100000};
const SF_OTHER = ['clinic', 'medical', 'hospital', 'nursing', 'school', 'library', 'day care', 'child care', 'manufactur', 'laborator'];
const since = (now, days) => new Date(now - days * 864e5).toISOString().slice(0, 10);
const offices = l => l.sector === 'office', others = l => l.sector !== 'office';
export const CITIES = {
  async sf({days, min, now = Date.now()}) {
    const size = 5000, rows = async (from, use) => {
      const all = [];
      for (let offset = 0; ; offset += size) {
        const page = await getJson('https://data.sf.gov/resource/i98e-djp9.json?' + new URLSearchParams({$where: `(issued_date >= '${from}' OR filed_date >= '${from}')${use}`, $order: ':id', $limit: size, $offset: offset}));
        all.push(...page);
        if (page.length < size) return all;
      }
    };
    const [recent, rest] = await Promise.all([rows(since(now, days), ''), rows(since(now, OTHER.days), ` AND (${SF_OTHER.map(u => `proposed_use like '%${u}%'`).join(' OR ')})`)]);
    const leads = oneEach([...fromSanFrancisco(recent, min).filter(offices), ...fromSanFrancisco(rest, OTHER.min).filter(others)]), contacts = [];
    for (let i = 0; i < leads.length; i += 50) contacts.push(...await getJson('https://data.sf.gov/resource/3pee-9qhc.json?' + new URLSearchParams({$where: `permit_number in (${leads.slice(i, i + 50).map(l => `'${l.permit.replace(/\W/g, '')}'`).join()})`, $limit: size})));
    return {read: recent.length + rest.length, leads: addTeam(leads, contacts)};
  },
  async sj({days, min, now = Date.now()}) { // every permit still open, some of them years old
    const size = 10000, rows = [];
    for (let offset = 0; ; offset += size) {
      const page = (await getJson('https://data.sanjoseca.gov/api/3/action/datastore_search?' + new URLSearchParams({resource_id: '761b7ae8-3be1-4ad6-923d-c7af6404a904', limit: size, offset}))).result.records;
      rows.push(...page);
      if (page.length < size) break;
    }
    const issued = n => rows.filter(r => day(r.ISSUEDATE) >= since(now, n));
    return {read: rows.length, leads: oneEach([...fromSanJose(issued(days), min).filter(offices), ...fromSanJose(issued(OTHER.days), OTHER.min).filter(others)])};
  }
};
