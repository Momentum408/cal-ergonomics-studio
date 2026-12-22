// Dealer prices and quotes, attacked directly with real tokens: a rival dealer, a client, a studio, and each Cal role.
// Every rate here is made up for the test.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@dealer.test`, password: randomBytes(12).toString('hex'), name: who});
const day = n => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
const line = (spec, extra) => ({id: 'truly', qty: 3, room: 'Lobby', note: 'By the window', memo: 'SECRET-MEMO', sell: 199.99, cfg: spec && {spec, title: 'Truly', opts: [['Back', 'Mesh']], unit: 995.5}, ...extra});
const doc = (lines, extra) => ({name: 'Level 2', customer: 'SECRET-CUSTOMER', contact: '', intro: '', terms: 'Net 30', valid_until: day(30), lines, ...extra});
let dan, dot, max, cleo, dee, rae, rio, ada, abe, exec, A, B, client, studio;
const quote = (p, over) => rpc(p.token, 'save_dealer_quote', {p_company: A, p_quote: null, p_project: null, p_doc: doc([line('S1')]), p_expected_version: null, p_key: randomUUID(), ...over});
const plan = (p, over) => rpc(p.token, 'save_price_schedule', {p_company: A, p_schedule: null, p_quote: null, p_name: 'Synthetic', p_from: day(0), p_to: null, p_rates: [{product: 'truly', spec: 'S1', unit: 100.10}], p_expected_version: null, ...over});
const review = (p, id, yes = true) => rpc(p.token, 'review_price_schedule', {p_schedule: id, p_approve: yes, p_note: ''});
const active = async (rep, over) => { const id = await must(plan(rep, over)); await must(rpc(rep.token, 'submit_price_schedule', {p_schedule: id, p_expected_version: 1})); await must(review(ada, id)); return id; };
const linesOf = async (p, q, rev = 1) => must(rest(p.token, `dealer_quote_lines?select=spec,qty,unit_net,unit_sell,dealer_quote_revisions!inner(quote_id,revision)&dealer_quote_revisions.quote_id=eq.${q}&dealer_quote_revisions.revision=eq.${rev}&order=position`));
const newQuote = async (lines, p = dan, over) => (await must(quote(p, {p_doc: doc(lines), ...over})))[0].quote_id;
const issue = (p, q, version = 1) => rpc(p.token, 'issue_dealer_quote', {p_quote: q, p_expected_version: version});

before(async () => {
  [dan, dot, max, cleo, dee, rae, rio, ada, abe, exec] = await Promise.all(['dan', 'dot', 'max', 'cleo', 'dee', 'rae', 'rio', 'ada', 'abe', 'exec'].map(person));
  [rae, rio, ada, abe, exec] = await Promise.all([rae, rio, ada, abe, exec].map(enrolMfa));
  sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'), ('${ada.id}', 'admin'), ('${abe.id}', 'admin'), ('${abe.id}', 'rep'), ('${exec.id}', 'executive')`);
  [A, B, client, studio] = await Promise.all([[dan, 'Dealer A'], [max, 'Dealer B'], [cleo, 'Client'], [dee, 'Studio']].map(([p, n]) => must(rpc(p.token, 'create_company', {p_name: n}))));
  sql(`insert into portal.memberships values ('${A}', '${dot.id}', 'member'); update portal.companies set kind = 'design' where id = '${studio}'`);
  assert.equal((await quote(dan)).status, 404, 'nothing before approval'); assert.equal((await rpc(ada.token, 'set_dealer_rep', {p_company: A, p_user: rae.id})).status, 409);
  for (const [p, c] of [[dan, A], [max, B]]) { const a = await must(rpc(p.token, 'apply_for_trade', {p_company: c, p_kind: 'dealer', p_details: 'x'})); await must(rpc(ada.token, 'review_trade_application', {p_application: a, p_approve: true, p_note: ''})); }
  await must(rpc(ada.token, 'set_dealer_rep', {p_company: A, p_user: rae.id})); await must(rpc(ada.token, 'set_dealer_rep', {p_company: B, p_user: rio.id}));
});

