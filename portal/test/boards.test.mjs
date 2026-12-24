// A saved project board becomes a person to reach out to: who sees it, and what happens when they ask for a quote.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {inbox, salesNext} from '../server/sales.mjs';

const run = randomBytes(3).toString('hex'), person = (who, name) => createPerson({email: `${who}.${run}@boards.test`, password: randomBytes(12).toString('hex'), name}), items = [{id: 'truly', qty: 4, note: 'by the window'}, {id: 'werksy', qty: 1}];
let ana, dee, rae, rob, eli, ada, company, studio;
const save = (p, co, name, project = null, version = null, list = items) => rpc(p.token, 'save_board', {p_company: co, p_project: project, p_name: name, p_items: list, p_expected_version: version, p_save_key: project ? null : randomUUID()});
const deals = async (p, project) => must(rest(p.token, `deals?project_id=eq.${project}`));
before(async () => {
  [ana, dee, rae, rob, eli, ada] = await Promise.all([person('ana', 'Ana North'), person('dee', 'Dee Alder'), person('rae', 'Rae Rep'), person('rob', 'Rob Rep'), person('eli', 'Eli Exec'), person('ada', 'Ada Admin')]);
  company = await must(rpc(ana.token, 'create_company', {p_name: 'Boards ' + run})); studio = await must(rpc(dee.token, 'create_company', {p_name: 'Studio ' + run})); sql(`update portal.companies set kind = 'design' where id = '${studio}'`);
  [rae, rob, eli, ada] = await Promise.all([rae, rob, eli, ada].map(enrolMfa));
  for (const [p, r] of [[rae, 'rep'], [rob, 'rep'], [eli, 'executive'], [ada, 'admin']]) sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${r}')`);
});
after(() => sql(`delete from portal.deals where company_name = 'Boards ${run}'; delete from portal.staff_roles where user_id in ('${[rae, rob, eli, ada].map(p => p.id).join("','")}')`));

test('a new board waits for a rep with who it is, and saving it again adds nothing', async () => {
  const {project_id: p} = await must(save(ana, company, 'Second floor')), [d, ...more] = await deals(rae, p);
  assert.equal(more.length, 0); assert.deepEqual([d.source, d.stage, d.owner_id, d.name, d.contact, d.replied_at], ['board', 'new', null, 'Second floor', `Ana North, ana.${run}@boards.test`, null]);
  await must(save(ana, company, 'Second floor', p, 1, [{id: 'truly', qty: 9}])); assert.equal((await deals(rae, p)).length, 1);
  const board = await must(rpc(rae.token, 'saved_board', {p_deal: d.id})); assert.deepEqual([board.version, board.items.map(i => [i.product_id, i.qty])], [2, [['truly', 9]]], 'the board as it is now');
  assert.ok(await must(rpc(eli.token, 'saved_board', {p_deal: d.id})));
  for (const x of [ana, dee, ada]) { assert.deepEqual(await deals(x, p), []); assert.equal((await rpc(x.token, 'saved_board', {p_deal: d.id})).status, 404); }
  assert.deepEqual(await must(rest(rae.token, `projects?id=eq.${p}`)), [], 'the project itself stays closed');
  await must(rpc(rae.token, 'claim_deal', {p_deal: d.id})); assert.equal((await rpc(rob.token, 'saved_board', {p_deal: d.id})).status, 404, 'another rep no longer sees it');
});
test('asking for a quote moves it to the request, with the rep who was in touch', async () => {
  const {project_id: p, version} = await must(save(ana, company, 'Lobby')), [d] = await deals(rae, p); if (!d.owner_id) await must(rpc(rae.token, 'claim_deal', {p_deal: d.id}));
  await must(rpc(rae.token, 'log_deal', {p_deal: d.id, p_how: 'call', p_body: 'Called Ana.', p_next_step: 'Send samples', p_next_on: '2099-01-04'}));
  const {request_id: q} = await must(rpc(ana.token, 'submit_quote_request', {p_project: p, p_expected_version: version, p_message: '', p_key: randomUUID()}));
  const [now] = await deals(rae, p); assert.deepEqual([now.stage, now.request_id], ['moved', null]); assert.equal(await must(rpc(rae.token, 'saved_board', {p_deal: d.id})), null);
  const [o] = await must(rest(rae.token, `opportunities?request_id=eq.${q}`)); assert.deepEqual([o.stage, o.assigned_to, o.follow_up_note], ['assigned', rae.id, 'Send samples']);
  assert.equal((await must(rest(ana.token, `quote_requests?id=eq.${q}`)))[0].status, 'in_review');
  const {project_id: next} = await must(save(ana, company, 'Annex')); assert.equal((await deals(rae, next))[0].owner_id, rae.id, 'the next board goes to the same rep'); assert.deepEqual(await deals(rob, next), []);
});
test('without a rep yet, the request waits for one as before', async () => {
  const guest = await person('gus', 'Gus Guest'), co = await must(rpc(guest.token, 'create_company', {p_name: 'Boards ' + run})), {project_id: p, version} = await must(save(guest, co, 'Studio'));
  const {request_id: q} = await must(rpc(guest.token, 'submit_quote_request', {p_project: p, p_expected_version: version, p_message: '', p_key: randomUUID()}));
  assert.equal((await must(rest(rob.token, `opportunities?request_id=eq.${q}`)))[0].stage, 'new'); assert.equal((await deals(rob, p))[0].stage, 'moved');
  for (let i = 0; i < 7; i++) await must(save(guest, co, 'Board ' + i));
  assert.equal(Number(/\d+/.exec(sql(`select count(*) from portal.deals d join portal.projects p on p.id = d.project_id where p.company_id = '${co}' and d.stage = 'new'`))), 5, 'one company waits five times at most');
});
test('a designer’s board is never shown to the team', async () => {
  const {project_id: p} = await must(save(dee, studio, 'For my client')); assert.deepEqual(await deals(rae, p), []); assert.equal(Number(/\d+/.exec(sql(`select count(*) from portal.deals where project_id = '${p}'`))), 0);
});
test('the dashboard says to reach out, not to answer', () => {
  const now = Date.parse('2026-12-23T18:00:00Z'), rules = {reply_days: 1}, d = {id: 'd', number: 3009, name: 'Lobby', company_name: 'North', contact: 'Ana North, ana@north.test', source: 'board', stage: 'new', owner_id: null, replied_at: null, created_at: '2026-12-23T17:00:00Z'};
  const [free] = salesNext({me: 'r', deals: [d], accounts: [], rules, now}), [mine] = salesNext({me: 'r', deals: [{...d, owner_id: 'r'}], accounts: [], rules, now});
  assert.equal(free.title, 'Reach out to Ana North'); assert.ok(free.free); assert.equal(mine.title, 'Reach out to Ana North'); assert.ok(!mine.free); assert.match(mine.why, /hasn’t asked for a quote/);
  assert.deepEqual(salesNext({me: 'r', deals: [{...d, owner_id: 'other'}], accounts: [], rules, now}), []);
  const [row] = inbox({deals: [d], rules, now}); assert.deepEqual([row.what, row.how], ['Saved board 3009', 'Saved project board']);
});
