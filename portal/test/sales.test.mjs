// The sales tools: their arithmetic, and who may read or change what in the database.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {commission, forecast, inbox, pipeline, replyBy, salesNext, scoreboard, weekOf} from '../server/sales.mjs';

// ---------- arithmetic ----------
const NOW = Date.parse('2026-12-23T18:00:00Z'), rules = {reply_days: 1, checkin_days: 30, chance_new: 10, chance_talking: 25, chance_specified: 40, chance_quoted: 50, chance_approved: 90};
const opp = o => ({stage: 'assigned', assigned_to: 'r1', value_estimate: null, expected_close: null, chance: null, follow_up_on: null, follow_up_note: '', ...o});
const request = (o = {}) => ({id: 'q1', number: 1001, project_name: 'Office', company_name: 'Client', submitted_at: '2026-12-22T18:00:00Z', items_revision: 1, request_items: [], proposals: [], orders: null, request_updates: [], ...o, opportunities: opp(o.opportunities)});
const deal = (o = {}) => ({id: 'd1', number: 3001, name: 'Lobby', company_name: '', contact: '', source: 'phone', stage: 'talking', value: 1000, expected_close: '2027-01-10', chance: null, next_step: 'Call', next_on: '2026-12-24', owner_id: 'r1', replied_at: null, created_at: '2026-12-22T18:00:00Z', stage_at: '2026-12-22T18:00:00Z', quoted_at: null, account_id: null, ...o});
const priced = (nets, o) => request({request_items: nets.map((_, i) => ({id: 'l' + i, qty: 2, revision: 1})), proposals: [{status: 'sent', sent_at: '2026-12-22T20:00:00Z', proposal_items: nets.map((n, i) => ({request_item_id: 'l' + i, unit_net: n})), proposal_decisions: []}], ...o, opportunities: {stage: 'proposal', ...o?.opportunities}});

