// One JSON file on this machine holds the leads. Every change goes through change(), which locks, reads, writes and
// swaps the file in one step, so the page and a command can't overwrite each other.
import {chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {plain} from './score.mjs';

export class Refused extends Error {}
export const SECTORS = ['office', 'healthcare', 'lab', 'education', 'government', 'hospitality', 'other'];
export const KINDS = {project: 'Project', designer: 'Designer', dealer: 'Dealer'};
export const ROLES = ['Tenant', 'Architect', 'Contractor', 'Engineer', 'Building owner'];
const BLANK = {version: 2, updatedOn: '', leads: []};
export const today = (now = Date.now()) => new Date(now).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});

export function openStore(dir = process.env.CAL_LEADS_DATA || fileURLToPath(new URL('../.data/', import.meta.url))) {
  mkdirSync(dir, {recursive: true, mode: 0o700});
  const file = join(dir, 'leads.json'), lock = join(dir, '.lock');
  const read = () => existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : structuredClone(BLANK);
  function change(fn) {
    for (let tries = 0; ; tries++) {
      try { mkdirSync(lock); break; } catch (e) {
        if (e.code !== 'EEXIST') throw e;
        let age = 0; try { age = Date.now() - statSync(lock).mtimeMs; } catch { continue; }
        if (age > 30000) { try { rmdirSync(lock); } catch {} continue; } // left by a command that was killed
        if (tries > 100) throw new Refused('Another change is still being saved. Try again in a moment.');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30);
      }
    }
    try {
      const data = read(), out = fn(data);
      writeFileSync(file + '.new', JSON.stringify(data, null, 1), {mode: 0o600}); chmodSync(file + '.new', 0o600);
      renameSync(file + '.new', file);
      return out;
    } finally { rmdirSync(lock); }
  }
  return {read, change, file};
}

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const number = v => { const n = Number(String(v ?? '').replace(/[$,]/g, '')); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };
const isDay = s => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

// What a finder hands in. It must name a source for the claim; anything it can't support is refused, not guessed.
export function clean(raw, now = Date.now()) {
  const kind = raw.kind || 'project', org = text(raw.org, 120), address = text(raw.address, 160), city = text(raw.city, 60);
  if (!KINDS[kind]) throw new Refused(`Unknown kind “${kind}”.`);
  if (!org && !address) throw new Refused('A lead needs a company or an address.');
  if (!city) throw new Refused(`${org || address}: no city.`);
  if (!SECTORS.includes(raw.sector)) throw new Refused(`${org || address}: unknown sector “${raw.sector}”.`);
  if (!isDay(raw.signalDate) || raw.signalDate > today(now)) throw new Refused(`${org || address}: the news date is missing or in the future.`);
  const sources = (raw.sources || []).map(s => ({url: text(s.url, 500), title: text(s.title, 200)}));
  if (!sources.length || sources.some(s => !/^https:\/\/[^\s"'<>]+$/.test(s.url))) throw new Refused(`${org || address}: every lead needs a source link.`);
  const team = (raw.team || []).map(t => ({role: t.role, firm: text(t.firm, 120)})).filter(t => ROLES.includes(t.role) && t.firm);
  return {kind, org, address, city, area: text(raw.area, 60), sector: raw.sector, what: text(raw.what, 600), status: text(raw.status, 60), team, caution: text(raw.caution, 300), sqft: number(raw.sqft), value: number(raw.value),
    signalDate: raw.signalDate, record: raw.record === true, sources, key: text(raw.key, 200) || [kind, plain(org || address), plain(city)].join(':')};
}
// the same lead always gets the same address on the dashboard
const idOf = key => createHash('sha256').update(key).digest('hex').replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');

// Adds new leads and refreshes known ones. The day a lead was first found never changes.
export function importLeads(data, list, now = Date.now()) {
  const out = {added: 0, updated: 0, same: 0, refused: []};
  for (const raw of list) {
    let l; try { l = clean(raw, now); } catch (e) { if (!(e instanceof Refused)) throw e; out.refused.push(e.message); continue; }
    const had = data.leads.find(x => x.key === l.key);
    if (!had) { data.leads.push({id: idOf(l.key), ...l, foundOn: today(now)}); out.added++; continue; }
    const before = JSON.stringify(had), sources = [...had.sources, ...l.sources.filter(s => !had.sources.some(x => x.url === s.url))];
    if (!l.org && had.org && had.key.startsWith('permit:')) l.caution = had.caution; // the search has since found the tenant the permit leaves out
    // an older story adds its link; it never replaces what a newer one said
    if (l.signalDate >= had.signalDate) for (const [k, v] of Object.entries(l)) if (k === 'caution' || !(v === '' || v === null || Array.isArray(v) && !v.length)) had[k] = v;
    had.sources = sources;
    out[JSON.stringify(had) === before ? 'same' : 'updated']++;
  }
  data.updatedOn = today(now);
  return out;
}
