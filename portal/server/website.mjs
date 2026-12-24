// Routes for the website editor. The database decides who may do this and checks every change again (migration 0021).
import {HttpError} from './backend.mjs';
import {TEMPLATE, asNew, changes, clean, draft, newId, readRows, withPhotos} from './catalog-read.mjs';
import {csv} from './files.mjs';
import {siteData} from './catalogue.mjs';
import {readText, readWorkbook} from './spreadsheet.mjs';
import {pageRoutes} from './pages.mjs';
import {sliderRoutes} from './sliders.mjs';
import * as v from './website-views.mjs';

const TYPES = {xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', pdf: 'application/pdf'}, PHOTO = /^site-photos\/[0-9a-f]{64}\.(webp|jpg|png)$/;
const TEXTS = ['name', 'cat', 'summary', 'choose', 'need', 'source'];

export function websiteRoutes({api, go, text, uuidOf, needStaff, one, UUID, names, limit, record, siteRoot}) {
  const W = '/portal/website', ID = '[a-z0-9][a-z0-9-]{1,79}', get = (ctx, path) => api.get(ctx.token, path), rpc = (ctx, fn, args) => api.rpc(ctx.token, fn, args), editor = ctx => needStaff(ctx, 'editor');
  const attempt = async (run, again) => { try { return await run(); } catch (e) { if (![400, 409, 422].includes(e.status)) throw e; return {...await again(e.message), status: e.status}; } };
  const brief = r => ({id: r.id, status: r.status, edited: r.edited, version: r.version, name: r.data.name, maker: r.data.maker, slug: r.data.makerSlug, cat: r.data.cat, img: r.data.img, data: r.data});
  const all = ctx => get(ctx, 'products?order=id&limit=2000');
  // a new database starts with the website's own products, loaded the first time an editor looks
  const everything = async ctx => { let rows = await all(ctx); if (!rows.length) { await rpc(ctx, 'load_products', {p_families: siteData(siteRoot).calCatalog.families}); rows = await all(ctx); } return rows.map(brief); };
  const makersOf = rows => [...new Map(rows.map(r => [r.slug, r.maker]))].map(([slug, name]) => ({slug, name})).sort((a, b) => a.name.localeCompare(b.name)), catsOf = rows => [...new Set(rows.map(r => r.cat))].sort();
  const scripts = ['website.js'];

  // ---------- forms ----------
  const photoOf = (form, pre = '') => { const img = text(form, pre + 'img', 120); return PHOTO.test(img) ? {img, w: Math.min(+form[pre + 'w'] || 0, 20000), h: Math.min(+form[pre + 'h'] || 0, 20000)} : {}; };
  const typed = form => { const f = Object.fromEntries(TEXTS.map(k => [k, ['cat', 'source'].includes(k) ? text(form, k, 500) : clean(form[k], {name: 120, summary: 1200, choose: 600, need: 400}[k])])), p = photoOf(form), items = [];
    if (p.img) Object.assign(f, p, {kind: form.kind === 'cutout' ? 'cutout' : 'photo'});
    for (let i = 0; i < Math.min(+form.models || 0, 320); i++) { const pre = `m${i}_`, name = clean(form[pre + 'name'], 120); if (name) items.push({name, size: clean(form[pre + 'size'], 200), text: clean(form[pre + 'text'], 600), url: text(form, pre + 'url', 500), ...photoOf(form, pre)}); }
    return {...f, items}; };
  // only what is really different goes to the database; an emptied box empties the text on the website
  const diff = (f, d) => { const out = {}, had = new Map((d.items || []).map(i => [i.name.toLowerCase(), i]));
    for (const k of TEXTS) if (f[k] !== (d[k] || '')) out[k] = f[k];
    if (f.img && f.img !== d.img) Object.assign(out, {img: f.img, w: f.w, h: f.h, kind: f.kind});
    const listed = new Set((d.modelNames || []).map(n => n.toLowerCase()));
    const items = f.items.map(i => { const o = had.get(i.name.toLowerCase()) || {}, x = {name: i.name}; for (const k of ['size', 'text', 'url', 'img', 'w', 'h']) if ((i[k] ?? '') !== (o[k] ?? '') && (i[k] || o[k])) x[k] = i[k] ?? ''; return x; }).filter(x => Object.keys(x).length > 1 || !had.has(x.name.toLowerCase()) && !listed.has(x.name.toLowerCase()));
    if (items.length) out.items = items;
    return out; };
  const fresh = f => Object.fromEntries(Object.entries({...f, items: f.items.map(i => Object.fromEntries(Object.entries(i).filter(([, x]) => x)))}).filter(([k, x]) => ['name', 'cat'].includes(k) || (Array.isArray(x) ? x.length : x)));
  const blank = n => Array.from({length: n}, () => ({}));

  // ---------- pages ----------
  async function home(ctx, error) {
    const [uploads, products, recent] = await Promise.all([get(ctx, 'catalog_uploads?order=created_at.desc&limit=60'), everything(ctx), get(ctx, 'product_versions?change=neq.import&order=at.desc&limit=8&select=product_id,change,source,status,by_name,at,name:data->>name')]);
    return {title: 'Website', body: v.home({uploads, products, recent, error, names: await names(ctx, [...new Set(uploads.map(u => u.created_by))])})};
  }
  const uploadPage = async (ctx, more = {}) => ({title: 'Upload a catalog', narrow: true, scripts, body: v.upload({makers: makersOf(await everything(ctx)), ...more})});
  const openCatalog = async (ctx, id) => one(await get(ctx, `catalog_uploads?id=eq.${id}`));
  async function catalogPage(ctx, id, error) {
    const [u, items, all] = await Promise.all([openCatalog(ctx, id), get(ctx, `catalog_items?upload_id=eq.${id}&order=position`), everything(ctx)]);
    return {title: u.title, body: v.catalog({u, items, error, file: !!u.file_name && u.status !== 'discarded', products: new Map(all.map(p => [p.id, p])), names: await names(ctx, [u.created_by])})};
  }
  async function itemPage(ctx, m, {error, f} = {}) {
    const [u, all] = await Promise.all([openCatalog(ctx, m[1]), everything(ctx)]), i = m[2] ? one(await get(ctx, `catalog_items?id=eq.${m[2]}&upload_id=eq.${m[1]}`)) : {match: 'new', fields: {}, found: null, pages: f?.pages || ''};
    const p = ['changed', 'same', 'missing'].includes(i.match) ? all.find(x => x.id === i.product_id) : null, now = {...(p?.data || {}), ...i.fields, said: p ? '' : i.found?.cat}, close = i.found?.close || [];
    const mine = all.filter(x => x.slug === u.maker_slug).sort((a, b) => close.includes(b.id) - close.includes(a.id) || a.name.localeCompare(b.name));
    const merged = (i.fields.items || []).map(x => ({...(p?.data.items || []).find(o => o.name.toLowerCase() === x.name.toLowerCase()), ...x}));
    return {title: now.name || i.found?.name || 'Add a product', scripts, body: v.item({u, i, p, v: f ? {...now, ...f, img: f.img || now.img} : now, models: [...(f ? f.items : merged), ...blank(i.id ? 1 : 3)], choices: mine, cats: catsOf(all), error})};
  }
  async function productPage(ctx, id, {error, f, saved} = {}) {
    const [rows, versions] = await Promise.all([everything(ctx), get(ctx, `product_versions?product_id=eq.${id}&order=version.desc&limit=100`)]), p = one(rows.filter(r => r.id === id));
    return {title: p.name, scripts, body: v.product({p, versions, error, saved, cats: catsOf(rows), v: f ? {...p.data, ...f, img: f.img || p.data.img} : p.data, models: [...(f ? f.items : p.data.items || []), ...blank(1)]})};
  }

  async function read(ctx, form) {
    const all = await everything(ctx), mine = all.filter(r => r.slug === form.maker), rows = String(form.rows || ''), name = clean(form.file_name, 200), ext = /\.(xlsx|csv|pdf)$/i.exec(name)?.[1].toLowerCase(), data = typeof form.file === 'string' ? form.file : '';
    if (!mine.length) throw new HttpError(422, all.length ? 'Choose the manufacturer. Only lines Cal represents can be added.' : 'The product record is still empty. Ask whoever runs the portal to load the website’s products first.');
    if (data && !ext) throw new HttpError(422, 'Upload a PDF, an Excel file (.xlsx) or a CSV file.');
    if (!data && !rows.trim()) throw new HttpError(422, 'Choose a file, or paste the rows.');
    const bytes = data ? Buffer.from(data, 'base64') : null; if (bytes?.length > 10485760) throw new HttpError(422, 'That file is over 10 MB. Split it, or save it smaller.');
    if (ext === 'pdf' && !bytes.subarray(0, 1024).includes('%PDF-')) throw new HttpError(422, 'That file is not a PDF.');
    const sheets = rows.trim() ? [readText(rows)] : ext === 'xlsx' ? readWorkbook(bytes) : ext === 'csv' ? [readText(new TextDecoder(bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le' : utf8(bytes) ? 'utf-8' : 'windows-1252').decode(bytes))] : null;
    const photos = (Array.isArray(form.photos) ? form.photos.slice(0, 200) : []).filter(p => PHOTO.test(p?.img)).map(p => ({file: clean(p.file, 200), img: p.img, w: Math.min(+p.w || 0, 20000), h: Math.min(+p.h || 0, 20000), kind: p.kind === 'cutout' ? 'cutout' : 'photo'}));
    const found = sheets ? readRows(sheets) : {products: [], notices: ['Reading PDFs automatically is not switched on yet. Open the PDF and add its products by hand, or upload a spreadsheet of them.'], used: []}, matched = withPhotos(found.products, photos);
    const items = draft(matched.products, mine, {complete: !!form.complete && found.products.length > 0, taken: all.map(r => r.id), cats: catsOf(all)});
    if (items.length > 400) throw new HttpError(422, 'A catalog can hold up to 400 products. Split it and upload the parts.');
    return rpc(ctx, 'start_catalog', {p_key: uuidOf(form.key), p_maker: form.maker, p_title: clean(form.title, 160), p_complete: !!form.complete, p_file_name: data ? name : '', p_file_type: data ? TYPES[ext] : '', p_file: data, p_items: items, p_notices: [...found.used.length ? [`Read ${found.products.length === 1 ? '1 product' : found.products.length + ' products'} from these columns: ${found.used.join(', ')}.`] : [], ...found.notices, ...matched.notices]});
  }
  const utf8 = b => { try { new TextDecoder('utf-8', {fatal: true}).decode(b); return true; } catch { return false; } };
  const C = `${W}/catalogs/(${UUID})`, I = `${C}/items/(${UUID})`;
  const changed = async (ctx, run) => { const out = await run(); await record.refresh(); return out; };

  return [
    ...sliderRoutes({base: W, editor, get, rpc, go, uuidOf, one, UUID, everything, attempt, changed}),
    ...pageRoutes({base: W, editor, get, rpc, go, one, attempt, changed, record, siteRoot}),
    [`GET ${W}`, ({ctx}) => { editor(ctx); return home(ctx); }],
    [`GET ${W}/upload`, ({ctx, url}) => { editor(ctx); return uploadPage(ctx, {f: {maker: url.searchParams.get('maker')}}); }],
    [`GET ${W}/template\\.csv`, ({ctx}) => { editor(ctx); return {file: csv([TEMPLATE, ['Example desk', 'Tables', 'Example desk 48', 'EX-48', 'One sentence about this model.', '48 W × 24 D in', 'https://', 'example-desk-48.jpg', '12']]), name: 'catalog-template.csv', type: 'text/csv; charset=utf-8'}; }],
    // the page's script sends JSON and gets an address back; a pasted form works without it
    [`POST ${W}/upload`, async ({ctx, form}) => { editor(ctx); limit('site-upload:' + ctx.user.id, 40, 10);
      return attempt(async () => go(`${W}/catalogs/${await read(ctx, form)}`), error => uploadPage(ctx, {f: form, error})); }],
    [`POST /portal/api/website/upload`, async ({ctx, form}) => { editor(ctx); limit('site-upload:' + ctx.user.id, 40, 10); return {json: {to: `${W}/catalogs/${await read(ctx, form)}`}}; }],
    [`POST /portal/api/website/photo`, async ({ctx, form}) => { editor(ctx); limit('site-photo:' + ctx.user.id, 400, 10);
      if (!['webp', 'jpg', 'png'].includes(form.ext) || typeof form.data !== 'string' || !/^[A-Za-z0-9+/]+=*$/.test(form.data)) throw new HttpError(422, 'Use a JPG, PNG or WebP photo.');
      return {json: {img: 'site-photos/' + await rpc(ctx, 'add_site_photo', {p_data: form.data, p_ext: form.ext})}}; }],
    [`GET ${W}/photo/([0-9a-f]{64}\\.(webp|jpg|png))`, async ({ctx, m}) => { editor(ctx); const data = await rpc(ctx, 'site_photo', {p_id: m[1]}); if (!data) throw new HttpError(404, 'Not found.'); return {file: Buffer.from(data, 'base64'), name: m[1], type: {webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png'}[m[2]]}; }],
    [`GET ${C}`, ({ctx, m}) => { editor(ctx); return catalogPage(ctx, m[1]); }],
    [`GET ${C}/file`, async ({ctx, m}) => { editor(ctx); const u = await openCatalog(ctx, m[1]), [f] = await rpc(ctx, 'catalog_file', {p_upload: u.id}); if (!f) throw new HttpError(404, 'This file is no longer kept.'); return {file: Buffer.from(f.data, 'base64'), name: u.file_name.replace(/[^\w. -]+/g, '_') || 'catalog', type: f.type}; }],
    [`POST ${C}/answer`, ({ctx, m, form}) => { editor(ctx); return attempt(async () => {
      const picked = Object.fromEntries(Object.entries(form).filter(([k]) => new RegExp(`^i_${UUID}$`).test(k)).map(([k, x]) => [k.slice(2), String(x)])); if (!Object.keys(picked).length) throw new HttpError(422, 'Select at least one product.');
      await rpc(ctx, 'answer_catalog_items', {p_upload: m[1], p_items: picked, p_decision: text(form, 'decision', 10)}); return go(`${W}/catalogs/${m[1]}`); }, error => catalogPage(ctx, m[1], error)); }],
    [`GET ${C}/items/new`, ({ctx, m}) => { editor(ctx); return itemPage(ctx, m); }],
    [`POST ${C}/items/new`, ({ctx, m, form}) => { editor(ctx); const f = {...typed(form), pages: clean(form.pages, 60)}; return attempt(async () => {
      const [u, all] = await Promise.all([openCatalog(ctx, m[1]), everything(ctx)]), mine = all.filter(r => r.slug === u.maker_slug), [d] = draft([{...f, url: f.source, pages: f.pages}], mine, {complete: false, taken: all.map(r => r.id), cats: catsOf(all)}), ready = d.match === 'new';
      const id = await rpc(ctx, 'save_catalog_item', {p_upload: u.id, p_id: null, p_version: null, p_item: ready ? {...d, fields: fresh({...f, pages: undefined})} : d, p_decision: ready ? 'approve' : 'open'});
      return go(ready ? `${W}/catalogs/${u.id}` : `${W}/catalogs/${u.id}/items/${id}`); }, error => itemPage(ctx, m, {error, f})); }],
    [`GET ${I}`, ({ctx, m}) => { editor(ctx); return itemPage(ctx, m); }],
    [`POST ${I}`, ({ctx, m, form}) => { editor(ctx); const f = typed(form); return attempt(async () => {
      const [u, items, all] = await Promise.all([openCatalog(ctx, m[1]), get(ctx, `catalog_items?upload_id=eq.${m[1]}`), everything(ctx)]), i = one(items.filter(x => x.id === m[2])), save = (item, decision) => rpc(ctx, 'save_catalog_item', {p_upload: u.id, p_id: i.id, p_version: +form.version || 0, p_item: {pages: i.pages, ...item}, p_decision: decision});
      if (i.match === 'missing') { await save({match: 'missing', product_id: i.product_id}, form.do === 'retire' ? 'retire' : 'skip'); return go(`${W}/catalogs/${u.id}`); }
      const p = all.find(x => x.id === i.product_id && i.match !== 'new'), what = {approve: 'approve', skip: 'skip'}[form.do] || 'open';
      if (p && +form.base !== p.version) throw new HttpError(409, `${p.name} changed on the website after you opened this page. Check your answers against it and approve again.`);
      let fields = what === 'skip' ? i.fields : p ? diff(f, p.data) : fresh(f), match = i.match, product_id = i.product_id;
      if (p) match = Object.keys(fields).length || p.status === 'retired' ? 'changed' : 'same';
      else if (what !== 'skip' && fields.name && fields.name !== i.fields.name) product_id = newId(f.name, u.maker, new Set([...all.map(r => r.id), ...items.filter(x => x.id !== i.id && x.match === 'new').map(x => x.product_id)]));
      await save({match, product_id, fields}, match === 'same' ? 'skip' : what);
      return go(`${W}/catalogs/${m[1]}`); }, error => itemPage(ctx, m, {error, f})); }],
    [`POST ${I}/match`, ({ctx, m, form}) => { editor(ctx); return attempt(async () => {
      const [u, items, all] = await Promise.all([openCatalog(ctx, m[1]), get(ctx, `catalog_items?upload_id=eq.${m[1]}`), everything(ctx)]), i = one(items.filter(x => x.id === m[2])), mine = all.filter(r => r.slug === u.maker_slug), p = mine.find(x => x.id === form.product), others = items.filter(x => x.id !== i.id);
      if (!p && form.product !== 'new') throw new HttpError(422, 'Choose which product this is.');
      if (p && others.some(x => x.product_id === p.id && x.match !== 'missing' && x.decision !== 'skip')) throw new HttpError(409, `Another entry in this catalog already changes ${p.name}. Skip that one first.`);
      const found = {items: [], ...i.found}, fields = p ? changes(found, p.data) : asNew(found, catsOf(all)), match = !p ? 'new' : Object.keys(fields).length || p.status === 'retired' ? 'changed' : 'same';
      await rpc(ctx, 'save_catalog_item', {p_upload: u.id, p_id: i.id, p_version: +form.version || 0, p_item: {match, product_id: p ? p.id : newId(found.name, u.maker, new Set([...all.map(r => r.id), ...others.map(o => o.product_id)])), fields, pages: i.pages}, p_decision: 'open'});
      const missing = others.find(x => p && x.match === 'missing' && x.product_id === p.id); // it is in the catalog after all
      if (missing) await rpc(ctx, 'save_catalog_item', {p_upload: u.id, p_id: missing.id, p_version: missing.version, p_item: {match: 'missing', product_id: p.id}, p_decision: 'skip'});
      // a complete catalog also asks about the look-alikes nothing in it turned out to be
      const spoken = new Set([p?.id, ...others.flatMap(x => [x.product_id, ...(x.match === 'check' ? x.found.close || [] : [])])]);
      if (u.complete) for (const r of mine) if (r.status === 'live' && !spoken.has(r.id)) await rpc(ctx, 'save_catalog_item', {p_upload: u.id, p_id: null, p_version: null, p_item: {found: {name: r.name, items: []}, match: 'missing', product_id: r.id}, p_decision: 'open'});
      return go(match === 'same' ? `${W}/catalogs/${u.id}` : `${W}/catalogs/${u.id}/items/${i.id}`); }, error => itemPage(ctx, m, {error})); }],
    [`POST ${C}/publish`, ({ctx, m}) => { editor(ctx); return attempt(async () => { await changed(ctx, () => rpc(ctx, 'publish_catalog', {p_upload: m[1]})); return go(`${W}/catalogs/${m[1]}`); }, error => catalogPage(ctx, m[1], error)); }],
    [`POST ${C}/undo`, ({ctx, m}) => { editor(ctx); return attempt(async () => { await changed(ctx, () => rpc(ctx, 'undo_catalog', {p_upload: m[1]})); return go(`${W}/catalogs/${m[1]}`); }, error => catalogPage(ctx, m[1], error)); }],
    [`POST ${C}/discard`, ({ctx, m}) => { editor(ctx); return attempt(async () => { await rpc(ctx, 'discard_catalog', {p_upload: m[1]}); return go(W); }, error => catalogPage(ctx, m[1], error)); }],
    [`GET ${W}/products`, async ({ctx, url}) => { editor(ctx); const all = await everything(ctx), q = (url.searchParams.get('q') || '').slice(0, 80).trim(), maker = url.searchParams.get('maker') || '', words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const rows = all.filter(p => (!maker || p.slug === maker) && words.every(w => [p.name, p.maker, p.cat, ...p.data.modelNames || [], ...(p.data.items || []).map(i => i.name)].join(' ').toLowerCase().includes(w))).sort((a, b) => a.maker.localeCompare(b.maker) || a.name.localeCompare(b.name));
      return {title: 'Products', body: v.products({rows, q, maker, makers: makersOf(all)})}; }],
    [`GET ${W}/products/(${ID})`, ({ctx, m, url}) => { editor(ctx); return productPage(ctx, m[1], {saved: url.searchParams.has('saved')}); }],
    [`POST ${W}/products/(${ID})`, ({ctx, m, form}) => { editor(ctx); const f = form.do === 'retire' ? null : typed(form); return attempt(async () => {
      const p = one((await everything(ctx)).filter(r => r.id === m[1]));
      await changed(ctx, () => rpc(ctx, 'save_product', {p_id: p.id, p_version: +form.version || 0, p_fields: f ? diff(f, p.data) : {}, p_status: {retire: 'retired', live: 'live'}[form.do] || p.status})); return go(`${W}/products/${p.id}?saved`); }, error => productPage(ctx, m[1], {error, f})); }],
    [`POST ${W}/products/(${ID})/restore`, ({ctx, m, form}) => { editor(ctx); return attempt(async () => { await changed(ctx, () => rpc(ctx, 'restore_product', {p_id: m[1], p_version: +form.version || 0, p_to: +form.to || 0})); return go(`${W}/products/${m[1]}?saved`); }, error => productPage(ctx, m[1], {error})); }],
  ];
}