test('one pipeline holds requests and projects, and a missing value is missing, not zero', () => {
  const items = pipeline({requests: [request(), priced([100, 50])], deals: [deal(), deal({id: 'd2', stage: 'moved'}), deal({id: 'd3', value: null, next_on: '2026-12-20', chance: 80})], rules, now: NOW}), of = id => items.find(i => i.id === id && i.kind === 'deal');
  assert.equal(items.length, 4); assert.equal(items.find(i => i.stage === 'quoted').value, 300); assert.deepEqual(items.find(i => i.kind === 'request' && i.stage === 'talking').missing, ['value', 'decision date', 'next step']);
  assert.equal(of('d1').weighted, 250); assert.deepEqual([of('d3').late, of('d3').weighted, of('d3').missing], [true, 0, ['value']]);
  const f = forecast(items, NOW); assert.deepEqual([f.n, f.value, f.weighted, f.noValue], [4, 1300, 400, 2]); assert.equal(f.months.find(m => m.key === '2027-01').value, 1000); assert.equal(f.months.find(m => m.key === 'none').value, 300);
});
test('a proposal with an unpriced line uses the rep’s estimate when there is one', () => {
  const value = o => pipeline({requests: [priced([100, null], {opportunities: o})], rules, now: NOW})[0];
  assert.deepEqual([value().value, value().valueFrom], [200, 'Proposed, 1 without a price']); assert.deepEqual([value({value_estimate: '900'}).value, value({value_estimate: '900'}).valueFrom], [900, 'Rep’s estimate']);
});
test('a reply is due in working days, and the first answer takes a request out of the inbox', () => {
  assert.equal(replyBy('2026-12-18T18:00:00Z', 1), '2026-12-21T18:00:00.000Z', 'Friday to Monday'); assert.equal(replyBy('2026-12-19T18:00:00Z', 1), '2026-12-21T18:00:00.000Z', 'Saturday to Monday');
  const rows = inbox({requests: [request(), request({id: 'q2', request_updates: [{from_staff: true, created_at: '2026-12-22T19:00:00Z'}]}), request({id: 'q3', opportunities: {stage: 'lost'}})], deals: [deal({created_at: '2026-12-21T18:00:00Z', owner_id: null}), deal({id: 'd4', replied_at: '2026-12-22T19:00:00Z'})],
    service: [{id: 's1', number: 1, kind: 'claim', status: 'requested', unsafe: true, created_at: '2026-12-23T17:00:00Z', company_name: 'C', label: '', service_events: [], service_work: {assigned_to: null}}], rules, now: NOW});
  assert.deepEqual(rows.map(r => [r.what, r.state]), [['Service claim 1', 'later'], ['Inquiry 3001', 'late'], ['Request 1001', 'today']]);
});
test('the week counts what happened in it, and only calls, emails, visits and meetings count as contact', () => {
  assert.equal(weekOf('2026-12-27'), '2026-12-21'); assert.equal(weekOf('2026-12-21'), '2026-12-21');
  const log = [['call', 'a1'], ['note', 'a1'], ['change', 'a1'], ['visit', null]].map(([how, account_id]) => ({how, account_id, deal_id: account_id ? null : 'd1', author_id: 'r1', created_at: '2026-12-22T18:00:00Z'}));
  const s = scoreboard({requests: [priced([100])], deals: [deal(), deal({id: 'd5', stage: 'won', value: '500', stage_at: '2026-12-22T18:00:00Z'}), deal({id: 'd6', source: 'lead', created_at: '2026-12-14T18:00:00Z', replied_at: '2026-12-14T18:00:00Z'})], log, accounts: [{owner_id: 'r1', next_on: '2026-12-01'}], rules, names: new Map([['r1', 'Rae'], ['r2', 'Rio']]), week: '2026-12-21', now: NOW});
  assert.deepEqual([s.all.came, s.all.judged, s.all.onTime, s.all.quotes, s.all.checkins, s.all.contacts, s.all.won, s.all.wonValue, s.all.late], [3, 1, 1, 1, 1, 1, 1, 500, 1]); assert.deepEqual(s.reps.map(r => [r.name, r.quotes]), [['Rae', 1], ['Rio', 0]]);
});
test('commission uses the rate on the order day, and no rate means no expected amount', () => {
  const cat = {product: id => ({maker: id === 'c' ? 'B' : 'A'})}, line = (product_id, qty, unit_net, more) => ({request_id: 'q', number: 1, reference: 'R', placed_on: '2026-10-05', delivered_on: '2026-11-01', product_id, qty, unit_net, ...more});
  const c = commission({cat, now: NOW, lines: [line('a', 3, 33.33), line('b', 1, 100), line('c', 1, 50), line('a', 1, 1000, {request_id: 'q2', delivered_on: null})], rates: [{maker: 'A', effective_from: '2026-01-01', percent: '5', pays_after_days: 30}, {maker: 'A', effective_from: '2026-11-01', percent: '9', pays_after_days: null}], payments: [{request_id: 'q', maker: 'A', amount: '4', voided_at: null}, {request_id: 'q', maker: 'A', amount: '5', voided_at: '2026-12-01'}]});
  const [late, none, open] = c.rows; assert.deepEqual([late.net, late.expected, late.paid, late.owed, late.due, late.state], [199.99, 10, 4, 6, '2026-12-01', 'late']); assert.deepEqual([none.maker, none.expected, none.state], ['B', null, 'norate']); assert.equal(open.state, 'undelivered');
  assert.deepEqual([c.total.expected, c.total.owed, c.total.late, c.total.noRate], [60, 56, 6, 1]);
});
test('the home list groups routine work and keeps other reps’ work out', () => {
  const list = salesNext({me: 'r1', now: NOW, rules, deals: [deal({replied_at: 'x', next_on: '2026-12-22'}), deal({id: 'd2', owner_id: null, created_at: '2026-12-23T17:00:00Z'}), deal({id: 'd3', owner_id: 'r2'})], accounts: ['a', 'b', 'c'].map(name => ({id: name, name, kind: 'design', owner_id: 'r1', next_on: '2026-12-20'}))});
  assert.deepEqual(list.map(x => [x.title, x.tone, !!x.free]), [['Call', 0, false], ['Take inquiry 3001', 1, true], ['Check in with 3 firms', 1, false]]);
});

