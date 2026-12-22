// The small check behind open private pages: it changes when access changes, and only then.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@mark.test`, password: randomBytes(12).toString('hex'), name: who}), mark = (p, record = null) => must(rpc(p.token, 'access_mark', {p_record: record}));
test('the mark follows membership, trade approval, roles, dealer and request assignment, and the session', async () => {
  let [ana, rae, rio] = await Promise.all(['ana', 'rae', 'rio'].map(person)); [rae, rio] = await Promise.all([rae, rio].map(enrolMfa)); sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${rio.id}', 'rep')`);
  const moves = async (p, change, what, record) => { const a = await mark(p, record); assert.equal(await mark(p, record), a, 'steady'); sql(change); const b = await mark(p, record); assert.notEqual(a, b, what); return b; };
  const company = await must(rpc(ana.token, 'create_company', {p_name: 'Co'})), other = await must(rpc(rio.token, 'create_company', {p_name: 'Other'}));
  await moves(ana, `update portal.companies set kind = 'dealer' where id = '${company}'`, 'trade approval'); await moves(ana, `update portal.companies set kind = 'client' where id = '${company}'`, 'trade access ended');
  await moves(ana, `insert into portal.memberships values ('${other}', '${ana.id}', 'member')`, 'joined'); await moves(ana, `delete from portal.memberships where company_id = '${other}' and user_id = '${ana.id}'`, 'removed');
  const steady = await mark(ana); sql(`update portal.companies set name = 'Renamed', kind = 'dealer' where id = '${other}'`); assert.equal(await mark(ana), steady, 'someone else’s change is not hers');
  await moves(rae, `insert into portal.dealer_accounts values ('${other}', '${rae.id}')`, 'given a dealer'); await moves(rae, `update portal.dealer_accounts set rep_id = '${rio.id}' where company_id = '${other}'`, 'dealer reassigned');
  const saved = await must(rpc(ana.token, 'save_board', {p_company: company, p_project: null, p_name: 'P', p_items: [{id: 'truly', qty: 1, note: ''}], p_expected_version: null, p_save_key: randomUUID()})), request = await must(rpc(ana.token, 'submit_quote_request', {p_project: saved.project_id, p_expected_version: 1, p_message: '', p_key: randomUUID()})).then(r => r.id || r.request_id || r);
  const hers = await mark(ana, request); await moves(rae, `update portal.opportunities set assigned_to = '${rio.id}', stage = 'assigned' where request_id = '${request}'`, 'someone else took it', request); assert.equal(await mark(ana, request), hers, 'a client learns nothing about who has it');
  await moves(rae, `delete from portal.staff_roles where user_id = '${rae.id}'`, 'role removed');
  sql(`delete from auth.sessions where user_id = '${ana.id}'`); assert.equal(await mark(ana), null, 'the session ended'); assert.ok((await rpc(null, 'access_mark', {p_record: null})).status >= 400, 'nobody signed in');
});
