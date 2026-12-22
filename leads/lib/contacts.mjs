// Published business contacts for the companies named on leads: an office line, a general inbox, or a person on the
// company's own team page. Kept once per company and shown on every lead that names it. Nobody is contacted from here.
import {RULES, plain} from './score.mjs';
import {Refused, today} from './store.mjs';

const TAIL = /( (arch|architects?|architecture|interiors?|design|and|inc|llp|llc|lp|co|corp|corporation|company|construction|builders?|group|associates))+$/;
export const firmKey = f => plain(f).replace(TAIL, '').replace(/ /g, '');
const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const digits = p => { const d = p.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : null; };

export function cleanContact(raw, now = Date.now()) {
  const firm = line(raw.firm, 120), name = line(raw.name, 80), title = line(raw.title, 120), email = line(raw.email, 120).toLowerCase(), url = line(raw.url, 500);
  const phone = raw.phone ? digits(String(raw.phone)) : '';
  if (!firm) throw new Refused('A contact needs a company.');
  if (phone === null) throw new Refused(`${firm}: “${line(raw.phone, 30)}” is not a full US phone number.`);
  if (email && !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) throw new Refused(`${firm}: “${email}” is not an email address.`);
  if (!phone && !email && !name) throw new Refused(`${firm}: no phone, email or person.`);
  if (!/^https:\/\/[^\s"'<>]+$/.test(url)) throw new Refused(`${firm}: every contact needs the page it came from.`);
  return {firm, also: (raw.also || []).map(a => line(a, 120)).filter(Boolean), area: raw.area === 'South Bay' || raw.area === 'San Francisco' ? raw.area : '', name, title, phone, email, url, confirm: raw.confirm === true, checkedOn: today(now)};
}

// The list replaces what was known about the companies it names, so people who left do not linger.
export function importContacts(data, list, now = Date.now()) {
  const out = {added: 0, refused: []}, good = [];
  for (const raw of list) try { good.push(cleanContact(raw, now)); } catch (e) { if (!(e instanceof Refused)) throw e; out.refused.push(e.message); }
  const named = new Set(good.map(c => firmKey(c.firm)));
  data.contacts = [...(data.contacts || []).filter(c => !named.has(firmKey(c.firm))), ...good]; out.added = good.length;
  return attach(data), out;
}

// Puts each lead's own contacts on it: who chose the furniture before (architect), then the company moving in, then the builder.
const ORDER = ['Architect', 'Tenant', 'Company', 'Building owner', 'Contractor', 'Engineer'];
export function attach(data) {
  const by = new Map();
  for (const c of data.contacts || []) for (const k of new Set([c.firm, ...c.also].map(firmKey))) by.set(k, [...(by.get(k) || []), c]);
  for (const l of data.leads) {
    const near = RULES.place.near[2].includes(plain(l.city)) ? 'South Bay' : 'San Francisco', seen = new Set(), found = [];
    const firms = [...(l.team || []), ...(l.org ? [{role: l.kind === 'project' ? 'Company' : l.kind === 'dealer' ? 'Dealer' : 'Architect', firm: l.org}] : [])].sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role));
    for (const {role, firm} of firms) {
      const all = by.get(firmKey(firm)) || [], local = all.some(c => c.area === near);
      for (const {also, area, ...c} of all) if ((!local || !area || area === near) && !seen.has(c.firm + c.name + c.title)) { seen.add(c.firm + c.name + c.title); found.push({role, ...c}); }
    }
    if (found.length) l.contacts = found; else delete l.contacts;
  }
}
