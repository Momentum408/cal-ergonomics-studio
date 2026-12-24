// The way back between the website and sales: which changes reach a rep, what the counts say, and who may read them.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {catalogue, siteData} from '../server/catalogue.mjs';
import {affected, goneNext, ideas, ideasPage, newsPage, olderIds, shown} from '../server/loop.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), site = siteData(root), run = randomBytes(3).toString('hex'), fam = id => site.calCatalog.families.find(f => f.id === id);
const retired = catalogue(root, [{id: 'truly', status: 'retired', edited: true, data: fam('truly'), was: []}]);
const request = (o = {}) => ({id: 'r1', number: 1001, company_name: 'Client', submitted_at: '2026-01-01', opportunities: {assigned_to: 'me', stage: 'assigned'}, proposals: [], orders: null, request_items: [{product_id: 'truly'}, {product_id: 'truly'}, {product_id: 'ginny'}], ...o});

test('a product that left the website asks the rep for a replacement, only in their own open requests', () => {
  const [one, ...more] = goneNext({rows: [request(), request({id: 'r2', opportunities: {assigned_to: 'other', stage: 'assigned'}}), request({id: 'r3', opportunities: {assigned_to: 'me', stage: 'lost'}}), request({id: 'r4', proposals: [{status: 'sent', proposal_decisions: [{decision: 'approved'}]}]}), request({id: 'r5', request_items: [{product_id: 'ginny'}]})], me: 'me', cat: retired});
  assert.equal(more.length, 0); assert.equal(one.title, 'Offer a replacement in request 1001'); assert.ok(one.why.startsWith(retired.product('truly').name)); assert.equal(one.why.split(retired.product('truly').name).length, 2);
});
test('a change is matched to open requests and to the leads it is pitched to, and what is gone comes first', () => {
  const cat = catalogue(root), news = [{id: 'ginny', status: 'live', was_status: 'live', fields: ['summary'], name: 'Ginny', at: '2026-01-01'}, {id: 'truly', status: 'retired', was_status: 'live', fields: [], name: '<Truly>', at: '2026-01-01'}, {id: 'x-new', status: 'live', was_status: null, fields: [], name: 'X', at: '2026-01-01'}];
  const list = affected({news, rows: [request()], leads: [{id: 'l1', kind: 'project', sector: 'healthcare', what: '', org: 'Clinic'}, {id: 'l2', kind: 'firm', sector: 'healthcare'}], me: 'me', cat});
  assert.deepEqual(list.map(n => [n.id, n.kind, n.requests.length, n.leads.length]), [['truly', 'gone', 1, 0], ['ginny', 'changed', 1, 1], ['x-new', 'new', 0, 0]]);
  const page = String(newsPage({list})); assert.match(page, /&lt;Truly&gt;/); assert.doesNotMatch(page, /<Truly>|products\/truly\/index/); assert.match(page, /description/);
});
test('suggestions name what is asked for but not shown, and the rooms leads need', () => {
  const inRoom = shown(site, []); assert.ok(inRoom.has('truly')); const unseen = site.calCatalog.families.find(f => !inRoom.has(f.id)).id; assert.ok(shown(site, [{data: {spots: [{products: [unseen]}]}}]).has(unseen));
  const row = (id, o) => ({id, status: 'live', data: fam(id), ...o}), d = (id, asked, won, open) => ({id, asked, won, lost: 0, open}), i = ideas({demand: {products: [d('truly', 5, 2, 1), d(unseen, 3, 0, 1), d('ginny', 2, 0, 1), d('no-longer-known', 9, 9, 0)], leads: {lab: 4, office: 9, other: 3}}, products: [row('truly'), row(unseen), row('ginny', {status: 'retired'})], sliders: [{data: {room: 'corporate', spots: []}}], inRoom, cat: retired});
  assert.deepEqual(i.top.map(x => x.id), ['truly', unseen]); assert.deepEqual(i.unseen.map(x => x.id), [unseen]); assert.deepEqual(i.gone.map(x => x.id), ['ginny']); assert.deepEqual(i.pitchedGone.map(x => x.id), ['ginny']); assert.deepEqual(i.rooms.map(x => x.room), ['labs', 'corporate']);
  assert.match(String(ideasPage({i})), /Asked for in 5 requests, 2 won, 1 open/); assert.match(String(ideasPage({i: ideas({demand: {products: [], leads: {}}, products: [], sliders: [], inRoom, cat: retired})})), /No request has come in yet/);
});

