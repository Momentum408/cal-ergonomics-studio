// Loans, claims, orders and manufacturer codes, attacked directly with real tokens.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@service.test`, password: randomBytes(12).toString('hex'), name: who});
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
let ana, eve, dan, rae, rio, exec, company, dealer;
const ask = (p, over = {}) => rpc(p.token, 'ask_service', {p_company: company, p_kind: 'loan', p_product: 'truly', p_label: '', p_spec: null, p_qty: 2, p_details: 'Try it', p_location: 'Level 2', p_needed_by: null, p_order_ref: '', p_unsafe: false, p_key: randomUUID(), ...over});
const get = async (p, id) => (await must(rest(p.token, `service_requests?id=eq.${id}&select=*,service_events(*)&service_events.order=created_at`)))[0];
const answer = async (p, id, over = {}) => rpc(p.token, 'answer_service', {p_request: id, p_status: null, p_due_on: null, p_body: '', p_expected_version: Number(sql(`select version from portal.service_requests where id = '${id}'`, {tuples: true})), ...over});
before(async () => {
  [ana, eve, dan, rae, rio, exec] = await Promise.all(['ana', 'eve', 'dan', 'rae', 'rio', 'exec'].map(person)); [rae, rio, exec] = await Promise.all([rae, rio, exec].map(enrolMfa));
  [company, , dealer] = await Promise.all([[ana, 'Client'], [eve, 'Other'], [dan, 'Dealer']].map(([p, n]) => must(rpc(p.token, 'create_company', {p_name: n}))));
  sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'), ('${exec.id}', 'executive'); update portal.companies set kind = 'dealer' where id = '${dealer}'`);
});