// ---------- the database ----------
const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@sales.test`, password: randomBytes(12).toString('hex'), name: who});
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
let ana, eve, rae, rio, eli, ada, company;
const add = (p, o = {}) => rpc(p.token, 'add_deal', {p_name: 'Lobby', p_company_name: '', p_contact: '', p_source: 'phone', p_details: 'Twenty chairs', p_value: null, p_close: null, p_next_step: '', p_next_on: null, p_account: null, p_lead: null, p_mine: true, p_key: randomUUID(), ...o});
const deals = (p, id) => must(rest(p.token, `deals?id=eq.${id}`)), version = async id => (await deals(eli, id))[0].version;
const saveDeal = async (p, id, o = {}) => rpc(p.token, 'save_deal', {p_deal: id, p_name: 'Lobby', p_company_name: '', p_contact: '', p_stage: 'talking', p_value: 5000, p_close: day(30), p_chance: null, p_next_step: 'Call', p_next_on: day(2), p_account: null, p_note: '', p_expected_version: await version(id), ...o});
const firm = (p, o = {}) => rpc(p.token, 'save_account', {p_account: null, p_name: 'Studio ' + randomBytes(4).toString('hex'), p_kind: 'design', p_contact: '', p_email: '', p_phone: '', p_city: '', p_about: '', p_every: 14, p_next_on: null, p_expected_version: null, p_key: randomUUID(), ...o});
const says = (r, status, re) => { assert.equal(r.status, status, JSON.stringify(r)); if (re) assert.match(JSON.stringify(r), re); };
async function ordered() {
  const {project_id: p} = await must(rpc(ana.token, 'save_board', {p_company: company, p_project: null, p_name: 'Office', p_items: [{id: 'truly', qty: 10}], p_expected_version: null, p_save_key: randomUUID()})), {request_id: id} = await must(rpc(ana.token, 'submit_quote_request', {p_project: p, p_expected_version: 1, p_message: '', p_key: randomUUID()}));
  await must(rpc(rae.token, 'claim_request', {p_request: id})); const [l] = await must(rest(rae.token, `request_items?request_id=eq.${id}`));
  await must(rpc(rae.token, 'save_proposal', {p_request: id, p_intro: '', p_valid_until: null, p_expected_version: null, p_lines: [{item: l.id, unit_net: 100, note: ''}]})); const [prop] = await must(rest(rae.token, `proposals?request_id=eq.${id}&select=id,version`));
  await must(rpc(rae.token, 'send_proposal', {p_proposal: prop.id, p_expected_version: prop.version})); await must(rpc(ana.token, 'decide_proposal', {p_proposal: prop.id, p_decision: 'approved', p_po: '', p_note: ''})); return id;
}
const order = (id, v, o = {}) => rpc(rae.token, 'record_order', {p_request: id, p_reference: 'OM-1', p_placed_on: day(-9), p_expected_on: day(5), p_delivered_on: null, p_note: '', p_expected_version: v, ...o});

// what nobody took would stay in every other suite's lists
after(() => sql(`delete from portal.deals where owner_id is null and name in ('Lobby', 'Open one')`));
before(async () => {
  [ana, eve, rae, rio, eli, ada] = await Promise.all(['ana', 'eve', 'rae', 'rio', 'eli', 'ada'].map(person)); [rae, rio, eli, ada] = await Promise.all([rae, rio, eli, ada].map(enrolMfa));
  company = await must(rpc(ana.token, 'create_company', {p_name: 'Client'})); await must(rpc(eve.token, 'create_company', {p_name: 'Other'}));
  sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'), ('${eli.id}', 'executive'), ('${ada.id}', 'admin')`);
});

