// A saved change to a project reaches its open request, and never touches what was proposed, approved or ordered.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@changes.test`, password: randomBytes(12).toString('hex'), name: who});
let ana, kai, eve, rae, rio, company;
const day = new Date(Date.now() + 10 * 864e5).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
const chairs = (qty, more = {}) => ({id: 'truly', qty, space: 'corporate', ...more}), desk = {id: 'werksy', qty: 1};
const save = (project, version, items, p = ana) => rpc(p.token, 'save_board', {p_company: company, p_project: project, p_name: 'Office', p_items: items, p_expected_version: version, p_save_key: project ? null : randomUUID()});
const get = async (id, p = rae) => (await must(rest(p.token, `quote_requests?id=eq.${id}&select=*,request_items(*),request_changes(author_name,lines,revision),proposals(id,revision,status,version,proposal_items(request_item_id,unit_net,note))&request_items.order=line_no&request_changes.order=revision&proposals.order=revision`)))[0];
const now = r => r.request_items.filter(l => l.revision === r.items_revision), short = r => now(r).map(l => [l.product_id, l.qty]);
async function requested(items = [chairs(12), desk]) {
  const {project_id: project} = await must(save(null, null, items)), {request_id: id} = await must(rpc(ana.token, 'submit_quote_request', {p_project: project, p_expected_version: 1, p_message: '', p_key: randomUUID()}));
  await must(rpc(rae.token, 'claim_request', {p_request: id})); return {project, id};
}
const draft = async (id, nets, version = null, lines) => rpc(rae.token, 'save_proposal', {p_request: id, p_intro: '', p_valid_until: day, p_expected_version: version, p_lines: (lines || now(await get(id))).map((l, i) => ({item: l.id, unit_net: nets[i], note: ''}))});
const send = async id => { const p = (await get(id)).proposals.find(p => p.status === 'draft'); await must(rpc(rae.token, 'send_proposal', {p_proposal: p.id, p_expected_version: p.version})); return p.id; };
const answer = (id, decision, note = '') => rpc(ana.token, 'decide_proposal', {p_proposal: id, p_decision: decision, p_po: '', p_note: note});
const priced = (r, pid) => { const p = r.proposals.find(p => p.id === pid); return p.proposal_items.map(x => { const l = r.request_items.find(l => l.id === x.request_item_id); return [l.product_id, l.qty, Number(x.unit_net)]; }).sort(); };

before(async () => {
  [ana, kai, eve, rae, rio] = await Promise.all(['ana', 'kai', 'eve', 'rae', 'rio'].map(person)); [rae, rio] = await Promise.all([rae, rio].map(enrolMfa));
  company = await must(rpc(ana.token, 'create_company', {p_name: 'Client'})); await must(rpc(eve.token, 'create_company', {p_name: 'Other'}));
  sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'); insert into portal.memberships values ('${company}', '${kai.id}', 'member')`);
});

