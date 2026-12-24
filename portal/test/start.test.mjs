// The public "Start a Project" form: what it accepts, and what someone without an account can and can't do with it.
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {after, test} from 'node:test';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {readStart} from '../server/start.mjs';

const run = randomBytes(3).toString('hex'), good = {space: 'Healthcare', goal0: '1', name: 'Pat Visitor', email: 'pat@clinic.test', key: randomUUID()};
const send = over => ({p_name: 'Healthcare for ' + run, p_company_name: '', p_contact: 'Pat, pat@clinic.test', p_details: 'Space: Healthcare', p_key: randomUUID(), ...over});
// a project nobody takes would stay in every other suite's lists
after(() => sql(`delete from portal.deals where name = 'Healthcare for ${run}'`));

test('the form says what is missing and keeps what was typed', () => {
  for (const [bad, says] of [[{space: 'Moon base'}, /kind of space/], [{goal0: ''}, /goal/], [{name: ' '}, /name/], [{email: 'pat'}, /email/], [{email: 'a@b.test, c@d.test'}, /email/], [{phone: 'call me'}, /phone/], [{reach: 'Phone call'}, /phone number/]]) {
    const r = readStart({...good, ...bad}); assert.match(r.error, says); assert.equal(r.send, undefined); assert.equal(r.f.key, good.key);
  }
});
test('the answers become one readable inquiry', () => {
  const {send: s} = readStart({...good, company: 'Bay\nClinic', phone: '(408) 555-0100', reach: 'Phone call', message: 'Two floors.', board: '4 × Truly', include: '1'});
  assert.equal(s.p_name, 'Healthcare for Bay Clinic'); assert.equal(s.p_contact, 'Pat Visitor, pat@clinic.test, (408) 555-0100'); assert.match(s.p_details, /Reach them by: Phone call/); assert.match(s.p_details, /not verified\):\n4 × Truly/);
  assert.doesNotMatch(readStart({...good, board: '4 × Truly'}).send.p_details, /Truly/);
  const long = readStart({...good, name: 'n'.repeat(500), company: 'c'.repeat(500), email: 'a'.repeat(100) + '@clinic.test', phone: '4'.repeat(40), message: 'm'.repeat(9000), board: 'b'.repeat(9000), include: '1'}).send;
  assert.ok(long.p_name.length <= 160 && long.p_contact.length <= 300 && long.p_details.length <= 4000);
});
test('a visitor can leave a project once, and read nothing', async () => {
  const p = send(), n = await must(rpc(null, 'start_project', p)); assert.ok(n > 3000); assert.equal(await must(rpc(null, 'start_project', p)), n);
  for (const bad of [{p_key: null}, {p_name: ' '}, {p_contact: ''}, {p_details: ''}, {p_details: 'x'.repeat(4001)}]) assert.equal((await rpc(null, 'start_project', send(bad))).status, 422);
  assert.ok([401, 403].includes((await rest(null, 'deals')).status)); assert.ok([401, 403, 404].includes((await rpc(null, 'add_deal', {})).status));
  const [rep, client] = await Promise.all(['rep', 'client'].map(w => createPerson({email: `${w}.${run}@start.test`, password: randomBytes(12).toString('hex'), name: w}))); const staff = await enrolMfa(rep); sql(`insert into portal.staff_roles (user_id, role) values ('${staff.id}', 'rep')`);
  const [d] = await must(rest(staff.token, `deals?number=eq.${n}`)); assert.equal(d.source, 'website'); assert.equal(d.owner_id, null); assert.equal(d.replied_at, null); assert.equal((await must(rest(client.token, 'deals'))).length, 0);
  await must(rpc(staff.token, 'claim_deal', {p_deal: d.id})); assert.equal((await must(rest(staff.token, `deals?number=eq.${n}`)))[0].owner_id, staff.id);
});
test('a flood stops at thirty an hour', async () => {
  const mark = 'flood ' + run;
  try {
    sql(`insert into portal.deals (name, contact, source, details, request_key) select '${mark}', 'x', 'website', 'x', gen_random_uuid() from generate_series(1, 30)`);
    const r = await rpc(null, 'start_project', send()); assert.equal(r.status, 429);
  } finally { sql(`delete from portal.deals where name = '${mark}'`); }
});
