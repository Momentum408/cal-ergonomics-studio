// Interactive room photos: how they are drawn, where they show, and who may do what. Titles and people are made up.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {siteData} from '../server/catalogue.mjs';
import {middle, roomPhoto} from '../server/room-photo.mjs';
import {siteOverlay} from '../server/site-overlay.mjs';
import {siteRecord} from '../server/site-record.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), base = siteData(root), sunline = base.calCatalog.families.filter(f => f.makerSlug === 'sunline'), [one, two] = sunline, om = base.calCatalog.families.find(f => f.makerSlug !== 'sunline');
const html = p => readFileSync(root + p.replace(/^\//, '') + 'index.html', 'utf8'), run = randomBytes(3).toString('hex'), img = `site-photos/${'a'.repeat(64)}.webp`;
const room = more => ({title: 'Test room', room: 'corporate', alt: 'Desks by a window.', img, w: 1600, h: 900, people: '', spots: [{label: 'Desks', products: [one.id], poly: [100, 100, 500, 100, 500, 400, 100, 400]}, {label: 'Seats', products: [two.id, om.id], poly: [900, 100, 1200, 100, 1200, 400]}], ...more});
const over = data => siteOverlay(base, base, [], [{slug: 'test-room', data}]);

test('a number sits inside its outline, also when the outline is bent', () => {
  assert.deepEqual(middle([0, 0, 100, 0, 100, 50, 0, 50]), [50, 25]);
  const [x, y] = middle([0, 0, 20, 0, 20, 80, 100, 80, 100, 100, 0, 100]); assert.ok(x > 0 && x < 20 && y === 50, `${x} ${y}`);
});
test('a photo shows on its own page, under Spaces, and with every maker and product in it, and nowhere else', () => {
  const o = over(room()), own = o.page('/rooms/test-room/', html('/manufacturers/sunline/')); assert.equal(o.on, true); assert.ok(o.borrows('/rooms/test-room/')); assert.equal(o.borrows('/rooms/other/'), null);
  assert.match(own, /<title>Test room · Cal/); assert.match(own, /<h1 id="room-title">Test room/); assert.doesNotMatch(own, /data-mk-cat|manufacturers\/sunline\/"/); assert.match(own, new RegExp(`href="../../products/${one.id}/index.html"`));
  assert.match(o.page('/spaces/', html('/spaces/')), /href="\.\.\/rooms\/test-room\/index\.html"/);
  for (const p of ['/manufacturers/sunline/', `/manufacturers/${om.makerSlug}/`, `/products/${one.id}/`, `/products/${om.id}/`]) { const page = o.page(p, html(p)); assert.equal((page.match(/data-room-photo/g) || []).length, 1, p); assert.equal((page.match(/room-photo\.js/g) || []).length, 1, p); }
  const other = base.calCatalog.families.find(f => ![one.id, two.id, om.id].includes(f.id) && f.makerSlug === 'sunline'); for (const p of ['/products/', '/manufacturers/', `/products/${other.id}/`]) assert.equal(o.page(p, html(p)), html(p), p);
});
test('words are escaped, no style attribute is used, and a product that left the website leaves the photo', () => {
  const draw = (d, gone) => roomPhoto(d, {key: 'k', find: id => id === gone ? null : base.calCatalog.families.find(f => f.id === id), photo: i => i, image: i => i, link: f => '/p/' + f.id});
  const page = draw(room({alt: '"><script>', spots: [{label: '<b>x', products: [one.id], poly: [0, 0, 9, 0, 9, 9]}]})); assert.doesNotMatch(page, /<script|<b>x| style=/);
  assert.equal((draw(room(), one.id).match(/class="rp-pin"/g) || []).length, 1); assert.equal(draw(room({spots: [room().spots[0]]}), one.id), ''); assert.equal(over(room({spots: [{label: 'x', products: ['not-there'], poly: [0, 0, 9, 0, 9, 9]}]})).on, false);
});
test('a database without this part yet still shows the website', async () => {
  const r = siteRecord({api: {rpc: async (_, fn) => { if (fn === 'site_sliders') throw Object.assign(new Error('no'), {status: 404}); return []; }}, siteRoot: root}); await r.refresh(); assert.equal(r.current().on, false);
});

// ---------- the real database ----------
let eve, rae, ada, photo; const ids = [];
before(async () => {
  const make = w => createPerson({email: `${w}.${run}@slider.test`, password: randomBytes(12).toString('hex'), name: w}); [eve, rae, ada] = await Promise.all(['eve', 'rae', 'ada'].map(async w => enrolMfa(await make(w))));
  sql(`insert into portal.staff_roles (user_id, role) values ('${eve.id}', 'rep'), ('${rae.id}', 'rep'), ('${ada.id}', 'admin')`); await must(rpc(ada.token, 'set_site_editor', {p_user: eve.id, p_on: true}));
  photo = 'site-photos/' + await must(rpc(eve.token, 'add_site_photo', {p_data: Buffer.concat([Buffer.from('RIFF0000WEBP'), randomBytes(120)]).toString('base64'), p_ext: 'webp'}));
});
after(() => { if (ids.length) sql(`delete from portal.slider_versions where slider_id in (${ids.map(i => `'${i}'`).join(',')}); delete from portal.sliders where id in (${ids.map(i => `'${i}'`).join(',')})`); });
const save = (d, o = {}, who = eve) => rpc(who.token, 'save_slider', {p_id: null, p_key: randomUUID(), p_version: null, p_slug: `test-${run}`, p_data: d, ...o}), shown = async slug => (await must(rpc(null, 'site_sliders'))).find(s => s.slug === slug);
const row = async id => (await must(rest(eve.token, `sliders?id=eq.${id}`)))[0], add = async (d, o) => { const id = await must(save(d, o)); if (!ids.includes(id)) ids.push(id); return row(id); };

test('only website editors make, see or change one', async () => {
  const s = await add(room({img: photo})), denied = [401, 403, 404];
  for (const p of [rae, ada, {token: null}]) {
    for (const [fn, args] of [['publish_slider', {p_id: s.id, p_version: 1}], ['hide_slider', {p_id: s.id, p_version: 1}], ['restore_slider', {p_id: s.id, p_version: 1, p_to: 1}]]) assert.ok(denied.includes((await rpc(p.token, fn, args)).status), fn); assert.ok(denied.includes((await save(room({img: photo}), {}, p)).status));
    for (const t of ['sliders', 'slider_versions']) { const r = await rest(p.token, t); assert.ok(denied.includes(r.status) || r.body.length === 0, t); }
  }
  for (const method of ['PATCH', 'DELETE']) assert.ok(denied.includes((await rest(eve.token, `sliders?id=eq.${s.id}`, {method, body: {slug: 'x'}})).status), method); assert.equal(await shown(s.slug), undefined);
});
test('a draft is private until it is published, and can be taken off and put back', async () => {
  const key = randomUUID(), s = await add(room({img: photo}), {p_key: key}), id = photo.slice(12); assert.equal(await must(save(room({img: photo}), {p_key: key})), s.id); assert.equal(await must(rpc(null, 'site_photo', {p_id: id})), null);
  await must(rpc(eve.token, 'publish_slider', {p_id: s.id, p_version: 1})); assert.equal((await shown(s.slug)).data.title, 'Test room'); assert.ok(await must(rpc(null, 'site_photo', {p_id: id})));
  assert.equal((await rpc(eve.token, 'publish_slider', {p_id: s.id, p_version: 1})).status, 409); await must(save(room({img: photo, title: 'Second words'}), {p_id: s.id, p_key: null, p_version: 2})); assert.equal((await shown(s.slug)).data.title, 'Test room');
  await must(rpc(eve.token, 'publish_slider', {p_id: s.id, p_version: 3})); assert.equal((await shown(s.slug)).data.title, 'Second words'); await must(rpc(eve.token, 'restore_slider', {p_id: s.id, p_version: 4, p_to: 1})); assert.equal((await shown(s.slug)).data.title, 'Test room'); assert.equal((await row(s.id)).published, 3);
  await must(rpc(eve.token, 'hide_slider', {p_id: s.id, p_version: 5})); assert.equal(await shown(s.slug), undefined); assert.equal(await must(rpc(null, 'site_photo', {p_id: id})), null);
});
test('the database refuses what a page could not show', async () => {
  const spot = more => ({spots: [{label: 'Desks', products: [one.id], poly: [0, 0, 9, 0, 9, 9], ...more}]}), bad = {title: {title: ' '}, tags: {alt: '<img>'}, photo: {img: `site-photos/${'b'.repeat(64)}.webp`}, elsewhere: {img: 'https://example.com/x.jpg'}, size: {w: 0}, extra: {price: 9}, off: spot({poly: [0, 0, 1601, 0, 9, 9]}), odd: spot({poly: [0, 0, 9, 0, 9, 9, 9]}), two: spot({poly: [0, 0, 9, 9]}), words: spot({poly: ['a', 0, 9, 0, 9, 9]}), product: spot({products: ['not-there']}), room: {room: '"x'}, spots: {spots: 'x'}, none: {spots: null}, note: spot({note: 'x'})};
  for (const [k, more] of Object.entries(bad)) assert.equal((await save(room({img: photo, ...more}))).status, 422, k);
  for (const [k, more] of Object.entries({alt: {alt: ''}, spots: {spots: []}, label: spot({label: ''}), products: spot({products: []})})) { const s = await add(room({img: photo, ...more})); assert.equal((await rpc(eve.token, 'publish_slider', {p_id: s.id, p_version: 1})).status, 422, k); }
});