test('prices need the assigned rep and a different admin, and the dealer sees them only once approved', async () => {
  for (const p of [dan, max, cleo, dee, rio, ada, exec]) assert.equal((await plan(p)).status, 404, 'only the assigned rep prepares prices');
  const id = await must(plan(rae)); const seen = p => rest(p.token, `price_schedules?id=eq.${id}&select=id,price_rates(unit_net)`).then(must);
  assert.deepEqual(await seen(dan), []); assert.deepEqual(await seen(ada), [], 'a draft is the rep’s own');
  await must(rpc(rae.token, 'submit_price_schedule', {p_schedule: id, p_expected_version: 1})); assert.deepEqual(await seen(dan), []);
  for (const p of [rae, dan, exec, rio]) assert.equal((await review(p, id)).status, 404); await must(review(ada, id)); assert.equal((await review(ada, id)).status, 409);
  for (const p of [dan, dot]) assert.equal((await seen(p))[0].price_rates[0].unit_net, 100.10); for (const p of [max, cleo, dee, rio, exec]) assert.deepEqual(await seen(p), []);
  assert.equal((await plan(rae, {p_schedule: id, p_expected_version: 1})).status, 409, 'approved prices are never edited');
  assert.ok((await rest(dan.token, `price_schedules?id=eq.${id}&select=created_by,approved_by`)).status >= 400, 'who prepared it is not exposed');
  await must(rpc(ada.token, 'set_dealer_rep', {p_company: A, p_user: abe.id})); const own = await must(plan(abe, {p_rates: [{product: 'yes', spec: '', unit: 5}]})); await must(rpc(abe.token, 'submit_price_schedule', {p_schedule: own, p_expected_version: 1})); assert.equal((await review(abe, own)).status, 403, 'nobody approves their own prices'); await must(rpc(ada.token, 'set_dealer_rep', {p_company: A, p_user: rae.id}));
  assert.equal((await plan(rae, {p_rates: [{product: 'yes', spec: '', unit: 5}, {product: 'yes', spec: ' ', unit: 6}]})).status, 422); assert.equal((await plan(rae, {p_to: day(-1)})).status, 422);
});
test('two dealers never see each other, and each gets its own price for the same chair', async () => {
  await active(rio, {p_company: B, p_rates: [{product: 'truly', spec: 'S1', unit: 77.70}]});
  const a = await newQuote([line('S1')]), b = await newQuote([line('S1')], max, {p_company: B});
  assert.equal((await linesOf(dan, a))[0].unit_net, 100.10); assert.equal((await linesOf(max, b))[0].unit_net, 77.70);
  await must(rpc(dan.token, 'post_dealer_message', {p_quote: a, p_body: 'Hello'}));
  for (const p of [max, cleo, dee, rio, ada, exec]) {
    for (const t of [`dealer_quotes?id=eq.${a}`, `dealer_quote_revisions?quote_id=eq.${a}`, `dealer_quote_messages?quote_id=eq.${a}`, `price_schedules?company_id=eq.${A}&status=eq.draft&select=id`]) assert.deepEqual(await must(rest(p.token, t)), [], t); assert.deepEqual(await linesOf(p, a), []);
    for (const [fn, args] of [['issue_dealer_quote', {p_quote: a, p_expected_version: 1}], ['close_dealer_quote', {p_quote: a, p_outcome: 'lost'}], ['post_dealer_message', {p_quote: a, p_body: 'x'}], ['customer_proposal', {p_quote: a, p_revision: 1}], ['dealer_draft_check', {p_quote: a}], ['rep_dealer_quote', {p_quote: a}]]) assert.equal((await rpc(p.token, fn, args)).status, 404, fn);
    assert.equal((await quote(p)).status, 404);
  }
  assert.equal((await quote(max, {p_company: B, p_quote: a, p_expected_version: 1})).status, 404, 'not by naming the other quote either');
  for (const [t, change] of [[`dealer_quotes?id=eq.${a}`, {name: 'x'}], [`price_rates?product_id=eq.truly`, {unit_net: 1}], [`dealer_quote_lines?product_id=eq.truly`, {unit_net: 1}], [`dealer_accounts?company_id=eq.${A}`, {rep_id: null}]]) assert.ok((await rest(dan.token, t, {method: 'PATCH', body: change})).status >= 400, t + ' cannot be written directly');
});
test('effective dates, exact configurations and project pricing decide, and nothing is guessed', async () => {
  const price = async (spec, id = 'truly') => (await linesOf(dan, await newQuote([line(spec, {id})])))[0].unit_net;
  assert.equal(await price('S2'), null, 'another configuration has no price'); assert.equal(await price(null), null);
  await active(rae, {p_rates: [{product: 'om5-active', spec: '', unit: 50}], p_from: day(-9), p_to: day(-1)}); assert.equal(await price('X', 'om5-active'), null, 'ended yesterday');
  await active(rae, {p_rates: [{product: 'om5-active', spec: '', unit: 60}], p_from: day(1)}); assert.equal(await price('X', 'om5-active'), null, 'starts tomorrow');
  await active(rae, {p_rates: [{product: 'om5-active', spec: '', unit: 55}], p_to: day(0)}); assert.equal(await price('X', 'om5-active'), 55, 'the last day still counts');
  await active(rae, {p_rates: [{product: 'om5-active', spec: 'EXACT', unit: 52}]}); assert.equal(await price('EXACT', 'om5-active'), 52);
  const q = await newQuote([line('S1', {unit_net: 1, unit: 1, price: 1})]); assert.equal((await linesOf(dan, q))[0].unit_net, 100.10, 'a price sent by the caller is ignored');
  assert.equal((await plan(rae, {p_quote: q})).status, 404, 'the rep cannot price a quote that was not shared'); await must(rpc(dan.token, 'post_dealer_message', {p_quote: q, p_body: 'Please'}));
  await active(rae, {p_quote: q, p_rates: [{product: 'truly', spec: 'S1', unit: 90}]}); assert.equal(await price('S1'), 100.10, 'project pricing stays with its quote');
  assert.equal((await issue(dan, q)).status, 409, 'a stale price cannot be issued'); assert.equal(await must(rpc(dan.token, 'dealer_draft_check', {p_quote: q})), 1);
  await must(quote(dan, {p_quote: q, p_expected_version: 1})); assert.equal((await linesOf(dan, q))[0].unit_net, 90); await must(issue(dan, q, 2));
});
test('issued revisions keep their totals when prices change, are withdrawn, or access ends', async () => {
  const s = await active(rae, {p_rates: [{product: 'werksy', spec: '', unit: 33.33}]}), q = await newQuote([line('W', {id: 'werksy', qty: 7, sell: 41.07}), line('Z', {id: 'glass-boards', sell: null})]); await must(issue(dan, q));
  const first = await linesOf(dan, q), copy = await must(rpc(dan.token, 'customer_proposal', {p_quote: q, p_revision: 1}));
  await must(rpc(rae.token, 'withdraw_price_schedule', {p_schedule: s, p_note: ''})); await active(rae, {p_rates: [{product: 'werksy', spec: '', unit: 44.44}]});
  await must(quote(dan, {p_quote: q, p_doc: doc([line('W', {id: 'werksy', qty: 1, sell: 60})], {name: 'Renamed', customer: 'New name'})}));
  assert.deepEqual(await linesOf(dan, q), first); assert.equal((await linesOf(dan, q, 2))[0].unit_net, 44.44); assert.deepEqual(await must(rpc(dan.token, 'customer_proposal', {p_quote: q, p_revision: 1})), copy);
  await must(issue(dan, q)); assert.deepEqual((await must(rest(dan.token, `dealer_quote_revisions?quote_id=eq.${q}&select=revision,status&order=revision`))).map(r => r.status), ['superseded', 'issued']);
  assert.throws(() => sql(`update portal.dealer_quote_lines set unit_sell = 1 where revision_id in (select id from portal.dealer_quote_revisions where quote_id = '${q}')`), /cannot change|Command failed/, 'not even with direct database access');
  assert.equal((await quote(dan, {p_quote: q, p_expected_version: 1})).status, 409, 'an old window cannot write over an issued revision');
  await must(rpc(ada.token, 'end_trade_access', {p_company: A, p_note: ''}));
  try {
    for (const p of [dan, dot]) { for (const t of ['dealer_quotes', 'dealer_quote_revisions', 'dealer_quote_lines', 'dealer_quote_messages', 'price_schedules?select=id', 'price_rates']) assert.deepEqual(await must(rest(p.token, t)), [], t + ' after access ended'); assert.equal((await rpc(p.token, 'customer_proposal', {p_quote: q, p_revision: 1})).status, 404); assert.equal((await quote(p)).status, 404); }
    assert.deepEqual(await must(rpc(rae.token, 'rep_dealer_quotes')), []); assert.equal((await plan(rae)).status, 404);
  } finally { sql(`update portal.companies set kind = 'dealer' where id = '${A}'`); }
  assert.deepEqual(await linesOf(dan, q), first, 'the numbers are kept, not deleted');
});
test('the customer copy and the rep’s view leave out what they should', async () => {
  const q = await newQuote([line('S1', {sell: 150}), line('S2', {sell: null})]), copy = await must(rpc(dan.token, 'customer_proposal', {p_quote: q, p_revision: 1})), text = JSON.stringify(copy);
  assert.deepEqual(copy.lines.map(l => Object.keys(l).sort().join()), Array(2).fill('cfg,note,price,product,qty,room,spec')); assert.doesNotMatch(text, /100\.1|SECRET-MEMO|995|unit|_net|schedule|margin|memo/i); assert.deepEqual(copy.lines.map(l => l.price), [150, null]);
  assert.equal((await rpc(rae.token, 'rep_dealer_quote', {p_quote: q})).status, 404, 'not shared yet'); await must(rpc(dan.token, 'post_dealer_message', {p_quote: q, p_body: 'Can you price S2?'}));
  const rep = JSON.stringify(await must(rpc(rae.token, 'rep_dealer_quote', {p_quote: q}))); assert.match(rep, /100\.1/); assert.doesNotMatch(rep, /SECRET|150|unit_sell|By the window|Level 2/); assert.deepEqual(await must(rest(rae.token, `dealer_quotes?id=eq.${q}`)), []);
  assert.equal((await must(rpc(rae.token, 'rep_dealer_quotes'))).find(x => x.id === q).waiting, true);
  await must(rpc(ada.token, 'revoke_staff_role', {p_user: rae.id, p_role: 'rep'})); assert.deepEqual(await must(rest(rae.token, 'price_schedules?select=id')), []); assert.equal((await rpc(rae.token, 'rep_dealer_quote', {p_quote: q})).status, 404);
});
test('versions, repeats and bad input', async () => {
  const key = randomUUID(), [a, b] = await Promise.all([must(quote(dan, {p_key: key})), must(quote(dot, {p_key: key}))]); assert.equal(a[0].quote_id, b[0].quote_id, 'a double click makes one quote'); const q = a[0].quote_id;
  await must(quote(dot, {p_quote: q, p_expected_version: 1})); assert.equal((await quote(dan, {p_quote: q, p_expected_version: 1})).status, 409);
  for (const bad of [line('S1', {qty: 0}), line('S1', {qty: 1.5}), line('S1', {id: '../x'}), line('S1', {sell: -1})]) assert.ok((await quote(dan, {p_quote: q, p_expected_version: 2, p_doc: doc([bad])})).status >= 400); assert.equal((await linesOf(dan, q))[0].qty, 3, 'a refused save changes nothing');
  await must(quote(dan, {p_quote: q, p_expected_version: 2, p_doc: doc([], {customer: ''})})); assert.equal((await issue(dan, q, 3)).status, 422); assert.equal((await rpc(dan.token, 'close_dealer_quote', {p_quote: q, p_outcome: 'won'})).status, 409);
  await must(rpc(dan.token, 'close_dealer_quote', {p_quote: q, p_outcome: 'lost'})); assert.equal((await quote(dan, {p_quote: q, p_expected_version: 3})).status, 409);
});
