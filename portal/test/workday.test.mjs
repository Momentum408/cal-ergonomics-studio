// Answers to proposals, hand-overs, follow-ups and "already seen", attacked directly with real tokens.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@workday.test`, password: randomBytes(12).toString('hex'), name: who});
let ana, kai, eve, rae, rio, both, company, project;
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
const submit = (over = {}) => rpc(ana.token, 'submit_quote_request', {p_project: project, p_expected_version: 1, p_message: '', p_key: randomUUID(), ...over});
const newProject = async () => (await must(rpc(ana.token, 'save_board', {p_company: company, p_project: null, p_name: 'Office', p_items: [{id: 'truly', qty: 2}, {id: 'werksy', qty: 1}], p_expected_version: null, p_save_key: randomUUID()}))).project_id;
const answer = (p, id, decision, more = {}) => rpc(p.token, 'decide_proposal', {p_proposal: id, p_decision: decision, p_po: '', p_note: '', ...more});
// a fresh request, taken by Rae, with one sent proposal
async function quoted({nets = [100, 50], until = day(10)} = {}) {
  project = await newProject(); const {request_id: id} = await must(submit()); await must(rpc(rae.token, 'claim_request', {p_request: id})); return {id, ...await send(id, nets, until)};
}
async function send(id, nets, until) {
  const items = await must(rest(rae.token, `request_items?request_id=eq.${id}&order=line_no`));
  await must(rpc(rae.token, 'save_proposal', {p_request: id, p_intro: '', p_valid_until: until, p_expected_version: null, p_lines: items.map((l, i) => ({item: l.id, unit_net: nets[i], note: ''}))}));
  const [p] = await must(rest(rae.token, `proposals?request_id=eq.${id}&status=eq.draft&select=id,version`)); await must(rpc(rae.token, 'send_proposal', {p_proposal: p.id, p_expected_version: p.version})); return {proposal: p.id};
}
before(async () => {
  [ana, kai, eve, rae, rio, both] = await Promise.all(['ana', 'kai', 'eve', 'rae', 'rio', 'both'].map(person)); [rae, rio, both] = await Promise.all([rae, rio, both].map(enrolMfa));
  company = await must(rpc(ana.token, 'create_company', {p_name: 'Client'})); await must(rpc(eve.token, 'create_company', {p_name: 'Other'}));
  sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'), ('${both.id}', 'rep'); insert into portal.memberships values ('${company}', '${kai.id}', 'member'), ('${company}', '${both.id}', 'member')`);
});