test('a higher quantity reaches the rep with who changed what, and an unchanged save adds nothing', async () => {
  const {project, id} = await requested(); await must(save(project, 1, [chairs(18), desk], kai)); await must(save(project, 2, [chairs(18), desk], kai));
  const r = await get(id); assert.deepEqual(short(r), [['truly', 18], ['werksy', 1]]); assert.equal(r.project_version, 2); assert.equal(r.proposal_outdated, false);
  assert.deepEqual(r.request_changes.map(c => [c.author_name, c.lines.map(l => [l.product, l.was, l.now])]), [['kai', [['truly', 12, 18]]]]);
  await must(save(project, 2, [chairs(18), {id: 'glass-boards', qty: 2}]));
  assert.deepEqual((await get(id)).request_changes.at(-1).lines.map(l => [l.product, l.was, l.now]).sort(), [['glass-boards', null, 2], ['werksy', 1, null]]);
  await must(save(project, 3, [chairs(18, {note: 'By the window'}), {id: 'glass-boards', qty: 2}])); assert.deepEqual((await get(id)).request_changes.at(-1).lines, []);
});
test('only the company and the rep on the request can read the changes, and nobody can write them', async () => {
  const {project, id} = await requested(); await must(save(project, 1, [chairs(3), desk])); const path = `request_changes?request_id=eq.${id}&select=lines`;
  assert.equal((await must(rest(ana.token, path))).length, 1); for (const p of [eve, rio]) assert.deepEqual(await must(rest(p.token, path)), [], p.name);
  assert.notEqual((await rpc(ana.token, 'sync_request', {p_project: project, p_actor: ana.id})).status, 200);
  assert.equal((await save(project, 2, [chairs(9)], eve)).status, 404); assert.deepEqual(short(await get(id)), [['truly', 3], ['werksy', 1]]);
});
test('a draft follows the change, keeps matching prices, and an old screen cannot save or send it', async () => {
  const {project, id} = await requested(), before = now(await get(id)); await must(draft(id, [100, 50])); const old = (await get(id)).proposals[0];
  await must(save(project, 1, [{id: 'glass-boards', qty: 2}, chairs(20), desk]));
  const r = await get(id); assert.deepEqual(priced(r, old.id), [['glass-boards', 2, 0], ['truly', 20, 100], ['werksy', 1, 50]]); assert.equal(r.proposals[0].proposal_items.filter(x => x.unit_net === null).length, 1);
  assert.equal((await rpc(rae.token, 'send_proposal', {p_proposal: old.id, p_expected_version: old.version})).status, 409);
  const late = await draft(id, [1, 1], r.proposals[0].version, before); assert.equal(late.status, 409); assert.match(JSON.stringify(late), /changed this request while you were pricing/);
  await must(draft(id, [300, 100, 50], r.proposals[0].version)); await send(id);
});
test('a sent proposal keeps its lines and price but cannot be approved until it matches again', async () => {
  const {project, id} = await requested(); await must(draft(id, [100, 50])); const first = await send(id), was = priced(await get(id), first);
  await must(save(project, 1, [chairs(12, {note: 'Near the door'}), desk])); assert.equal((await get(id)).proposal_outdated, false, 'a note does not change the price');
  await must(save(project, 2, [chairs(30), desk])); let r = await get(id); assert.equal(r.proposal_outdated, true); assert.deepEqual(priced(r, first), was); assert.deepEqual(short(r)[0], ['truly', 30]);
  const no = await answer(first, 'approved'); assert.equal(no.status, 409); assert.match(JSON.stringify(no), /changed after the proposal/);
  await must(save(project, 3, [chairs(12), desk])); assert.equal((await get(id)).proposal_outdated, false, 'changing it back makes the proposal valid again');
  await must(save(project, 4, [chairs(30), desk])); await must(draft(id, [95, 50])); const second = await send(id); r = await get(id);
  assert.equal(r.proposal_outdated, false); assert.deepEqual(priced(r, first), was); await must(answer(second, 'approved'));
});
test('an approved proposal and its order never change', async () => {
  const {project, id} = await requested(); await must(draft(id, [100, 50])); const p = await send(id); await must(answer(p, 'approved')); const was = priced(await get(id), p);
  await must(rpc(rae.token, 'record_order', {p_request: id, p_reference: 'SO-1', p_placed_on: new Date().toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'}), p_expected_on: null, p_delivered_on: null, p_note: '', p_expected_version: null}));
  for (const [v, q] of [[1, 40], [2, 41], [3, 42]]) await must(save(project, v, [chairs(q), desk]));
  const r = await get(id); assert.deepEqual(priced(r, p), was); assert.equal(r.proposal_outdated, true); assert.equal(r.request_changes.length, 3); assert.equal((await must(rest(rae.token, `orders?request_id=eq.${id}&select=reference`)))[0].reference, 'SO-1');
  assert.deepEqual([...new Set(r.request_items.map(l => l.revision))].sort(), [1, 3, 4], 'sets nobody priced are cleared');
});
test('a closed request no longer follows its project', async () => {
  const {project, id} = await requested(); await must(rpc(rae.token, 'close_opportunity', {p_request: id, p_won: false, p_note: ''}));
  await must(save(project, 1, [chairs(99), desk])); assert.deepEqual(short(await get(id)), [['truly', 12], ['werksy', 1]]);
});
test('saves and sending at the same moment never deadlock or send a price for the wrong quantity', async () => {
  for (let i = 0; i < 6; i++) {
    const {project, id} = await requested(); await must(draft(id, [100, 50])); const d = (await get(id)).proposals[0];
    const [saved, sent] = await Promise.all([save(project, 1, [chairs(50 + i), desk]), rpc(rae.token, 'send_proposal', {p_proposal: d.id, p_expected_version: d.version})]);
    assert.equal(saved.status, 200); assert.ok([200, 204, 409].includes(sent.status), String(sent.status)); const r = await get(id);
    if (sent.status === 409) assert.equal(r.proposals[0].status, 'draft'); else { assert.equal(r.proposal_outdated, true); assert.equal(priced(r, d.id)[0][1], 12); }
  }
});
