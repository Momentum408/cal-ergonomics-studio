// The website's own pages: which pieces staff can change, how a change lands on the page, and who may do what.
// The words and people are made up.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {siteData} from '../server/catalogue.mjs';
import {PAGES, pieces, rewrite, toHtml, toWords} from '../server/site-pages.mjs';
import {siteOverlay} from '../server/site-overlay.mjs';
import {siteRecord} from '../server/site-record.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), base = siteData(root), html = p => readFileSync(root + p.path.replace(/^\//, '') + 'index.html', 'utf8'), page = id => PAGES.find(p => p.id === id), run = randomBytes(3).toString('hex');
const tags = s => (s.match(/<\/?[a-z][^>]*>/gi) || []).filter(t => !/^<\/?(em|strong|br|sup)\b/.test(t)).join('\n'), img = `site-photos/${'a'.repeat(64)}.webp`;

test('every page offers its words, once each, and nothing that a link, a count or a script fills in', () => {
  for (const p of PAGES) {
    const h = html(p), list = pieces(p, h); assert.ok(list.length >= 3, p.id); assert.equal(new Set(list.map(x => x.key)).size, list.length); assert.ok(list.some(x => x.tag === 'h1'), p.id);
    for (const x of list) { assert.match(x.key, /^(h1|h2|h3|p|li|figcaption|span|img)-[0-9a-f]{10}-\d+$/); if (x.tag === 'img') continue; assert.equal(toWords(toHtml(x.was)), x.was); assert.doesNotMatch(h.slice(x.start, x.end), /<a\b|<span/); assert.doesNotMatch(x.was, /&\w+;|^\d+ famil/); }
  }
  const about = pieces(page('about'), html(page('about'))); assert.ok(about.some(x => x.was === 'Owner / Principal')); assert.ok(about.some(x => x.tag === 'img'));
});
test('changing every piece changes only the words, never the page around them', () => {
  for (const p of PAGES) {
    const h = html(p), list = pieces(p, h).filter(x => x.tag !== 'img'), now = rewrite(p, h, Object.fromEntries(list.map((x, i) => [x.key, {text: `New *words* ${i}`}])));
    assert.equal(tags(now), tags(h), p.id); assert.equal((now.match(/New <em>words<\/em> \d+/g) || []).length, list.length); assert.equal(rewrite(p, h, {}), h);
  }
});
test('words are escaped, and only slanted words, bold and line breaks become tags', () => {
  assert.equal(toHtml('A & "B" <script>\n*c* **d** 2 * 3'), 'A &amp; &quot;B&quot; &lt;script&gt; <br><em>c</em> <strong>d</strong> 2 * 3');
  const p = page('about'), h = html(p), x = pieces(p, h).find(y => y.tag === 'img'), now = rewrite(p, h, {[x.key]: {img, w: 100, h: 50, alt: '"><b>x'}}); assert.match(now, new RegExp(`<img src="../products/${img}" width="100" height="50" alt="&quot;&gt;&lt;b&gt;x"`)); assert.equal(tags(now).split('\n').length, tags(h).split('\n').length);
});
test('a change whose words are no longer on the page is left out', () => { const p = page('about'), h = html(p); assert.equal(rewrite(p, h, {'h1-0000000000-0': {text: 'Lost'}, constructor: {text: 'Lost'}}), h); });
test('only the changed page differs, and an older database still shows the website', async () => {
  const p = page('about'), x = pieces(p, html(p)).find(y => y.tag === 'h3'), o = siteOverlay(base, base, [], [], {about: {[x.key]: {text: 'Prices, made simple'}}}); assert.equal(o.on, true); assert.match(o.page('/about/', html(p)), /<h3>Prices, made simple<\/h3>/);
  for (const q of PAGES) if (q.id !== 'about') assert.equal(o.page(q.path, html(q)), html(q), q.id);
  const r = siteRecord({api: {rpc: async (_, fn) => { if (fn === 'site_page_changes') throw Object.assign(new Error('no'), {status: 404}); return []; }}, siteRoot: root}); await r.refresh(); assert.equal(r.current().on, false);
});

