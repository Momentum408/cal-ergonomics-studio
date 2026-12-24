// Reads old quotes out of a spreadsheet. What the file doesn't say stays empty for a person to fill in, a product is only
// matched when its full name is there, and columns with cost, margin or commission are left out.
import {HttpError} from './backend.mjs';

const COLUMNS = [ // the first match wins, so the more exact names come first
  ['secret', /\b(cost|margin|markup|commission|profit|gp)\b/], ['list', /\b(list|msrp|retail)\b/],
  ['total', /\b(extended|ext|extension|line total|total|amount|subtotal)\b/], ['price', /\b(price|unit|each|net|sell|rate)\b/], ['qty', /\b(qty|quantity|units|count|pcs|pieces)\b/],
  ['number', /\b(quote|proposal|estimate|quotation|order|reference|ref)( (no|number|nr|id))?$|^(no|number)$/], ['date', /\b(date|quoted|issued|sent)\b/],
  ['result', /\b(result|status|outcome|won|stage)\b/], ['client', /\b(client|customer|company|account|bill to|sold to)\b/], ['project', /\b(project|job|opportunity|site)\b/],
  ['maker', /\b(manufacturer|maker|vendor|brand|mfr|mfg)\b/], ['spec', /\b(sku|part|code|model|configuration|config|item (no|number))\b/], ['text', /\b(product|item|description|name|line)\b/],
];
const LABEL = {number: 'Quote number', date: 'Date', client: 'Client', project: 'Project', result: 'Result', maker: 'Manufacturer', text: 'Product', spec: 'Model or code', qty: 'Quantity', price: 'Price each', total: 'Line total'};
export const TEMPLATE = ['Quote number', 'Date', 'Client', 'Project', 'Result', 'Product', 'Model or code', 'Quantity', 'Price each'];
const fold = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f®™©]/g, '').replace(/[^a-z0-9$]+/g, ' ').trim();
const MONTH = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const real = (y, m, d) => { y = +y < 100 ? 2000 + +y : +y; const t = new Date(Date.UTC(y, m - 1, +d)); return y >= 1990 && t.getUTCMonth() === m - 1 && t.getUTCDate() === +d ? t.toISOString().slice(0, 10) : null; };
export function dayIn(s) {
  s = String(s ?? '').trim(); let m;
  if (/^\d{5}(\.\d+)?$/.test(s) && +s > 32000 && +s < 60000) return new Date(Math.floor(+s - 25569) * 864e5).toISOString().slice(0, 10); // a date cell in Excel is a count of days
  if (m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)) return real(m[1], +m[2], m[3]);
  if (m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/.exec(s)) return real(m[3], +m[1], m[2]); // month first, as in the US
  if (m = /^([a-z]{3})[a-z]*\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})/i.exec(s)) return real(m[3], MONTH.indexOf(m[1].toLowerCase()) + 1, m[2]);
  if (m = /^(\d{1,2})[ -]([a-z]{3})[a-z]*[ -](\d{4}|\d{2})/i.exec(s)) return real(m[3], MONTH.indexOf(m[2].toLowerCase()) + 1, m[1]);
  return null;
}
export function amount(s) { const t = String(s ?? '').replace(/(us)?[$\s]|usd|each|ea\.?/gi, ''); return /^\d{1,3}(,\d{3})+(\.\d+)?$|^\d+(\.\d+)?$/.test(t) ? Math.round(+t.replace(/,/g, '') * 100) / 100 : null; }
const resultOf = s => { const t = fold(s); return !t ? 'unknown' : /\b(not won|lost|declined|rejected|dead|no)\b/.test(t) ? 'lost' : /\b(won|approved|ordered|accepted|closed won|yes|invoiced|delivered)\b/.test(t) ? 'won' : /\b(open|pending|sent|waiting|quoted|draft)\b/.test(t) ? 'open' : 'unknown'; };
const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function headed(rows) {
  for (let at = 0; at < Math.min(rows.length, 25); at++) {
    const col = {}, secret = [];
    rows[at].forEach((cell, i) => { const t = fold(cell); if (!t || t.length > 40) return; const k = COLUMNS.find(([, re]) => re.test(t))?.[0]; if (k === 'secret') secret.push(clean(cell, 40)); else if (k && col[k] === undefined) col[k] = i; });
    if (col.text === undefined && col.spec !== undefined) { col.text = col.spec; delete col.spec; }
    if (col.text !== undefined && (col.price !== undefined || col.total !== undefined)) return {at, col, secret};
  }
  return null;
}
// the product whose whole name is in the text; the longest one wins, and two equally long ones match neither
export function matcher(list) {
  const names = list.map(p => ({id: p.id, name: fold(p.name), maker: fold(p.maker)})).filter(p => p.name.length >= 3);
  return (...parts) => { const t = ` ${fold(parts.filter(Boolean).join(' '))} `, found = names.filter(p => t.includes(` ${p.name} `)).sort((a, b) => b.name.length - a.name.length), top = found.filter(p => p.name.length === found[0].name.length), named = top.length > 1 ? top.filter(p => t.includes(` ${p.maker} `)) : top; return named.length === 1 ? named[0].id : null; };
}
export function readQuotes(sheets, products) {
  const match = matcher(products), quotes = new Map(), used = new Set(), left = new Set(), notices = []; let skipped = 0, dated = 0, tables = 0;
  for (const rows of sheets) {
    const h = headed(rows); if (!h) continue; tables++;
    h.secret.forEach(x => left.add(x)); Object.keys(h.col).filter(k => LABEL[k]).forEach(k => used.add(LABEL[k]));
    const get = (row, k) => h.col[k] === undefined ? '' : row[h.col[k]] ?? '', last = {};
    for (const row of rows.slice(h.at + 1)) {
      const text = clean(get(row, 'text'), 240);
      const fresh = !!clean(get(row, 'number'), 80) && clean(get(row, 'number'), 80) !== last.number;
      // the quote's own details are often written on its first line only
      for (const k of ['number', 'date', 'client', 'project', 'result']) { const v = clean(get(row, k), 160); if (v || fresh) last[k] = v; }
      if (!text || /^(sub ?|grand ?)?total\b|^(tax|freight|shipping)\b/i.test(text)) { if (row.some(Boolean)) skipped++; continue; }
      const key = `${tables}|${last.number || [last.client, last.project, last.date].join('|')}`, q = quotes.get(key) || {number: (last.number || '').slice(0, 80), quoted_on: dayIn(last.date), client: last.client || '', project: last.project || '', result: resultOf(last.result), lines: []};
      if (last.date && !q.quoted_on) dated++;
      const n = amount(get(row, 'qty')), qty = Number.isInteger(n) && n > 0 && n < 100000 ? n : null, each = amount(get(row, 'price')), total = amount(get(row, 'total')), spec = clean(get(row, 'spec'), 120);
      const price = each ?? (total != null && qty ? Math.round(total / qty * 100) / 100 : null);
      q.lines.push({text, product: match(clean(get(row, 'maker'), 120), text, spec), spec, qty, price: price != null && price <= 9999999 ? price : null}); quotes.set(key, q);
    }
  }
  if (!tables) throw new HttpError(422, 'No table of quotes was found. The first row needs headings, with at least a product and a price.');
  const all = [...quotes.values()]; if (!all.length) throw new HttpError(422, 'The headings were found, but no line under them.');
  if (all.length > 500) throw new HttpError(422, 'That is more than 500 quotes. Split the file and bring in the parts.');
  if (all.some(q => q.lines.length > 300)) throw new HttpError(422, 'One quote has more than 300 lines. Check that the file has a quote number on each quote.');
  notices.push(`Read ${all.length === 1 ? '1 quote' : all.length + ' quotes'} from these columns: ${[...used].join(', ')}.`);
  if (left.size) notices.push(`Left out as confidential: ${[...left].join(', ')}.`);
  if (skipped) notices.push(`Skipped ${skipped === 1 ? '1 row' : skipped + ' rows'} without a product, such as totals, tax and freight.`);
  if (dated) notices.push('Some dates could not be read. Add them by hand.');
  return {quotes: all, notices};
}
