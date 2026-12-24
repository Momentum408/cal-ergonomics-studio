// The website editor: reading a catalog, matching it, showing it on every catalogue page, and who may do what.
// Every product, model and price in here is made up.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {existsSync, readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {deflateRawSync} from 'node:zlib';
import {createPerson, enrolMfa, must, resetProducts, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {changes, draft, find, newId, readRows, withPhotos} from '../server/catalog-read.mjs';
import {catalogue, siteData} from '../server/catalogue.mjs';
import {layOver, siteOverlay} from '../server/site-overlay.mjs';
import {siteRecord} from '../server/site-record.mjs';
import {readText, readWorkbook} from '../server/spreadsheet.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), base = siteData(root), families = base.calCatalog.families, sunline = families.filter(f => f.makerSlug === 'sunline'), record = list => list.map(f => ({id: f.id, status: 'live', data: f}));
const cats = [...new Set(families.map(f => f.cat))], read = text => readRows([readText(text)]), SUN = record(sunline), [one, two] = sunline;

// a small real .xlsx, so the reader meets the same zip a spreadsheet program writes
export function workbook(rows, {name = 'Sheet1'} = {}) {
  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), col = n => String.fromCharCode(65 + n), shared = [], at = s => { let i = shared.indexOf(s); if (i < 0) i = shared.push(s) - 1; return i; };
  const sheet = rows.map((r, y) => `<row r="${y + 1}">${r.map((c, i) => c === '' ? '' : typeof c === 'number' ? `<c r="${col(i)}${y + 1}"><v>${c}</v></c>` : `<c r="${col(i)}${y + 1}" t="s"><v>${at(c)}</v></c>`).join('')}</row>`).join('');
  const files = {'[Content_Types].xml': '<Types/>', 'xl/workbook.xml': `<workbook xmlns:r="r"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`, 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Type="x/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<worksheet><sheetData>${sheet}</sheetData></worksheet>`, 'xl/sharedStrings.xml': `<sst>${shared.map(s => `<si><t>${x(s)}</t></si>`).join('')}</sst>`};
  const parts = [], index = []; let where = 0;
  for (const [file, text] of Object.entries(files)) {
    const n = Buffer.from(file), raw = Buffer.from(text), data = deflateRawSync(raw), h = Buffer.alloc(30), c = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt32LE(data.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(where, 42);
    parts.push(h, n, data); index.push(c, n); where += 30 + n.length + data.length;
  }
  const dir = Buffer.concat(index), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(5, 8); end.writeUInt16LE(5, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(where, 16);
  return Buffer.concat([...parts, dir, end]);
}

test('a spreadsheet, a CSV and pasted rows read the same, and prices never come in', () => {
  const rows = [['Test catalog 2027'], [], ['Product', 'Type', 'Model', 'Model number', 'Description', 'Width (in)', 'Depth (in)', 'List Price', 'Page', 'Warehouse'], ['Test Lounge', 'Tables', 'Low', 'TL-1', 'A low table, $1,240.00 list.', 30, 20, 1240, 4, 'B2'], ['', '', 'High', 'TL-2', 'A high table.', 30, 24, 1440, 5, 'B2']];
  const sheets = readWorkbook(workbook(rows)), csv = rows.map(r => r.map(c => /[",]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\r\n'), tabs = rows.map(r => r.join('\t')).join('\n');
  const got = [readRows(sheets), read(csv), read(tabs)]; assert.deepEqual(got[1].products, got[0].products); assert.deepEqual(got[2].products, got[0].products);
  const [{products, notices}] = got; assert.equal(products.length, 1); assert.deepEqual(products[0].items.map(i => [i.name, i.size]), [['Low, TL-1', '30 in W × 20 in D'], ['High, TL-2', '30 in W × 24 in D']]); assert.equal(products[0].pages, '4, 5');
  assert.doesNotMatch(JSON.stringify(products), /1,?[24]40|\$/); assert.match(notices.join(' '), /price columns were left out[\s\S]*Warehouse/);
  assert.throws(() => read('a,b\n1,2'), /No column called Product/); assert.throws(() => readWorkbook(Buffer.from('not a zip')), e => e.status === 422);
  assert.doesNotMatch(JSON.stringify(read('Product,Description\nX,"<script>alert(1)</script> 24"" wide"').products), /[<>]|\\"/);
});
test('matching: sure when the name is the same, a question when it is only alike, and nothing is dropped', () => {
  const p = (name, items = []) => ({name, cat: '', summary: 'New text.', url: '', pages: '', items}), opts = {complete: true, taken: families.map(f => f.id), cats};
  assert.equal(find(p('SUNLINE ' + one.name.toUpperCase()), SUN).exact.id, one.id); const near = find(p(one.name + 's'), SUN); assert.equal(near.exact, null); assert.ok(near.close.some(r => r.id === one.id));
  const items = draft([p(one.name), p(two.name + ' Plus'), p('Zebra Quilt Rack')], SUN, opts), of = m => items.filter(i => i.match === m);
  assert.deepEqual(of('changed')[0].fields, {summary: 'New text.'}); assert.equal(of('check').length, 1); assert.equal(of('new')[0].product_id, 'sunline-zebra-quilt-rack'); assert.ok(!of('missing').some(i => [one.id, two.id].includes(i.product_id))); assert.equal(draft([p(one.name)], SUN, {...opts, complete: false}).length, 1);
  assert.deepEqual(changes({...p(one.name), summary: ''}, one), {}); const taken = new Set(['sunline-a']); assert.equal(newId('A', 'Sunline', taken), 'sunline-a-2');
  const photo = {file: 'zebra quilt rack.jpg', img: 'site-photos/x.jpg', w: 1, h: 1, kind: 'photo'}, w = withPhotos([p('Zebra Quilt Rack')], [photo, {...photo, file: 'other.jpg'}]); assert.equal(w.products[0].img, photo.img); assert.match(w.notices[0], /other\.jpg/);
});

// ---------- on the pages ----------
const html = p => readFileSync(root + p.replace(/^\//, '') + (p.endsWith('/') ? 'index.html' : ''), 'utf8'), fresh = {...one, id: 'sunline-test-bench', name: 'Test Bench', maker: 'Sunline', makerSlug: 'sunline', summary: 'A bench for tests. More.', img: '', w: 0, h: 0, kind: '', models: 0, modelNames: [], mi: [], items: [{name: 'Bench 48', size: '48 in W'}], source: 'https://example.com/bench'};
const change = (data, more) => ({id: data.id, status: 'live', edited: true, was: [], data, ...more}), over = list => { const d = structuredClone(base); layOver(d, list); return siteOverlay(d, base, list); };
test('with nothing published, and after everything is taken back, pages are exactly the site’s own', () => {
  assert.equal(over([]).on, false); assert.equal(over([change(one, {edited: false})]).on, false);
  const same = over([change(two, {data: {...two}})]); for (const p of ['/products/', '/manufacturers/', '/products/sections/', `/products/${one.id}/`]) assert.equal(same.page(p, html(p)), html(p), p);
});
test('one change reaches the library, the maker page, both scroll catalogs, the lists and the product page', () => {
  const renamed = {...one, name: 'Renamed Thing', summary: 'Changed words.'}, o = over([change(renamed), change(fresh), change(two, {status: 'retired'})]), slug = base.calSectionOf[one.id][0], pages = ['/products/', '/manufacturers/sunline/', '/products/sections/sunline/', `/products/sections/${slug}/`];
  for (const p of pages) { const page = o.page(p, html(p)); assert.match(page, /Renamed Thing/, p); assert.match(page, /Test Bench/, p); assert.ok(!new RegExp(`(data-id="${two.id}"|href="[./]*${two.id}/index\\.html")`).test(page), p + ' still offers ' + two.id); assert.equal((page.match(/undefined|\bNaN\b/g) || []).length, (html(p).match(/undefined|\bNaN\b/g) || []).length, p); }
  assert.match(o.page('/products/', html('/products/')), new RegExp(`${families.length} families`)); assert.match(o.page('/products/sections/', html('/products/sections/')), /Sunline/);
  for (const p of pages.slice(2)) { const page = o.page(p, html(p)), data = JSON.parse(/data-sc-data>([\s\S]*?)<\/script>/.exec(page)[1]); assert.equal(data.length, +/--n:(\d+)/.exec(page)[1], p); assert.equal(data.length, (page.match(/<figure class="sc-item/g) || []).length); assert.equal(data.length, (/<ul class="sc-cards">([\s\S]*?)<\/ul>/.exec(page)[1].match(/<li>/g) || []).length); }
  const own = o.page(`/products/${one.id}/`, html(`/products/${one.id}/`)); assert.match(own, /<h1 id="pp-title">Renamed Thing/); assert.match(own, /<p class="lede">Changed words\./);
  assert.match(o.page(`/products/${two.id}/`, html(`/products/${two.id}/`)), /No longer in Cal’s catalogue/); assert.equal(o.borrows(`/products/${one.id}/`), null);
});
test('every other product page stays the same, and every catalogue page survives a change', () => {
  const renamed = {...one, name: 'Renamed Thing'}, o = over([change(renamed)]), changed = [];
  for (const f of families) if (f.id !== one.id) { const p = `/products/${f.id}/`, page = o.page(p, html(p)); if (page !== html(p)) { changed.push(f.id); assert.match(page, /Renamed Thing/); } } // only where it is a related product
  for (const d of readdirSync(root + 'products/sections')) if (existsSync(`${root}products/sections/${d}/index.html`)) { const p = `/products/sections/${d}/`, page = o.page(p, html(p)); assert.doesNotMatch(page, new RegExp(`>${one.name}<`), p); }
  assert.ok(changed.length < 12);
});
test('a new product’s page shows only its own facts', () => {
  const o = over([change(fresh)]), from = o.borrows('/products/sunline-test-bench/'), like = families.find(f => from.includes(`/${f.id}/`)), page = o.page('/products/sunline-test-bench/', html(from)), main = page.slice(0, page.indexOf('class="related"'));
  assert.match(page, /<title>Test Bench · Sunline/); assert.match(page, /Bench 48/); assert.match(page, /data-add="sunline-test-bench"/);
  for (const trace of [like.id, like.name, like.source, like.summary].filter(Boolean)) assert.ok(!main.includes(trace), 'left over: ' + trace); assert.ok(!page.slice(page.indexOf('</main>')).includes(like.id));
});
test('a product added here and taken off again keeps its address, its name and nothing else', () => {
  const o = over([change(fresh, {status: 'retired'})]), path = '/products/sunline-test-bench/', page = o.page(path, html(o.borrows(path))); assert.match(page, /No longer in Cal’s catalogue/); assert.match(page, /<title>Test Bench/); assert.doesNotMatch(page, /A bench for tests|Bench 48|example\.com|data-add="sunline-test-bench"/); assert.equal(o.page('/products/', html('/products/')), html('/products/'));
});
test('the browser’s copy of the products gets the same change, and sent papers keep the old name', () => {
  const was = [{until: '2026-12-20T00:00:00Z', name: one.name, img: one.img}], list = [change({...one, name: 'Renamed Thing'}, {was}), change(two, {status: 'retired'}), change(fresh)], w = structuredClone(base); new Function('window', over(list).script())(w);
  assert.equal(w.calProducts[one.id].name, 'Renamed Thing'); assert.ok(!w.calCatalog.families.some(f => f.id === two.id)); assert.ok(w.calProducts['sunline-test-bench']);
  const cat = catalogue(root, list); assert.equal(cat.product(one.id).name, 'Renamed Thing'); assert.equal(cat.on('2026-12-01T00:00:00Z').product(one.id).name, one.name); assert.equal(cat.on('2026-12-22T00:00:00Z').product(one.id).name, 'Renamed Thing'); assert.equal(cat.offered(two.id), false); assert.equal(cat.has(two.id), true); assert.ok(!cat.list.some(p => p.id === two.id));
});
test('if the database is away the website still shows its own files', async () => {
  const quiet = console.error; console.error = () => {}; try { const r = siteRecord({siteRoot: root, api: {rpc: async () => { throw new Error('away'); }}}); await r.refresh(); assert.equal(r.current().on, false); assert.equal(r.cat.product(one.id).name, one.name); } finally { console.error = quiet; }
});

// ---------- in the database ----------
let eve, rae, ada, ana; const run = randomBytes(3).toString('hex'), made = [];
before(async () => {
  assert.ok(+sql('select count(*) from portal.products', {tuples: true}) >= 85, 'Run node portal/scripts/products.mjs first');
  const make = w => createPerson({email: `${w}.${run}@site.test`, password: randomBytes(12).toString('hex'), name: w}); ana = await make('ana'); [eve, rae, ada] = await Promise.all(['eve', 'rae', 'ada'].map(async w => enrolMfa(await make(w))));
  sql(`insert into portal.staff_roles (user_id, role) values ('${eve.id}', 'rep'), ('${rae.id}', 'rep'), ('${ada.id}', 'admin')`); await must(rpc(ada.token, 'set_site_editor', {p_user: eve.id, p_on: true}));
});
after(() => { resetProducts(sql, [one.id, two.id, `sunline-test-rail-${run}`]); if (made.length) sql(`delete from portal.catalog_uploads where id in (${made.map(i => `'${i}'`).join(',')})`); });
const start = async (items, o = {}) => { const id = await must(rpc(eve.token, 'start_catalog', {p_key: randomUUID(), p_maker: 'sunline', p_title: 'Test ' + run, p_complete: false, p_file_name: '', p_file_type: '', p_file: '', p_items: items, p_notices: [], ...o})); made.push(id); return id; };
const row = async id => (await must(rest(eve.token, `products?id=eq.${id}`)))[0], itemsOf = id => must(rest(eve.token, `catalog_items?upload_id=eq.${id}&order=position`)), shown = async id => (await must(rpc(null, 'site_changes'))).find(c => c.id === id);
const answer = async (id, decision) => must(rpc(eve.token, 'answer_catalog_items', {p_upload: id, p_items: Object.fromEntries((await itemsOf(id)).map(i => [i.id, String(i.version)])), p_decision: decision}));

test('only website editors read or change the record, and only an admin names them', async () => {
  const id = await start([{match: 'changed', product_id: one.id, fields: {summary: 'x'}, found: {}}]), denied = [401, 403, 404];
  for (const p of [rae, ada, ana, {token: null}]) {
    for (const [fn, args] of [['start_catalog', {p_key: randomUUID(), p_maker: 'sunline', p_title: 'x', p_complete: false, p_file_name: '', p_file_type: '', p_file: '', p_items: [], p_notices: []}], ['publish_catalog', {p_upload: id}], ['undo_catalog', {p_upload: id}], ['discard_catalog', {p_upload: id}], ['save_product', {p_id: one.id, p_version: 1, p_fields: {name: 'Hacked'}, p_status: 'live'}], ['restore_product', {p_id: one.id, p_version: 1, p_to: 1}], ['add_site_photo', {p_data: 'AAAA', p_ext: 'jpg'}], ['catalog_file', {p_upload: id}], ['answer_catalog_items', {p_upload: id, p_items: {}, p_decision: 'skip'}]]) assert.ok(denied.includes((await rpc(p.token, fn, args)).status), fn);
    for (const t of ['products', 'product_versions', 'catalog_uploads', 'catalog_items']) { const r = await rest(p.token, t + '?limit=1'); assert.ok(denied.includes(r.status) || r.body.length === 0, t); }
  }
  for (const p of [eve, rae, ana]) assert.ok(denied.includes((await rpc(p.token, 'set_site_editor', {p_user: rae.id, p_on: true})).status)); assert.equal((await rpc(ada.token, 'set_site_editor', {p_user: ana.id, p_on: true})).status, 409);
  assert.equal((await rpc(ada.token, 'set_site_editor', {p_user: ada.id, p_on: true})).status, 409); // nobody changes their own access
  for (const t of ['products', 'product_versions', 'catalog_items', 'site_editors']) assert.ok(denied.includes((await rest(eve.token, t, {method: 'DELETE'})).status) || +sql(`select count(*) from portal.${t}`, {tuples: true}) > 0, t);
});
test('an empty record can be filled once by an editor, and a full one never again', async () => {
  const before = sql('select md5(string_agg(id || version || data::text, chr(10) order by id)) from portal.products', {tuples: true}), junk = [{...one, id: 'junk-' + run, name: 'Junk'}];
  for (const p of [rae, ada, ana, {token: null}]) assert.ok([401, 403, 404].includes((await rpc(p.token, 'load_products', {p_families: junk})).status)); assert.equal(await must(rpc(eve.token, 'load_products', {p_families: junk})), 0);
  assert.equal(sql('select md5(string_agg(id || version || data::text, chr(10) order by id)) from portal.products', {tuples: true}), before);
});
test('prices, markup, foreign links and unknown photos are refused by the database itself', async () => {
  const p = await row(one.id); for (const f of [{price: 10}, {net_price: '10'}, {name: '<b>x</b>'}, {name: 'A "x"'}, {source: 'http://x.example'}, {source: 'javascript:alert(1)'}, {cat: 'Spaceships'}, {img: 'site-photos/' + 'a'.repeat(64) + '.jpg', w: 1, h: 1, kind: 'photo'}, {img: '../../x.jpg'}, {makerSlug: 'om-seating'}, {name: ''}, {items: [{name: 'x', price: 3}]}]) assert.equal((await rpc(eve.token, 'save_product', {p_id: p.id, p_version: p.version, p_fields: f, p_status: 'live'})).status, 422, JSON.stringify(f));
  assert.equal((await row(one.id)).version, p.version);
});
test('nothing shows until it is published, everything approved shows at once, and one press takes it all back', async () => {
  const before = await row(one.id), name = `Test Rail ${run}`, pid = `sunline-test-rail-${run}`, id = await start([{match: 'changed', product_id: one.id, fields: {summary: `Words ${run}.`}, found: {}}, {match: 'new', product_id: pid, fields: {name, cat: one.cat, items: [{name: 'R1'}]}, found: {name}}]);
  assert.notEqual((await shown(one.id))?.data.summary, `Words ${run}.`); assert.equal((await rpc(eve.token, 'publish_catalog', {p_upload: id})).status, 422); await answer(id, 'approve');
  assert.equal(await must(rpc(eve.token, 'publish_catalog', {p_upload: id})), 2); assert.equal((await shown(one.id)).data.summary, `Words ${run}.`); assert.equal((await shown(pid)).data.name, name); assert.equal((await rpc(eve.token, 'publish_catalog', {p_upload: id})).status, 409);
  await must(rpc(eve.token, 'undo_catalog', {p_upload: id})); const now = await row(one.id); assert.deepEqual([now.data, now.status, now.edited], [before.data, before.status, before.edited]); assert.equal((await shown(pid)).status, 'retired'); assert.equal((await shown(pid)).data.items, undefined); assert.equal((await must(rest(eve.token, `product_versions?product_id=eq.${one.id}&upload_id=eq.${id}`))).length, 2);
});
test('what a guest can read of the record is what the website shows, and never who did it or a draft', async () => {
  const draftOf = await start([{match: 'changed', product_id: one.id, fields: {summary: `Secret draft ${run}.`}, found: {}}]), all = await must(rpc(null, 'site_changes')), text = JSON.stringify(all); assert.ok(draftOf && all.length);
  for (const c of all) assert.deepEqual(Object.keys(c).sort(), ['data', 'edited', 'id', 'status', 'was']); assert.doesNotMatch(text, new RegExp(`Secret draft|${eve.id}|site\\.test|by_name|upload_id`));
});
test('an older answer never overwrites a newer change', async () => {
  const id = await start([{match: 'changed', product_id: two.id, fields: {summary: `Late ${run}.`}, found: {}}]), p = await row(two.id); await answer(id, 'approve');
  await must(rpc(eve.token, 'save_product', {p_id: two.id, p_version: p.version, p_fields: {summary: `Newer ${run}.`}, p_status: 'live'})); const late = await rpc(eve.token, 'publish_catalog', {p_upload: id}); assert.equal(late.status, 409); assert.match(JSON.stringify(late.body), /changed after you checked it/);
  assert.equal((await rpc(eve.token, 'save_product', {p_id: two.id, p_version: p.version, p_fields: {summary: 'x'}, p_status: 'live'})).status, 409); await must(rpc(eve.token, 'restore_product', {p_id: two.id, p_version: p.version + 1, p_to: p.version})); assert.deepEqual((await row(two.id)).data, p.data);
  const again = await start([{match: 'changed', product_id: two.id, fields: {summary: `Then ${run}.`}, found: {}}]); await answer(again, 'approve'); await must(rpc(eve.token, 'publish_catalog', {p_upload: again})); let v = (await row(two.id)).version; await must(rpc(eve.token, 'save_product', {p_id: two.id, p_version: v, p_fields: {summary: `By hand ${run}.`}, p_status: 'live'}));
  assert.equal((await rpc(eve.token, 'undo_catalog', {p_upload: again})).status, 409); await must(rpc(eve.token, 'restore_product', {p_id: two.id, p_version: v + 1, p_to: v})); await must(rpc(eve.token, 'undo_catalog', {p_upload: again})); assert.deepEqual((await row(two.id)).data, p.data);
  const [i] = await itemsOf(id); assert.equal((await rpc(eve.token, 'answer_catalog_items', {p_upload: id, p_items: {[i.id]: '1'}, p_decision: 'skip'})).status, 409);
});
test('a photo stays private until a published product uses it, and only real photos are kept', async () => {
  const webp = Buffer.concat([Buffer.from('RIFF0000WEBP'), randomBytes(120)]), pid = await must(rpc(eve.token, 'add_site_photo', {p_data: webp.toString('base64'), p_ext: 'webp'})); assert.equal(await must(rpc(null, 'site_photo', {p_id: pid})), null); assert.equal(await must(rpc(rae.token, 'site_photo', {p_id: pid})), null); assert.ok(await must(rpc(eve.token, 'site_photo', {p_id: pid})));
  assert.equal((await rpc(eve.token, 'add_site_photo', {p_data: Buffer.from('<svg onload=alert(1)>'.repeat(9)).toString('base64'), p_ext: 'webp'})).status, 422);
});
test('someone who loses the permission loses the tools at once', async () => {
  const mark = await must(rpc(eve.token, 'access_mark', {p_record: null})); await must(rpc(ada.token, 'set_site_editor', {p_user: eve.id, p_on: false})); assert.notEqual(await must(rpc(eve.token, 'access_mark', {p_record: null})), mark); assert.ok([403, 404].includes((await rpc(eve.token, 'save_product', {p_id: one.id, p_version: 1, p_fields: {}, p_status: 'live'})).status));
  await must(rpc(ada.token, 'set_site_editor', {p_user: eve.id, p_on: true}));
});
