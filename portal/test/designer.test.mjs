// The designer's data, attacked directly with real tokens: another studio, a plain client, a dealer, and the Cal team.
import {test, before} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@design.test`, password: randomBytes(12).toString('hex'), name: who});
const line = (spec, extra) => ({id: 'truly', qty: 2, note: 'for the client', memo: 'private', ref: 'A', choice: 'selected', cfg: {spec, title: 'Truly', opts: [['Back', 'Mesh']], unit: 995.5, pv: 'OM 2026 list', at: '2026-12-21'}, ...extra});
const doc = (...rooms) => ({name: 'Board', client: 'Client', intro: '', rooms});
let dee, mate, eve, cleo, dan, rae, rio, ada, exec, studio, rival, client, dealer, board, specId, sample;
const save = (p, over = {}) => rpc(p.token, 'save_spec_board', {p_company: studio, p_board: board, p_project: null, p_doc: doc({name: 'Lobby', lines: [line('S1')]}), p_expected_version: 1, p_key: null, ...over});
const ask = (p, over = {}) => rpc(p.token, 'ask_cal', {p_company: studio, p_kind: 'sample', p_board: board, p_ship_to: '1 Test St', p_needed_by: null, p_message: '', p_items: [{id: 'truly', what: 'Myth'}], p_key: randomUUID(), ...over});

before(async () => {
  [dee, mate, eve, cleo, dan, rae, rio, ada, exec] = await Promise.all(['dee', 'mate', 'eve', 'cleo', 'dan', 'rae', 'rio', 'ada', 'exec'].map(person));
  [rae, rio, ada, exec] = await Promise.all([rae, rio, ada, exec].map(enrolMfa));
  sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep'), ('${ada.id}', 'admin'), ('${exec.id}', 'executive')`);
  [studio, rival, client, dealer] = await Promise.all([[dee, 'Studio'], [eve, 'Rival studio'], [cleo, 'Client'], [dan, 'Dealer']].map(([p, n]) => must(rpc(p.token, 'create_company', {p_name: n}))));
  sql(`insert into portal.memberships values ('${studio}', '${mate.id}', 'member')`);
  // through the real application and approval
  for (const [p, c, kind] of [[dee, studio, 'design'], [eve, rival, 'design'], [dan, dealer, 'dealer']]) { const a = await must(rpc(p.token, 'apply_for_trade', {p_company: c, p_kind: kind, p_details: 'x'})); if (c === studio) assert.equal((await save(dee)).status, 404, 'nothing before approval'); await must(rpc(ada.token, 'review_trade_application', {p_application: a, p_approve: true, p_note: ''})); if (c === studio) board = (await must(save(dee, {p_board: null, p_doc: doc({name: 'Lobby', lines: [line('S1'), line('S2', {choice: 'alternate'})]}, {name: 'Office', lines: [line('S1', {qty: 9})]}), p_expected_version: null, p_key: randomUUID()})))[0].board_id; }
  await must(rpc(dee.token, 'save_specs', {p_company: studio, p_items: [line('S1'), line('S2'), line('S1')]})); specId = (await must(rest(dee.token, `saved_specs?company_id=eq.${studio}&spec=eq.S1`)))[0].id;
  sample = await must(ask(dee));
});