// ---------- the real database ----------
let ana, eve, rae, eli, ada; const id = `loop-${run}`, made = [], lead = randomUUID();
const news = async p => (await must(rpc(p.token, 'product_news'))).find(n => n.id === id), wants = async p => { const d = await must(rpc(p.token, 'product_demand', {p_same: olderIds(site)})); return d && (d.products.find(x => x.id === 'truly') || {asked: 0, won: 0, lost: 0, open: 0}); };
const version = (n, name, change, age, status = 'live') => sql(`insert into portal.products (id, data, status, edited, version) values ('${id}', '{"name": "${name}", "maker": "M"}', '${status}', true, ${n}) on conflict (id) do update set data = excluded.data, status = excluded.status, version = excluded.version; insert into portal.product_versions (product_id, version, data, status, edited, change, source, at) values ('${id}', ${n}, '{"name": "${name}", "maker": "M"}', '${status}', true, '${change}', 'Guide', now() - interval '${age}')`);
before(async () => {
  [ana, eve, rae, eli, ada] = await Promise.all(['ana', 'eve', 'rae', 'eli', 'ada'].map(w => createPerson({email: `${w}.${run}@loop.test`, password: randomBytes(12).toString('hex'), name: w}))); [eve, rae, eli, ada] = await Promise.all([eve, rae, eli, ada].map(enrolMfa));
  sql(`insert into portal.staff_roles (user_id, role) values ('${eve.id}', 'admin'), ('${rae.id}', 'rep'), ('${eli.id}', 'executive'), ('${ada.id}', 'admin'); insert into portal.site_editors (user_id) values ('${eve.id}')`);
});
after(() => sql(`delete from portal.product_versions where product_id = '${id}'; delete from portal.products where id = '${id}'; delete from portal.leads where id = '${lead}'`));

test('news compares a product with how it was 60 days ago, for reps only', async () => {
  version(1, 'Old', 'catalog', '90 days'); assert.equal(await news(rae), undefined); version(2, 'Mid', 'edit', '9 days'); version(3, 'Now', 'catalog', '1 day');
  const n = await news(rae); assert.deepEqual([n.was_name, n.name, n.status, n.was_status, n.source, n.fields], ['Old', 'Now', 'live', 'live', 'Guide', ['name']]);
  version(4, 'Old', 'undo', '1 hour'); assert.equal(await news(rae), undefined, 'a change taken back is no news'); version(5, 'Old', 'edit', '1 minute', 'retired'); assert.equal((await news(rae)).status, 'retired');
  for (const p of [ana, eli, ada, eve]) assert.deepEqual(await must(rpc(p.token, 'product_news')), []); assert.ok([401, 403, 404].includes((await rpc(null, 'product_news')).status));
});
test('a product a room shows under an older id counts as that product', () => {
  const same = olderIds(site), inRoom = shown(site, []); assert.equal(same['mw-desk'], 'enclave-desk-dividers'); assert.equal(same['erfi-lab'], undefined); assert.ok(inRoom.has('enclave-desk-dividers')); assert.equal(site.calCatalog.families.filter(f => !inRoom.has(f.id)).length, 35);
  const i = ideas({demand: {products: [{id: 'erfi-lab', asked: 1, won: 0, lost: 0, open: 1}], leads: {}}, products: [], sliders: [], inRoom, cat: catalogue(root)}); assert.equal(i.other.length, 1); assert.match(String(ideasPage({i})), /without a page of its own/);
  assert.equal(affected({news: [{id: 'enclave-desk-dividers', status: 'live', was_status: 'live', fields: []}], rows: [request({request_items: [{product_id: 'mw-desk'}]})], leads: [], me: 'me', cat: catalogue(root), same})[0].requests.length, 1);
});
test('demand counts sent requests, never a board, and has no names in it', async () => {
  const dividers = async () => (await must(rpc(eve.token, 'product_demand', {p_same: olderIds(site)}))).products.find(x => x.id === 'enclave-desk-dividers')?.asked || 0, divided = await dividers(), start = await wants(eve), company = await must(rpc(ana.token, 'create_company', {p_name: `Hidden client ${run}`})), {project_id: p} = await must(rpc(ana.token, 'save_board', {p_company: company, p_project: null, p_name: `Secret ${run}`, p_items: [{id: 'truly', qty: 10}, {id: 'truly', qty: 2, note: 'x'}, {id: 'mw-desk', qty: 1}, {id: 'enclave-desk-dividers', qty: 1}], p_expected_version: null, p_save_key: randomUUID()})); assert.deepEqual(await wants(eve), start);
  await must(rpc(ana.token, 'submit_quote_request', {p_project: p, p_expected_version: 1, p_message: '', p_key: randomUUID()})); const now = await wants(eve); assert.equal(now.asked, start.asked + 1); assert.equal(await dividers(), divided + 1, 'both ids in one request are one request'); assert.equal(now.open, start.open + 1); assert.deepEqual(await wants(eli), now);
  sql(`insert into portal.leads (id, lead, found_on) values ('${lead}', '{"kind": "project", "sector": "lab-${run}", "org": "Hidden lead ${run}"}', current_date)`); const all = await must(rpc(eve.token, 'product_demand', {p_same: olderIds(site)})); assert.equal(all.leads[`lab-${run}`], 1); assert.doesNotMatch(JSON.stringify(all), new RegExp(`(Hidden|Secret)[^"]*${run}`));
  for (const p of [ana, rae, ada]) assert.equal(await must(rpc(p.token, 'product_demand', {p_same: olderIds(site)})), null); assert.ok([401, 403, 404].includes((await rpc(null, 'product_demand', {p_same: olderIds(site)})).status));
});