// ---------- the real database ----------
let eve, rae, ada, photo; const id = `test-${run.replace(/\d/g, d => 'ghijklmnop'[d])}`, H = 'h1-0123456789-0', change = text => ({[H]: {was: 'Old', text}}), denied = [401, 403, 404];
before(async () => {
  const make = w => createPerson({email: `${w}.${run}@pages.test`, password: randomBytes(12).toString('hex'), name: w}); [eve, rae, ada] = await Promise.all(['eve', 'rae', 'ada'].map(async w => enrolMfa(await make(w))));
  sql(`insert into portal.staff_roles (user_id, role) values ('${eve.id}', 'rep'), ('${rae.id}', 'rep'), ('${ada.id}', 'admin')`); await must(rpc(ada.token, 'set_site_editor', {p_user: eve.id, p_on: true}));
  photo = 'site-photos/' + await must(rpc(eve.token, 'add_site_photo', {p_data: Buffer.concat([Buffer.from('RIFF0000WEBP'), randomBytes(120)]).toString('base64'), p_ext: 'webp'}));
});
after(() => sql(`delete from portal.site_page_versions where page_id = '${id}'; delete from portal.site_pages where id = '${id}'`));
const save = (version, d, who = eve) => rpc(who.token, 'save_site_page', {p_id: id, p_version: version, p_data: d}), act = (fn, args, who = eve) => rpc(who.token, fn, {p_id: id, ...args}), shown = async () => (await must(rpc(null, 'site_page_changes')))[id];

test('a draft is private until it is published, without the words it replaced, and every version can come back', async () => {
  assert.equal(await must(save(0, change('One'))), 1); assert.equal(await shown(), undefined); assert.equal(await must(act('publish_site_page', {p_version: 1})), 2); assert.deepEqual(await shown(), {[H]: {text: 'One'}});
  assert.equal(await must(save(2, change('Two'))), 3); assert.deepEqual(await shown(), {[H]: {text: 'One'}}); await must(act('publish_site_page', {p_version: 3})); assert.equal((await shown())[H].text, 'Two');
  await must(act('restore_site_page', {p_version: 4, p_to: 1})); assert.equal((await shown())[H].text, 'One'); await must(act('restore_site_page', {p_version: 5, p_to: 0})); assert.equal(await shown(), undefined);
  assert.equal((await act('restore_site_page', {p_version: 6, p_to: 99})).status, 404); assert.equal((await must(rest(eve.token, `site_page_versions?page_id=eq.${id}`))).length, 4);
});
test('only website editors see or change a page, and only through the functions', async () => {
  for (const p of [rae, ada, {token: null}]) {
    for (const r of [await save(6, change('x'), p), await act('publish_site_page', {p_version: 6}, p), await act('restore_site_page', {p_version: 6, p_to: 1}, p)]) assert.ok(denied.includes(r.status), String(r.status));
    for (const t of ['site_pages', 'site_page_versions']) { const r = await rest(p.token, t); assert.ok(denied.includes(r.status) || r.body.length === 0, t); }
  }
  for (const method of ['PATCH', 'DELETE']) assert.ok(denied.includes((await rest(eve.token, `site_pages?id=eq.${id}`, {method, body: {published: 9}})).status), method);
});
test('two windows cannot overwrite each other, and unreadable changes are refused', async () => {
  assert.equal((await save(0, change('x'))).status, 409); assert.equal((await save(1, change('x'))).status, 409); assert.equal((await act('publish_site_page', {p_version: 1})).status, 409);
  for (const d of [change(' '), change('<b>x'), change('x'.repeat(161)), {[H]: {was: 'Old', text: 'x', href: 'y'}}, {'a-0123456789-0': {was: 'Old', text: 'x'}}, {[H]: 'x'}, [], null, {'img-0123456789-0': {was: 'a.webp', img, w: 10, h: 10, alt: 'Not uploaded'}}, {'img-0123456789-0': {was: 'a.webp', img: photo, w: 10, h: 10, alt: ''}}]) assert.equal((await save(6, d)).status, 422, JSON.stringify(d));
});
test('a new photo opens to visitors only once it is published', async () => {
  const name = photo.slice(12); assert.equal(await must(save(6, {'img-0123456789-0': {was: 'a.webp', img: photo, w: 10, h: 10, alt: 'A made-up photo'}})), 7); assert.equal(await must(rpc(null, 'site_photo', {p_id: name})), null);
  await must(act('publish_site_page', {p_version: 7})); assert.ok(await must(rpc(null, 'site_photo', {p_id: name}))); await must(act('restore_site_page', {p_version: 8, p_to: 0})); assert.equal(await must(rpc(null, 'site_photo', {p_id: name})), null);
});