test('rooms, variants, quantities and alternates stay distinct, and no price is ever stored', async () => {
  const rooms = await must(rest(mate.token, `spec_rooms?board_id=eq.${board}&select=name,spec_lines(spec,qty,choice,cfg,memo)&order=position&spec_lines.order=position`));
  assert.deepEqual(rooms.map(r => [r.name, r.spec_lines.map(l => [l.spec, l.qty, l.choice])]), [['Lobby', [['S1', 2, 'selected'], ['S2', 2, 'alternate']]], ['Office', [['S1', 9, 'selected']]]]);
  assert.equal((await must(rest(dee.token, `saved_specs?company_id=eq.${studio}`))).length, 2, 'the same configuration is kept once');
  const all = JSON.stringify([rooms, await must(rest(dee.token, 'saved_specs')), await must(rest(dee.token, 'comparisons'))]); assert.doesNotMatch(all, /995\.5|"unit"|OM 2026 list/);
});
test('another studio, a client and a dealer see nothing and can change nothing', async () => {
  for (const p of [eve, cleo, dan]) {
    for (const t of [`spec_boards?id=eq.${board}`, `spec_rooms?board_id=eq.${board}`, `spec_lines?board_id=eq.${board}`, `saved_specs?company_id=eq.${studio}`, `design_requests?id=eq.${sample}`, `design_request_items?request_id=eq.${sample}`, `design_request_events?request_id=eq.${sample}`, `company_brands?company_id=eq.${studio}`, 'design_request_work']) assert.deepEqual(await must(rest(p.token, t)), [], t);
    for (const [fn, args] of [['archive_spec_board', {p_board: board}], ['update_spec', {p_spec: specId, p_label: 'x', p_note: '', p_archive: true}], ['save_specs', {p_company: studio, p_items: [line('S9')]}], ['answer_design_request', {p_request: sample, p_status: 'cancelled', p_body: '', p_expected_version: 1}], ['save_brand', {p_company: studio, p_name: 'x', p_tagline: '', p_contact: '', p_accent: 'ink', p_logo: null, p_keep_logo: false}],
      ['save_comparison', {p_company: studio, p_name: 'x', p_note: '', p_entries: [{id: 'truly'}, {id: 'yes'}]}], ['end_trade_access', {p_company: studio, p_note: ''}]]) assert.equal((await rpc(p.token, fn, args)).status, 404, fn);
    assert.equal((await save(p)).status, 404); assert.equal((await ask(p)).status, 404);
  }
  assert.equal((await ask(eve, {p_company: rival})).status, 404, "a rival can't attach this studio's board to its own request");
  for (const c of [[cleo, client], [dan, dealer]]) assert.equal((await rpc(c[0].token, 'save_specs', {p_company: c[1], p_items: [line('S9')]})).status, 404, 'only an approved studio has a library');
});
test('versions, limits and repeats', async () => {
  assert.equal((await save(mate, {p_expected_version: 7})).status, 409);
  assert.equal((await save(dee, {p_doc: doc()})).status, 422); assert.equal((await save(dee, {p_doc: doc({name: 'x', lines: [line('S1', {qty: 0})]})})).status, 422); assert.equal((await save(dee, {p_doc: doc({name: 'x', lines: [line('S1', {id: '../x'})]})})).status, 422);
  assert.equal((await must(rest(dee.token, `spec_lines?board_id=eq.${board}`))).length, 3, 'a refused save changes nothing');
  const key = randomUUID(), [a, b] = await Promise.all([must(ask(dee, {p_key: key})), must(ask(dee, {p_key: key}))]); assert.equal(a, b, 'a double click asks once');
  assert.equal((await ask(dee, {p_ship_to: ' '})).status, 422); assert.equal((await ask(dee, {p_needed_by: '2020-01-01'})).status, 422); assert.equal((await ask(dee, {p_items: []})).status, 422);
  assert.ok((await rpc(dee.token, 'save_brand', {p_company: studio, p_name: 'x', p_tagline: '', p_contact: '', p_accent: 'ink', p_logo: 'data:image/svg+xml;base64,PHN2Zz4=', p_keep_logo: false})).status >= 400, 'no SVG logos'); assert.equal((await rpc(mate.token, 'save_brand', {p_company: studio, p_name: 'x', p_tagline: '', p_contact: '', p_accent: 'ink', p_logo: null, p_keep_logo: false})).status, 404, 'members cannot rebrand');
});
test('a request belongs to one rep, moves only in allowed ways, and returns to the queue if the rep leaves', async () => {
  const answer = (p, status, body, version) => rpc(p.token, 'answer_design_request', {p_request: sample, p_status: status, p_body: body, p_expected_version: version});
  for (const p of [exec, ada]) { assert.deepEqual(await must(rest(p.token, `design_requests?id=eq.${sample}`)), []); assert.equal((await answer(p, null, 'hi', 1)).status, 404); }
  assert.equal((await must(rest(rio.token, `design_requests?id=eq.${sample}`))).length, 1, 'waiting requests are open to every rep'); assert.deepEqual(await must(rest(rae.token, `spec_boards?id=eq.${board}`)), [], 'reps see what was asked, not the board');
  await must(answer(rae, null, 'Looking', 1)); assert.deepEqual(await must(rest(rio.token, `design_requests?id=eq.${sample}`)), []); assert.equal((await answer(rio, null, 'mine', 2)).status, 404);
  assert.equal((await answer(rae, 'sent', '', 2)).status, 422); assert.equal((await answer(rae, 'cancelled', 'x', 2)).status, 422); assert.equal((await answer(dee, 'done', 'x', 2)).status, 409); assert.equal((await answer(rae, 'sent', 'ups', 1)).status, 409);
  assert.deepEqual(await must(rest(dee.token, 'design_request_work')), [], 'the studio never learns who by account id');
  await must(rpc(ada.token, 'revoke_staff_role', {p_user: rae.id, p_role: 'rep'})); assert.deepEqual(await must(rest(rae.token, `design_requests?id=eq.${sample}`)), []);
  assert.deepEqual((await must(rest(rio.token, `design_requests?id=eq.${sample}`))).map(r => r.status), ['requested']); await must(answer(rio, 'sent', 'By ground', 3)); assert.equal((await answer(dee, 'cancelled', '', 4)).status, 409, 'too late to cancel'); await must(answer(rio, 'done', '', 4)); assert.equal((await answer(dee, null, 'more?', 5)).status, 409);
});
test('ending access closes the workspace at once and keeps the work', async () => {
  assert.equal((await rpc(dee.token, 'end_trade_access', {p_company: studio, p_note: ''})).status, 404); await must(rpc(ada.token, 'end_trade_access', {p_company: studio, p_note: 'Lapsed'}));
  for (const t of ['spec_boards', 'spec_lines', 'saved_specs', 'design_requests', 'comparisons']) assert.deepEqual(await must(rest(dee.token, t)), [], t); assert.equal((await save(dee)).status, 404);
  assert.deepEqual((await must(rest(dee.token, `trade_applications?company_id=eq.${studio}&select=status,review_note`))).map(a => [a.status, a.review_note]), [['ended', 'Lapsed']]);
  const again = await must(rpc(dee.token, 'apply_for_trade', {p_company: studio, p_kind: 'design', p_details: 'back'})); await must(rpc(ada.token, 'review_trade_application', {p_application: again, p_approve: true, p_note: ''})); assert.equal((await must(rest(dee.token, 'spec_boards'))).length, 1);
});