test('when and where a project is needed reaches the rep, and a past date is refused', async () => {
  project = await newProject(); assert.equal((await submit({p_needed_by: day(-1)})).status, 422); assert.notEqual((await submit({p_delivery: 'drone'})).status, 200);
  const {request_id: id} = await must(submit({p_needed_by: day(30), p_deliver_to: ' Dock B ', p_delivery: 'installed'})), [r] = await must(rest(rae.token, `quote_requests?id=eq.${id}`));
  assert.deepEqual([r.needed_by, r.deliver_to, r.delivery], [day(30), 'Dock B', 'installed']);
});
test('only the client’s own people answer, and an approval is final for that revision', async () => {
  const {id, proposal} = await quoted();
  for (const p of [eve, rae, rio, both]) assert.ok([403, 404].includes((await answer(p, proposal, 'approved')).status), p.name);
  assert.equal((await answer(ana, proposal, 'changes')).status, 422, 'changes need a reason'); assert.equal((await answer(ana, proposal, 'maybe')).status, 422);
  await must(answer(kai, proposal, 'changes', {p_note: 'Fewer'})); await must(answer(ana, proposal, 'approved', {p_po: ' PO-1 '})); await must(answer(kai, proposal, 'approved', {p_po: 'PO-2'}));
  assert.equal((await answer(kai, proposal, 'declined', {p_note: 'no'})).status, 409);
  const seen = await must(rest(rae.token, `proposal_decisions?request_id=eq.${id}&order=decided_at`)); assert.deepEqual(seen.map(d => [d.decision, d.po_number, d.decided_name]), [['changes', '', 'kai'], ['approved', 'PO-1', 'ana']]);
  for (const p of [eve, rio]) assert.deepEqual(await must(rest(p.token, `proposal_decisions?request_id=eq.${id}`)), [], p.name);
  assert.ok((await rest(ana.token, 'proposal_decisions', {method: 'POST', body: {proposal_id: proposal, request_id: id, decision: 'approved', decided_by: ana.id, decided_name: 'x'}})).status >= 400, 'no direct writes');
});
test('two people approving at once leave one approval', async () => {
  const {id, proposal} = await quoted(); const r = await Promise.all([ana, kai, ana, kai].map(p => answer(p, proposal, 'approved'))); assert.ok(r.some(x => x.status < 300));
  assert.equal((await must(rest(ana.token, `proposal_decisions?request_id=eq.${id}`))).length, 1);
});
test('an unpriced, expired or replaced proposal cannot be approved', async () => {
  const open = await quoted({nets: [100, null]}); assert.equal((await answer(ana, open.proposal, 'approved')).status, 409);
  const second = await send(open.id, [100, 50], day(5)); assert.match((await answer(ana, open.proposal, 'approved')).body.message, /newer proposal/);
  sql(`update portal.proposals set valid_until = current_date - 2 where id = '${second.proposal}'`); assert.match((await answer(ana, second.proposal, 'approved')).body.message, /expired/);
});
test('handing over moves access at once, with the note, and the client sees only the new name', async () => {
  const {id} = await quoted(), hand = (p, to, note = 'Client wants grey') => rpc(p.token, 'hand_over_request', {p_request: id, p_to: to, p_note: note}), name = async () => (await must(rpc(ana.token, 'my_reps'))).find(r => r.request_id === id)?.rep_name;
  assert.equal(await name(), 'rae'); assert.equal((await hand(rio, rio.id)).status, 404); assert.equal((await hand(rae, eve.id)).status, 422); assert.equal((await hand(rae, both.id)).status, 403); assert.equal((await hand(rae, rio.id, ' ')).status, 422);
  await must(rpc(rae.token, 'set_follow_up', {p_request: id, p_on: day(1), p_note: 'Call'})); assert.equal((await rpc(rio.token, 'set_follow_up', {p_request: id, p_on: day(1), p_note: ''})).status, 404); assert.equal((await rpc(rae.token, 'set_follow_up', {p_request: id, p_on: day(-1), p_note: ''})).status, 422);
  await must(hand(rae, rio.id)); assert.equal(await name(), 'rio'); assert.deepEqual(await must(rest(rae.token, `quote_requests?id=eq.${id}`)), [], 'the first rep is out');
  assert.match((await must(rest(rio.token, `internal_notes?request_id=eq.${id}`))).map(n => n.body).join(), /Client wants grey/); assert.deepEqual(await must(rest(ana.token, `internal_notes?request_id=eq.${id}`)), []);
  await must(hand(rio, null, 'On leave')); assert.equal(await name(), undefined); await must(rpc(rae.token, 'claim_request', {p_request: id})); assert.equal(await name(), 'rae');
});
test('colleague names and client reps are only for those who need them', async () => {
  assert.deepEqual(await must(rpc(ana.token, 'rep_colleagues')), []); const mine = (await must(rpc(rae.token, 'rep_colleagues'))).map(r => r.user_id); assert.ok(mine.includes(rio.id) && !mine.includes(rae.id)); assert.deepEqual(await must(rpc(eve.token, 'my_reps')), []);
});
test('“seen” is private and only for records you can read', async () => {
  const {id} = await quoted(); await must(rpc(ana.token, 'mark_seen', {p_record: id})); assert.equal((await rpc(eve.token, 'mark_seen', {p_record: id})).status, 404); assert.equal((await rpc(ana.token, 'mark_seen', {p_record: randomUUID()})).status, 404);
  assert.equal((await must(rest(ana.token, `record_seen?record_id=eq.${id}`))).length, 1); assert.deepEqual(await must(rest(kai.token, `record_seen?record_id=eq.${id}`)), []);
});
