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
const BLANK = {version: 1, sender: {name: '', email: '', phone: ''}, leads: [], blocked: []};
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
  return {kind, org, address, city, sector: raw.sector, what: text(raw.what, 400), caution: text(raw.caution, 300), sqft: number(raw.sqft), value: number(raw.value),
    signalDate: raw.signalDate, record: raw.record === true, sources, key: text(raw.key, 200) || [kind, plain(org || address), plain(city)].join(':')};
}

// Adds new leads. A company that is already here keeps its rep, contact, drafts and stage; it only gains the new source.
export function importLeads(data, list, now = Date.now()) {
  const out = {added: 0, updated: 0, same: 0, refused: []}, at = new Date(now).toISOString();
  for (const raw of list) {
    let l; try { l = clean(raw, now); } catch (e) { if (!(e instanceof Refused)) throw e; out.refused.push(e.message); continue; }
    const had = data.leads.find(x => x.key === l.key);
    if (!had) {
      const id = createHash('sha256').update(l.key).digest('hex').slice(0, 10);
      data.leads.push({id, ...l, checked: l.record ? {by: 'City record', at} : null, stage: 'new', owner: '', contact: {name: '', role: '', email: '', source: ''}, followUpOn: '', drafts: [], log: [{at, text: 'Found'}]});
      out.added++; continue;
    }
    const fresh = l.sources.filter(s => !had.sources.some(x => x.url === s.url));
    if (!fresh.length) { out.same++; continue; }
    had.sources.push(...fresh); had.log.push({at, text: `New source: ${fresh[0].title || fresh[0].url}`});
    if (l.signalDate > had.signalDate) { // the claim itself changed, so somebody has to look again before writing about it
      Object.assign(had, {signalDate: l.signalDate, what: l.what || had.what, sqft: l.sqft ?? had.sqft, value: l.value ?? had.value});
      if (!l.record) { had.checked = null; for (const d of had.drafts) if (d.status === 'approved') d.status = 'draft'; }
    }
    out.updated++;
  }
  return out;
}
