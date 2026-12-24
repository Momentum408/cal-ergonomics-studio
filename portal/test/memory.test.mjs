// Quote memory: what is noted when a proposal goes out, how old quotes are read, and who may see or change them.
import {before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {amount, dayIn, matcher, readQuotes} from '../server/past-read.mjs';
import {readText} from '../server/spreadsheet.mjs';
import {changeIn, pricesBy} from '../server/memory.mjs';

const products = [{id: 'truly', name: 'Truly', maker: 'OM Seating'}, {id: 'om5', name: 'OM5', maker: 'OM Seating'}, {id: 'om5-active', name: 'OM5 Active®', maker: 'OM Seating'}, {id: 'a', name: 'Clouds', maker: 'One'}, {id: 'b', name: 'Clouds', maker: 'Two'}], refused = r => assert.ok([401, 403, 404].includes(r.status), String(r.status));
test('dates and prices are read as written, and never guessed', () => {
  for (const [s, want] of [['2025-03-14', '2025-03-14'], ['3/14/2025', '2025-03-14'], ['3/14/25', '2025-03-14'], ['45730', '2025-03-14'], ['Mar 14, 2025', '2025-03-14'], ['14-Mar-25', '2025-03-14'], ['14/3/2025', null], ['2/30/2025', null], ['soon', null], ['', null]]) assert.equal(dayIn(s), want, s);
  for (const [s, want] of [['$1,268.50', 1268.5], ['268', 268], ['268.00 each', 268], ['1.268,50', null], ['call', null], ['-5', null], ['', null]]) assert.equal(amount(s), want, s);
});
test('a product is matched by its whole name, the longest one, and a tie matches nothing', () => {
  const m = matcher(products); assert.equal(m('Truly task chair, mesh'), 'truly'); assert.equal(m('OM5 Active stool'), 'om5-active'); assert.equal(m('Trulyx'), null); assert.equal(m('Clouds'), null); assert.equal(m('Two', 'Clouds'), 'b'); assert.equal(m('Desk'), null);
});
test('a list becomes quotes: first-line details carry on, totals are skipped, confidential columns stay out', () => {
  const {quotes, notices} = readQuotes([readText('Cal quotes 2025\nQuote #,Date,Customer,Product,Qty,Unit Price,Our Cost,Margin,Status\nQ-1,3/14/2025,Harbor,Truly mesh,24,$268.00,199,26%,Won\n,,,Desk pad,x,$12,8,,\n,,,Total,,6432,,,\nQ-2,soon,Bay,OM5 Active,2,,100,,Not won')], products);
  assert.deepEqual(quotes.map(q => [q.number, q.quoted_on, q.client, q.result, q.lines.length]), [['Q-1', '2025-03-14', 'Harbor', 'won', 2], ['Q-2', null, 'Bay', 'lost', 1]]); assert.deepEqual(quotes[0].lines, [{text: 'Truly mesh', product: 'truly', spec: '', qty: 24, price: 268}, {text: 'Desk pad', product: null, spec: '', qty: null, price: 12}]); assert.equal(quotes[1].lines[0].price, null);
  assert.doesNotMatch(JSON.stringify(quotes), /199|26%/); assert.match(notices.join(' '), /Left out as confidential: Our Cost, Margin/); assert.match(notices.join(' '), /dates could not be read/);
  assert.equal(readQuotes([readText('Product\tQty\tExtended\nTruly\t10\t$2,680')], products).quotes[0].lines[0].price, 268); for (const bad of ['a,b\n1,2', 'Product,Price', 'Product\nTruly']) assert.throws(() => readQuotes([readText(bad)], products), e => e.status === 422);
});
test('prices for a product come newest first, without the request itself', () => {
  assert.deepEqual([changeIn(268, 254), changeIn(100, 110), changeIn(0, 5), changeIn(5, 5)], ['−5.2%', '+10%', '', '']);
  const p = pricesBy({except: 'r2', memory: [{request_id: 'r1', number: 1, revision: 1, sent_at: '2026-01-02T00:00:00Z', lines: [{product: 'x', price: 5, qty: 1}, {product: 'y', price: null, qty: 1}]}, {request_id: 'r2', number: 2, revision: 1, sent_at: '2026-03-02T00:00:00Z', lines: [{product: 'x', price: 9, qty: 1}]}], past: [{id: 'q', import_id: 'i', number: '', quoted_on: '2026-02-01', result: 'won', lines: [{product: 'x', price: 6, qty: 2}]}]});
  assert.deepEqual(p.get('x').map(l => l.price), [6, 5]); assert.equal(p.has('y'), false);
});

let ana, rae, rio, eli, ada, rid, items;
before(async () => {
  const run = randomBytes(3).toString('hex'), make = w => createPerson({email: `${w}.${run}@memory.test`, password: randomBytes(12).toString('hex'), name: w});
  ana = await make('ana'); [rae, rio, eli, ada] = await Promise.all(['rae', 'rio', 'eli', 'ada'].map(async w => enrolMfa(await make(w)))); sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'), ('${eli.id}', 'executive'), ('${ada.id}', 'admin')`);
  const co = await must(rpc(ana.token, 'create_company', {p_name: 'Memory Co ' + run})), line = (id, qty) => ({id, space: '', zone: '', qty, note: '', cfg: null}), p = await must(rpc(ana.token, 'save_board', {p_company: co, p_project: null, p_name: 'Floor', p_items: [line('truly', 24), line('om5-active', 3)], p_expected_version: null, p_save_key: randomUUID()}));
  rid = (await must(rpc(ana.token, 'submit_quote_request', {p_project: p.project_id, p_expected_version: 1, p_message: '', p_key: randomUUID()}))).request_id; await must(rpc(rae.token, 'claim_request', {p_request: rid})); items = await must(rest(rae.token, `request_items?request_id=eq.${rid}&order=line_no`));
});
const save = async (nets, version) => must(rpc(rae.token, 'save_proposal', {p_request: rid, p_intro: '', p_valid_until: null, p_lines: items.map((l, i) => ({item: l.id, unit_net: nets[i], note: ''})), p_expected_version: version})), send = d => must(rpc(rae.token, 'send_proposal', {p_proposal: d.proposal_id, p_expected_version: d.version}));
test('sending a proposal leaves its prices, the first draft and the revision before', async () => {
  let d = await save([268, null], null); assert.deepEqual(await must(rest(rae.token, `quote_memory?request_id=eq.${rid}`)), [], 'a draft is not a quote'); d = await save([260, 400], d.version); d = await save([254, 400], d.version); await send(d); await send(d);
  const [one] = await must(rest(rae.token, `quote_memory?request_id=eq.${rid}`)); assert.deepEqual(one.lines.map(l => [l.product, l.qty, l.first, l.before, l.price]), [['truly', 24, 268, null, 254], ['om5-active', 3, null, null, 400]]); assert.doesNotMatch(JSON.stringify(one), /Memory Co|ana/);
  await send(await save([249, 400], null)); const two = await must(rest(rae.token, `quote_memory?request_id=eq.${rid}&order=revision`)); assert.equal(two.length, 2); assert.deepEqual([two[1].lines[0].before, two[1].lines[0].price], [254, 249]);
});
test('the rep on the request writes the reason; executives read it, other reps, admins and clients don’t', async () => {
  const [q] = await must(rest(rae.token, `quote_memory?request_id=eq.${rid}&revision=eq.1`)), args = {p_id: q.id, p_version: 1, p_lesson: 'Matched another quote.'};
  for (const p of [rio, eli, ada, ana]) refused(await rpc(p.token, 'save_lesson', args)); await must(rpc(rae.token, 'save_lesson', args)); assert.equal((await rpc(rae.token, 'save_lesson', args)).status, 409);
  assert.equal((await must(rest(eli.token, `quote_memory?id=eq.${q.id}`)))[0].lesson, args.p_lesson); for (const p of [rio, ada, ana]) assert.deepEqual(await must(rest(p.token, `quote_memory?id=eq.${q.id}`)), []); refused(await rest(null, 'quote_memory'));
});
test('past quotes count only once they are checked, and stay with their rep and the executives', async () => {
  const quote = (o = {}) => ({number: 'Q-1', quoted_on: '2025-03-14', client: 'Harbor', project: '', result: 'won', lines: [{text: 'Truly', product: 'truly', spec: '', qty: 2, price: 268}], ...o}), start = {p_key: randomUUID(), p_title: 'Old', p_notices: [], p_quotes: [quote(), quote({number: 'Q-2', quoted_on: null}), quote({number: 'Q-3'})]};
  for (const p of [eli, ada, ana]) refused(await rpc(p.token, 'start_past_import', start)); const id = await must(rpc(rae.token, 'start_past_import', start)); assert.equal(await must(rpc(rae.token, 'start_past_import', start)), id);
  const rows = await must(rest(rae.token, `past_quotes?import_id=eq.${id}&order=position`)), of = (...n) => Object.fromEntries(n.map(i => [rows[i].id, rows[i].version])); assert.equal(rows.length, 3); assert.deepEqual(await must(rest(eli.token, `past_quotes?import_id=eq.${id}`)), [], 'not before it is checked');
  assert.equal((await rpc(rae.token, 'keep_past_import', {p_import: id})).status, 409); assert.equal((await rpc(rae.token, 'answer_past_quotes', {p_import: id, p_items: of(0, 1), p_decision: 'keep'})).status, 422, 'no date'); refused(await rpc(rio.token, 'answer_past_quotes', {p_import: id, p_items: of(0), p_decision: 'keep'}));
  await must(rpc(rae.token, 'answer_past_quotes', {p_import: id, p_items: of(0), p_decision: 'keep'})); await must(rpc(rae.token, 'answer_past_quotes', {p_import: id, p_items: of(2), p_decision: 'skip'})); refused(await rpc(rio.token, 'save_past_quote', {p_id: rows[1].id, p_version: 1, p_quote: quote(), p_decision: 'keep'}));
  for (const bad of [quote({quoted_on: '2099-01-01'}), quote({quoted_on: 'x'}), quote({lines: []}), quote({result: 'x'}), quote({lines: [{text: 'T', qty: 1.5, price: 2}]}), quote({lines: [{text: 'T', qty: 1, price: -2}]})]) assert.equal((await rpc(rae.token, 'save_past_quote', {p_id: rows[1].id, p_version: 1, p_quote: bad, p_decision: 'keep'})).status, 422, JSON.stringify(bad));
  await must(rpc(rae.token, 'save_past_quote', {p_id: rows[1].id, p_version: 1, p_quote: quote({number: 'Q-2'}), p_decision: 'keep'})); await must(rpc(rae.token, 'keep_past_import', {p_import: id}));
  assert.deepEqual((await must(rest(eli.token, `past_quotes?import_id=eq.${id}&order=position`))).map(q => q.number), ['Q-1', 'Q-2']); for (const p of [rio, ada, ana]) assert.deepEqual(await must(rest(p.token, `past_quotes?import_id=eq.${id}`)), []);
  assert.equal((await rpc(rae.token, 'save_past_quote', {p_id: rows[1].id, p_version: 2, p_quote: quote(), p_decision: 'skip'})).status, 409); refused(await rpc(rio.token, 'remove_past_import', {p_import: id})); await must(rpc(rae.token, 'remove_past_import', {p_import: id})); assert.deepEqual(await must(rest(rae.token, `past_quotes?import_id=eq.${id}`)), []);
});
