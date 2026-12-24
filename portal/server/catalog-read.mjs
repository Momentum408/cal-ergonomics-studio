// Turns a manufacturer's catalog into products, and finds which of Cal's products each one is. Every answer here is a
// suggestion a person checks. Nothing is guessed: what the catalog doesn't say stays empty, a likeness is only ever a
// question, and what is already on the website is never removed.
import {HttpError} from './backend.mjs';

// ---------- reading ----------
// Reading a PDF by itself needs a paid assistant that nobody has approved. Until then the PDF is kept beside the draft and a
// person types or pastes what it says. An assistant would go here and return the same shape as readRows(): the review,
// the checks and the approval stay exactly the same, whoever did the reading.
export const readPdf = null;

const COLUMNS = [ // the first match wins, so the more exact names come first
  ['price', /\b(price|pricing|cost|net|msrp|discount|dealer|list|margin|usd)\b|\$/],
  ['photo', /\b(photo|image|picture|img)\b/], ['page', /\bpages?\b|\bpg\b/], ['url', /\b(url|link|website|web page|webpage)\b/],
  ['code', /\b(sku|part|code|model (no|number|nr)|item (no|number|nr)|style (no|number)|product (no|number|code))\b/],
  ['w', /^(overall )?width\b|^w$/], ['d', /^(overall )?depth\b|^d$/], ['h', /^(overall )?height\b|^h$/], ['size', /\b(size|dimensions?|dims?|measurements?)\b/],
  ['cat', /\b(category|type|group|segment)\b/], ['text', /\b(description|summary|details|about|features?|copy)\b/],
  ['model', /\b(model|variant|version|item|style)\b/], ['name', /\b(product|family|series|collection|line|name|range)\b/],
];
const LABEL = {name: 'Product', model: 'Model', code: 'Model number', cat: 'Type', text: 'Description', size: 'Size', w: 'Width', d: 'Depth', h: 'Height', url: 'Link', photo: 'Photo', page: 'Page'};
export const TEMPLATE = ['Product', 'Type', 'Model', 'Model number', 'Description', 'Size', 'Link', 'Photo', 'Page'];

