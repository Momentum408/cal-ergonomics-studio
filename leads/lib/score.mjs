// Ranks a project lead and says why in words. Every point comes from rules.json, so a rep can check or change it.
import {readFileSync} from 'node:fs';
export const RULES = JSON.parse(readFileSync(new URL('../rules.json', import.meta.url), 'utf8'));
const DAY = 864e5;
const step = (table, n) => table.find(([max]) => max === null || n <= max).slice(1);
export const plain = s => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function score(lead, now = Date.now(), rules = RULES) {
  if (lead.kind !== 'project') return null; // designers and dealers are relationships, not projects: no number pretends otherwise
  const parts = [], add = (name, [points, why]) => parts.push({name, points, why});
  add('Size', lead.sqft ? step(rules.size_sqft, lead.sqft) : lead.value ? step(rules.size_value, lead.value) : [rules.size_unknown, 'size not known yet']);
  add('Fit', rules.sector[lead.sector] ?? rules.sector.other);
  add('Timing', step(rules.age_days, Math.max(0, Math.floor((now - Date.parse(lead.signalDate)) / DAY))));
  const city = plain(lead.city), {near, bay, far} = rules.place;
  add('Place', near[2].includes(city) ? near : bay[2].includes(city) ? bay : far);
  if (lead.caution) add('Caution', rules.caution);
  const total = parts.reduce((n, p) => n + p.points, 0);
  return {total, band: total >= rules.strong ? 'Strong' : total >= rules.fair ? 'Fair' : 'Weak', parts};
}
