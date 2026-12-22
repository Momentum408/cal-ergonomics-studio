// The Leads section's data, attacked directly with real tokens: only a rep with two-step sign-in reads it, nobody changes it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';

test('only a rep reads leads, and no one can change them from outside', async () => {
  const run = randomBytes(4).toString('hex'), id = randomUUID(), person = who => createPerson({email: `${who}.${run}@leads.test`, password: randomBytes(12).toString('hex'), name: who});
  const [client, plainRep, ...rest2] = await Promise.all(['client', 'plain', 'rep', 'exec'].map(person)), [rep, exec] = await Promise.all(rest2.map(enrolMfa));
  sql(`insert into portal.staff_roles (user_id, role) values ('${plainRep.id}', 'rep'), ('${rep.id}', 'rep'), ('${exec.id}', 'executive'); insert into portal.leads values ('${id}', '{"org": "Example"}', current_date)`);
  try {
    const read = async p => (await must(rest(p.token, `leads?id=eq.${id}`))).length;
    assert.deepEqual(await Promise.all([client, plainRep, exec, rep].map(read)), [0, 0, 0, 1]);
    for (const [method, body] of [['DELETE'], ['PATCH', {found_on: '2020-01-01'}], ['POST', {id: randomUUID(), lead: {}, found_on: '2020-01-01'}]]) assert.equal((await rest(rep.token, method === 'POST' ? 'leads' : `leads?id=eq.${id}`, {method, body})).status, 403, method);
  } finally { sql(`delete from portal.leads where id = '${id}'`); }
});