test('an inquiry waits for any rep, then belongs to one, and nobody else can change it', async () => {
  const id = await must(add(rae, {p_mine: false})); for (const p of [rae, rio, eli]) assert.equal((await deals(p, id)).length, 1); for (const p of [ana, ada]) assert.equal((await deals(p, id)).length, 0);
  await must(rpc(rio.token, 'claim_deal', {p_deal: id})); says(await rpc(rae.token, 'claim_deal', {p_deal: id}), 409); assert.equal((await deals(rae, id)).length, 0);
  for (const p of [rae, eli, ada, ana]) says(await saveDeal(p, id), 404); for (const p of [ana, eli, ada]) says(await add(p), 404);
  assert.notEqual((await rest(rio.token, `deals?id=eq.${id}`, {method: 'PATCH', body: {value: 1}})).status, 200);
  await must(rpc(rio.token, 'log_deal', {p_deal: id, p_how: 'note', p_body: 'x', p_next_step: '', p_next_on: null})); assert.equal((await deals(rio, id))[0].replied_at, null, 'a note is not a reply');
  await must(rpc(rio.token, 'log_deal', {p_deal: id, p_how: 'call', p_body: 'Spoke', p_next_step: '', p_next_on: null})); const [d] = await deals(rio, id); assert.ok(d.replied_at); assert.equal(d.stage, 'talking');
});
test('a project needs a next step, a value to be won and a reason to be lost, and an old screen cannot save', async () => {
  const id = await must(add(rae)); says(await saveDeal(rae, id, {p_next_on: null}), 422, /next step/); says(await saveDeal(rae, id, {p_stage: 'won', p_value: null}), 422, /worth/); says(await saveDeal(rae, id, {p_stage: 'lost'}), 422, /why/); says(await saveDeal(rae, id, {p_stage: 'moved'}), 422);
  says(await saveDeal(rae, id, {p_chance: 101}), 422); says(await saveDeal(rae, id, {p_expected_version: 99}), 409); await must(saveDeal(rae, id, {p_stage: 'quoted'})); const [q] = await deals(rae, id); assert.ok(q.quoted_at);
  await must(saveDeal(rae, id, {p_stage: 'won'})); const [w] = await deals(rae, id); assert.deepEqual([w.stage, w.next_on, w.quoted_at], ['won', null, q.quoted_at]);
  const log = await must(rest(rae.token, `contact_log?deal_id=eq.${id}&how=eq.change&order=created_at`)); assert.match(log[1].body, /New to Quoted.*\$5,000/); assert.deepEqual(await must(rest(rio.token, `contact_log?deal_id=eq.${id}`)), []);
  assert.deepEqual(await must(rest(ada.token, `contact_log?deal_id=eq.${id}`)), []);
});
test('a lead enters the pipeline once, and the same form sent twice adds one project', async () => {
  const lead = randomUUID(), key = randomUUID(), one = await must(add(rae, {p_source: 'lead', p_lead: lead, p_key: key})); assert.equal(await must(add(rae, {p_source: 'lead', p_lead: lead, p_key: key})), one); says(await add(rio, {p_source: 'lead', p_lead: lead}), 409, /already in the pipeline/);
});
test('handing over moves the project and its history, and losing the role returns work to the inbox', async () => {
  const id = await must(add(rae)); says(await rpc(rae.token, 'hand_over_deal', {p_deal: id, p_to: ana.id, p_note: 'x'}), 422); await must(rpc(rae.token, 'hand_over_deal', {p_deal: id, p_to: rio.id, p_note: 'They want blue'}));
  assert.equal((await deals(rae, id)).length, 0); assert.match(JSON.stringify(await must(rest(rio.token, `contact_log?deal_id=eq.${id}`))), /want blue/);
  const f = await must(firm(rio)); await must(rpc(ada.token, 'revoke_staff_role', {p_user: rio.id, p_role: 'rep'})); assert.equal((await deals(rio, id)).length, 0); assert.equal((await deals(rae, id))[0].owner_id, null); assert.equal((await must(rest(rae.token, `accounts?id=eq.${f}`)))[0].owner_id, null);
  sql(`insert into portal.staff_roles (user_id, role) values ('${rio.id}', 'rep')`);
});
test('a check-in sets the next date, a note does not, and one firm has one rep', async () => {
  const name = 'Alder ' + run, id = await must(firm(rae, {p_name: name})), read = async p => (await must(rest(p.token, `accounts?id=eq.${id}`)))[0]; assert.equal((await read(rae)).next_on, day(0));
  await must(rpc(rae.token, 'log_check_in', {p_account: id, p_how: 'note', p_body: 'x', p_next_on: null})); assert.equal((await read(rae)).next_on, day(0)); await must(rpc(rae.token, 'log_check_in', {p_account: id, p_how: 'visit', p_body: 'Met', p_next_on: null})); assert.equal((await read(rae)).next_on, day(14));
  says(await firm(rio, {p_name: ' ' + name.toUpperCase()}), 409, /rae already looks after/); assert.equal(await read(rio), undefined); for (const p of [ana, ada]) assert.equal(await read(p), undefined); says(await rpc(rio.token, 'log_check_in', {p_account: id, p_how: 'call', p_body: 'x', p_next_on: null}), 404);
  says(await add(rio, {p_account: id}), 422, /own list/); await must(rpc(rae.token, 'move_account', {p_account: id, p_action: 'give', p_to: rio.id})); assert.ok(await read(rio)); assert.equal(await read(rae), undefined);
});
test('the client follows each step of the order, only their own, and dates have to make sense', async () => {
  const id = await ordered(), events = async p => (await must(rest(p.token, `order_events?request_id=eq.${id}&order=created_at`))).map(e => e.step);
  await must(order(id, null)); says(await order(id, 1, {p_shipped_on: day(1)}), 422, /day it happens/); says(await order(id, 1, {p_shipped_on: day(-2), p_delivered_on: day(-3)}), 422); await must(order(id, 1, {p_confirmed_on: day(-7), p_expected_on: day(8)})); await must(order(id, 2, {p_confirmed_on: day(-7), p_expected_on: day(8), p_shipped_on: day(-1), p_tracking: 'T1'}));
  await must(order(id, 3, {p_confirmed_on: day(-7), p_expected_on: day(8)})); for (const p of [ana, rae, eli]) assert.deepEqual(await events(p), ['placed', 'moved', 'confirmed', 'shipped', 'corrected'], p.name); for (const p of [eve, rio, ada]) assert.deepEqual(await events(p), []);
});
test('a project joins the client’s own request once, and carries its forecast over', async () => {
  const id = await ordered(), [{number}] = await must(rest(rae.token, `quote_requests?id=eq.${id}&select=number`)), d = await must(add(rae, {p_value: 7000, p_close: day(20)}));
  says(await rpc(rio.token, 'set_forecast', {p_request: id, p_value: 1, p_close: null, p_chance: null}), 404); says(await rpc(rae.token, 'move_deal_to_request', {p_deal: d, p_number: 1}), 422); await must(rpc(rae.token, 'move_deal_to_request', {p_deal: d, p_number: number}));
  const [o] = await must(rest(rae.token, `opportunities?request_id=eq.${id}&select=value_estimate,expected_close`)); assert.deepEqual([+o.value_estimate, o.expected_close], [7000, day(20)]); says(await saveDeal(rae, d), 409); assert.deepEqual(await must(rest(ana.token, `opportunities?request_id=eq.${id}&select=value_estimate`)), []);
});
test('commission is for admins and executives, names no client, and a wrong entry is cancelled, not erased', async () => {
  const id = await ordered(); await must(order(id, null)); const pay = (p, o = {}) => rpc(p.token, 'record_commission', {p_request: id, p_maker: 'OM Seating', p_amount: 40, p_paid_on: day(0), p_statement: '', p_note: '', p_key: randomUUID(), ...o}), mine = p => rest(p.token, `commission_payments?request_id=eq.${id}`);
  for (const p of [rae, eli, ana]) { says(await pay(p), 404); says(await rpc(p.token, 'save_commission_rate', {p_maker: 'OM Seating', p_from: day(-30), p_percent: 5, p_pays_after: null}), 404); }
  for (const p of [rae, ana]) says(await rpc(p.token, 'commission_orders'), 404); await must(pay(ada)); says(await pay(ada, {p_paid_on: day(1)}), 422); const lines = (await must(rpc(ada.token, 'commission_orders'))).filter(l => l.request_id === id); assert.deepEqual(Object.keys(lines[0]).sort(), ['delivered_on', 'number', 'placed_on', 'product_id', 'qty', 'reference', 'request_id', 'unit_net']); assert.deepEqual([lines.length, lines[0].qty, +lines[0].unit_net], [1, 10, 100]);
  const [c] = await must(mine(ada)); says(await rpc(eli.token, 'void_commission', {p_payment: c.id, p_reason: 'x'}), 404); await must(rpc(ada.token, 'void_commission', {p_payment: c.id, p_reason: 'Wrong order'})); assert.equal((await must(mine(eli)))[0].void_note, 'Wrong order'); for (const p of [rae, ana]) assert.deepEqual(await must(mine(p)), []);
});
test('only an admin sets the sales rules, and an old screen cannot overwrite them', async () => {
  const [r] = await must(rest(ada.token, 'sales_rules')), set = (p, v) => rpc(p.token, 'save_sales_rules', {p_reply: r.reply_days, p_checkin: r.checkin_days, p_new: r.chance_new, p_talking: r.chance_talking, p_specified: r.chance_specified, p_quoted: r.chance_quoted, p_approved: r.chance_approved, p_quotes: r.week_quotes, p_checkins: r.week_checkins, p_expected_version: v});
  for (const p of [rae, eli, ana]) says(await set(p, r.version), 404); says(await set(ada, r.version + 5), 409); await must(set(ada, r.version)); assert.equal((await must(rest(rae.token, 'sales_rules')))[0].confirmed, true); assert.deepEqual(await must(rest(ana.token, 'sales_rules')), []);
  sql(`update portal.sales_rules set confirmed = ${r.confirmed}`);
});