test('only members ask, incomplete asks are refused, and a repeated press makes one request', async () => {
  assert.equal((await ask(eve)).status, 404); for (const over of [{p_details: ' '}, {p_location: ''}, {p_qty: 0}, {p_needed_by: day(-1)}, {p_kind: 'gift'}, {p_kind: 'claim'}]) assert.equal((await ask(ana, over)).status, 422, JSON.stringify(over));
  const key = randomUUID(), ids = await Promise.all([1, 2, 3].map(() => must(ask(ana, {p_key: key})))); assert.equal(new Set(ids).size, 1);
});
test('a loan needs a return date to go out, and only a loan that is out can come back', async () => {
  const id = await must(ask(ana)); assert.equal((await answer(rae, id, {p_status: 'done', p_body: 'x'})).status, 409); assert.equal((await answer(rae, id, {p_status: 'out'})).status, 422); assert.equal((await answer(rae, id, {p_status: 'out', p_due_on: day(-1)})).status, 422);
  await must(answer(rae, id, {p_status: 'out', p_due_on: day(14)})); assert.equal((await answer(ana, id, {p_status: 'cancelled'})).status, 409, 'too late to cancel'); await must(answer(ana, id, {p_due_on: day(90), p_body: 'Can we keep it longer?'})); assert.equal((await get(ana, id)).due_on, day(14), 'a client cannot move the date');
  await must(answer(rae, id, {p_due_on: day(21), p_body: 'One more week'})); await must(answer(rae, id, {p_status: 'done'})); const s = await get(ana, id); assert.deepEqual([s.status, s.due_on], ['done', day(21)]); assert.equal((await answer(ana, id, {p_body: 'x'})).status, 409);
});
test('a request belongs to the first rep who answers; others, other companies and executives find nothing', async () => {
  const id = await must(ask(ana, {p_kind: 'claim', p_order_ref: 'PO-1', p_unsafe: true})); assert.ok(await get(rio, id)); await must(answer(rae, id, {p_body: 'Looking'})); assert.equal((await get(ana, id)).status, 'in_progress');
  for (const p of [rio, eve, exec]) { assert.equal(await get(p, id), undefined, p.name); assert.equal((await answer(p, id, {p_body: 'x'})).status, 404); assert.deepEqual(await must(rest(p.token, `service_events?request_id=eq.${id}`)), []); }
  assert.deepEqual(await must(rest(ana.token, `service_work?request_id=eq.${id}`)), [], 'the client is not told how Cal divides work'); assert.equal((await answer(rae, id, {p_status: 'declined'})).status, 422, 'a refusal needs a reason'); assert.equal((await answer(rae, id, {p_status: 'done', p_body: 'x', p_expected_version: 1})).status, 409);
  sql(`delete from portal.staff_roles where user_id = '${rae.id}'`); assert.equal(await get(rae, id), undefined); assert.ok(await get(rio, id), 'back in the queue'); sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep')`);
});
test('an order is recorded only after approval, only by its rep, and the client reads it', async () => {
  const {project_id} = await must(rpc(ana.token, 'save_board', {p_company: company, p_project: null, p_name: 'Office', p_items: [{id: 'truly', qty: 2}], p_expected_version: null, p_save_key: randomUUID()}));
  const {request_id: id} = await must(rpc(ana.token, 'submit_quote_request', {p_project: project_id, p_expected_version: 1, p_message: '', p_key: randomUUID()})), order = (p, over = {}) => rpc(p.token, 'record_order', {p_request: id, p_reference: 'OM-1', p_placed_on: day(0), p_expected_on: day(30), p_delivered_on: null, p_note: '', p_expected_version: null, ...over});
  await must(rpc(rae.token, 'claim_request', {p_request: id})); assert.equal((await order(rae)).status, 409, 'not approved');
  const [l] = await must(rest(rae.token, `request_items?request_id=eq.${id}`)); await must(rpc(rae.token, 'save_proposal', {p_request: id, p_intro: '', p_valid_until: null, p_expected_version: null, p_lines: [{item: l.id, unit_net: 10, note: ''}]})); const [p] = await must(rest(rae.token, `proposals?request_id=eq.${id}&select=id,version`)); await must(rpc(rae.token, 'send_proposal', {p_proposal: p.id, p_expected_version: p.version})); await must(rpc(ana.token, 'decide_proposal', {p_proposal: p.id, p_decision: 'approved', p_po: '', p_note: ''}));
  for (const who of [ana, eve, rio, exec]) assert.equal((await order(who)).status, 404, who.name); for (const over of [{p_reference: ' '}, {p_placed_on: day(2)}, {p_expected_on: day(-3)}, {p_delivered_on: day(5)}]) assert.equal((await order(rae, over)).status, 422, JSON.stringify(over));
  await must(order(rae)); assert.equal((await order(rae)).status, 409, 'a stale page'); await must(rpc(rae.token, 'close_opportunity', {p_request: id, p_won: true, p_note: ''})); await must(order(rae, {p_expected_version: 1, p_delivered_on: day(0)}));
  assert.deepEqual((await must(rest(ana.token, `orders?request_id=eq.${id}`))).map(o => [o.reference, o.delivered_on]), [['OM-1', day(0)]]); for (const who of [eve, rio]) assert.deepEqual(await must(rest(who.token, `orders?request_id=eq.${id}`)), []);
});
test('manufacturer codes are the dealer’s own', async () => {
  const save = (p, codes) => rpc(p.token, 'save_maker_codes', {p_company: dealer, p_codes: codes}); for (const p of [ana, rae]) assert.equal((await save(p, {A: 'X'})).status, 404); assert.equal((await save(dan, {A: 'toolong'})).status, 422);
  await must(save(dan, {'OM Seating': 'OMS'})); await must(save(dan, {MergeWorks: 'MRG'})); assert.deepEqual((await must(rest(dan.token, 'dealer_settings')))[0].maker_codes, {'OM Seating': 'OMS', MergeWorks: 'MRG'}); assert.deepEqual(await must(rest(ana.token, 'dealer_settings')), []);
});