const fold = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f®™©]/g, '');
const MONEY = /(?:US)?\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:list|net|each|ea\.?))?/gi;
// website text is plain text: inch marks become words, other straight quotes curl, angle brackets go
export const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/(\d)\s?(?:"|''|”|″)/g, '$1 in').replace(/"([^"]*)"/g, '“$1”').replace(/"/g, '”').replace(/\\/g, '/').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const link = s => /^https:\/\/[^\s"<>\\]+$/.test(s || '') && s.length <= 500 ? s : '';

function headed(rows) {
  for (let at = 0; at < Math.min(rows.length, 25); at++) {
    const columns = {}, other = [];
    rows[at].forEach((cell, i) => { const t = fold(cell).replace(/[^a-z0-9$]+/g, ' ').trim(); if (!t || t.length > 60) return; const kind = COLUMNS.find(([, re]) => re.test(t))?.[0]; if (kind === 'price') (columns.price ||= []).push(i); else if (kind && columns[kind] === undefined) columns[kind] = i; else other.push(cell); });
    if (columns.name === undefined && columns.model !== undefined) { columns.name = columns.model; delete columns.model; }
    if (columns.name === undefined && columns.code !== undefined) { columns.name = columns.code; delete columns.code; }
    if (columns.name !== undefined && Object.keys(columns).length + other.length > 1) return {at, columns, other};
  }
  return null;
}

// sheets: one or more tables. Gives {products: [{name, cat, summary, url, photo, pages, items}], notices}
export function readRows(sheets) {
  const found = sheets.map(rows => ({rows, head: headed(rows)})).filter(s => s.head), notices = [];
  if (!found.length) throw new HttpError(422, 'No column called Product was found. Give the first row headings such as Product, Model, Description and Size, or start from the template.');
  const products = new Map(), other = new Set(), repeated = new Set(); let money = 0, priced = false, links = 0;
  const text = (s, max) => { const t = String(s ?? ''), without = t.replace(MONEY, ' '); if (without !== t) money++; return clean(without, max); };
  for (const {rows, head: {at, columns: c, other: o}} of found) {
    o.forEach(x => other.add(clean(x, 60))); priced ||= !!c.price;
    let last = '';
    for (const row of rows.slice(at + 1)) {
      const cell = k => c[k] === undefined ? '' : row[c[k]] || '', model = clean(cell('model'), 120), code = clean(cell('code'), 60), name = clean(cell('name'), 120) || (model || code ? last : '');
      if (!name) continue;
      last = name;
      const key = fold(name).replace(/[^a-z0-9]+/g, ' ').trim(), p = products.get(key) || {name, cat: '', url: '', photo: '', pages: new Set(), rows: []};
      products.set(key, p);
      const unit = /\b(in|inches|cm|mm)\b/.exec(fold(rows[at][c.w] ?? '').replace(/[^a-z]+/g, ' '))?.[1]?.replace('inches', 'in') || '', sides = [['W', 'w'], ['D', 'd'], ['H', 'h']].map(([l, k]) => [l, clean(cell(k), 30)]).filter(([, v]) => v);
      const url = link(cell('url').trim()); if (cell('url').trim() && !url) links++;
      p.cat ||= clean(cell('cat'), 80); if (cell('page')) p.pages.add(clean(cell('page'), 20));
      const item = model && code && !fold(model).includes(fold(code)) ? `${model}, ${code}`.slice(0, 120) : model || code;
      p.rows.push({name: item, text: text(cell('text'), 1200), size: text(cell('size'), 200) || sides.map(([l, v]) => `${v}${unit && /^[\d./ ]+$/.test(v) ? ' ' + unit : ''} ${l}`).join(' × ').slice(0, 200), url, photo: clean(cell('photo'), 200)});
    }
  }
  const list = [...products.values()].map(({rows, pages, ...p}) => {
    const own = rows.filter(r => !r.name), models = rows.filter(r => r.name), told = new Set(models.map(r => r.text).filter(Boolean)), shared = models.length > 1 && told.size === 1 ? [...told][0] : '', items = new Map();
    for (const m of models) { const k = fold(m.name); if (items.has(k)) repeated.add(m.name); else items.set(k, {name: m.name, size: m.size, text: shared ? '' : m.text.slice(0, 600), url: m.url, photo: m.photo}); }
    const first = k => own.map(r => r[k]).find(Boolean) || '';
    if (!models.length && own[0]?.size) p.size = own[0].size;
    return {...p, summary: [first('text') || shared, p.size && `Size: ${p.size}.`].filter(Boolean).join(' ').slice(0, 1200), url: first('url'), photo: first('photo'), pages: [...pages].join(', ').slice(0, 60), items: [...items.values()]};
  }).map(({size, ...p}) => p);
  if (!list.length) throw new HttpError(422, 'The file has headings but no products under them.');
  if (priced) notices.push('The price columns were left out. Prices are never part of the website.');
  if (money) notices.push(`A price was taken out of ${money === 1 ? 'one description' : money + ' descriptions'}. Check that the text still reads well.`);
  if (other.size) notices.push(`These columns were not used: ${[...other].slice(0, 12).join(', ')}.`);
  if (repeated.size) notices.push(`These models are in the file twice, and the first one was used: ${[...repeated].slice(0, 8).join(', ')}.`);
  if (links) notices.push('Links that don’t start with https:// were left out.');
  return {products: list, notices, used: [...new Set(found.flatMap(f => Object.keys(f.head.columns)))].filter(k => LABEL[k]).map(k => LABEL[k])};
}

// ---------- which product is it? ----------
const bare = (s, maker) => fold(s).replace(new RegExp('\\b' + fold(maker).replace(/[^a-z0-9 ]/g, '.') + '\\b', 'g'), ' ').replace(/[^a-z0-9]+/g, ' ').trim() || fold(s).replace(/[^a-z0-9]+/g, ' ').trim();
const pairs = s => { const t = s.replace(/ /g, ''), m = new Map(); for (let i = 0; i < t.length - 1; i++) { const k = t.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
function alike(a, b) { if (a === b) return 1; const x = pairs(a), y = pairs(b); let same = 0, all = 0; for (const [k, n] of x) { same += Math.min(n, y.get(k) || 0); all += n; } for (const n of y.values()) all += n; return all ? 2 * same / all : 0; }
const inside = (a, b) => { const [s, l] = a.length < b.length ? [a, b] : [b, a]; return s.length > 3 && ` ${l} `.includes(` ${s} `); };
const modelsOf = d => [...new Set([...(d.modelNames || []), ...(d.items || []).map(i => i.name)])];

// record: Cal's products from this maker, [{id, data, status}]. exact: the one it certainly is. close: the ones worth asking about.
export function find(p, record) {
  const name = bare(p.name, record[0]?.data.maker || ''), exact = record.filter(r => bare(r.data.name, r.data.maker) === name);
  if (exact.length === 1) return {exact: exact[0], close: []};
  const mine = new Set(p.items.map(i => fold(i.name)));
  const close = record.map(r => { const n = bare(r.data.name, r.data.maker), shared = modelsOf(r.data).filter(m => mine.has(fold(m))).length; return [Math.max(alike(name, n), inside(name, n) ? 0.8 : 0, shared ? 0.9 : 0), r]; }).filter(([s]) => s >= 0.6).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([, r]) => r);
  return {exact: null, close: exact.length ? exact : close};
}
// What this catalog would change on a product. The website's own name and type stay unless a person changes them, and
// something the catalog leaves empty changes nothing.
export function changes(p, d) {
  const f = {}, had = new Map((d.items || []).map(i => [fold(i.name), i])), names = new Set((d.modelNames || []).map(fold));
  if (p.summary && p.summary !== d.summary) f.summary = p.summary;
  if (p.url && p.url !== d.source) f.source = p.url;
  if (p.img && p.img !== d.img) Object.assign(f, {img: p.img, w: p.w, h: p.h, kind: p.kind});
  const items = p.items.map(i => { const o = had.get(fold(i.name)), out = {name: o?.name || (d.modelNames || []).find(n => fold(n) === fold(i.name)) || i.name}; for (const k of ['size', 'text', 'url']) if (i[k] && i[k] !== o?.[k]) out[k] = i[k]; if (i.img && i.img !== o?.img) Object.assign(out, {img: i.img, w: i.w, h: i.h}); return out; })
    .filter(i => Object.keys(i).length > 1 || !had.has(fold(i.name)) && !names.has(fold(i.name)));
  if (items.length) f.items = items;
  return f;
}
export const unlisted = (p, d) => p.items?.length ? modelsOf(d).filter(m => !p.items.some(i => fold(i.name) === fold(m))) : [];
// a new product without a photo of its own shows its first model's
const asNew = (p, cats) => { const f = {name: p.name, cat: cats.find(c => fold(c) === fold(p.cat)) || ''}; if (!p.img) p = {...p, ...(({img, w, h, kind}) => ({img, w, h, kind}))(p.items.find(i => i.img) || {})}; if (p.summary) f.summary = p.summary; if (p.url) f.source = p.url; if (p.img) Object.assign(f, {img: p.img, w: p.w, h: p.h, kind: p.kind}); if (p.items.length) f.items = p.items.map(({name, size, text, url, img, w, h}) => ({name, ...(size && {size}), ...(text && {text}), ...(url && {url}), ...(img && {img, w, h})})); return f; };
// a permanent id nobody has used: it never changes again, even if the name does
export function newId(name, maker, taken) {
  const slug = s => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''), own = slug(name), base = (own.startsWith(slug(maker)) ? own : `${slug(maker)}-${own}`).slice(0, 70).replace(/-+$/, '');
  let id = base; for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id); return id;
}

// photos: [{file, img, w, h, kind}]. A photo belongs to the row that names its file, or to the product or model it is named after.
export function withPhotos(products, photos) {
  const stem = s => fold(s).replace(/\.(jpe?g|png|webp)$/, '').split(/[\\/]/).pop().replace(/[^a-z0-9]+/g, ''), by = new Map(photos.map(p => [stem(p.file), p])), used = new Set();
  const give = (x, key) => { const p = by.get(stem(key)) ; if (!p) return x; used.add(p); return {...x, img: p.img, w: p.w, h: p.h, kind: p.kind}; };
  const out = products.map(p => { const q = give(p, p.photo || p.name); return {...q, items: p.items.map(i => give(i, i.photo || i.name))}; });
  const left = photos.filter(p => !used.has(p)).map(p => p.file), named = products.flatMap(p => [p.photo, ...p.items.map(i => i.photo)]).filter(n => n && !by.has(stem(n)));
  return {products: out, notices: [...(left.length ? [`These photos match no product, so add them by hand: ${left.slice(0, 12).join(', ')}.`] : []), ...(named.length ? [`These photos are named in the file but were not uploaded: ${named.slice(0, 12).join(', ')}.`] : [])]};
}

// The whole draft: one entry per product in the catalog, then the ones a complete catalog leaves out.
export function draft(products, record, {complete, taken, cats}) {
  const maker = record[0].data.maker, claimed = new Set(), ids = new Set(taken);
  const items = products.map(p => {
    const {exact, close} = find(p, record), found = {...p, close: close.map(r => r.id)};
    if (exact && !claimed.has(exact.id)) { claimed.add(exact.id); const fields = changes(p, exact.data); return {found, pages: p.pages, match: Object.keys(fields).length || exact.status === 'retired' ? 'changed' : 'same', product_id: exact.id, fields}; }
    if (exact || close.length) return {found: {...found, close: exact ? [exact.id] : found.close}, pages: p.pages, match: 'check', product_id: null, fields: {}};
    return {found, pages: p.pages, match: 'new', product_id: newId(p.name, maker, ids), fields: asNew(p, cats)};
  });
  const asked = new Set(items.flatMap(i => i.match === 'check' ? i.found.close : []));
  if (complete) for (const r of record) if (r.status === 'live' && !claimed.has(r.id) && !asked.has(r.id)) items.push({found: {name: r.data.name, items: []}, pages: '', match: 'missing', product_id: r.id, fields: {}});
  return items;
}
export {asNew};
