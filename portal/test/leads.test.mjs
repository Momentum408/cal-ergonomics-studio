// The Leads section's data, attacked directly with real tokens: only a rep with two-step sign-in reads it, nobody changes it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {score} from '../../leads/lib/score.mjs';
import {summary} from '../server/lead-summary.mjs';
import {findLeads} from '../server/lead-search.mjs';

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

const NOW = Date.parse('2026-12-23T20:00:00Z');
const permit = (n, more) => ({kind: 'project', address: `${n} Test Way`, city: 'San Francisco', sector: 'office', what: 'Office work.', signalDate: '2026-12-20', record: true, key: `permit:test:${n}`, sources: [{url: 'https://city.test/a'}], team: [{role: 'Architect', firm: 'Example Studio'}], ...more});
const city = (...leads) => async () => ({read: 10, leads});
test('a search returns only what is new or changed, brings known contacts along, and names a city that fails', async () => {
  const cities = {sf: city(permit(1), permit(2)), sj: city()}, first = (await findLeads([], {cities, now: NOW})).changed;
  assert.equal(first.length, 2);
  first[0].contacts = [{role: 'Architect', firm: 'Example Studio', name: 'Sam', title: '', phone: '', email: '', url: 'https://studio.test/', confirm: false, checkedOn: '2026-12-20'}];
  const again = await findLeads(first, {now: NOW + 864e5, cities: {sf: city(permit(1), permit(2, {value: 900000}), permit(3)), sj: async () => { throw new Error('down'); }}});
  assert.deepEqual(again.changed.map(l => [l.address, l.foundOn, l.contacts?.[0].name]), [['2 Test Way', '2026-12-23', undefined], ['3 Test Way', '2026-12-24', 'Sam']]); assert.deepEqual(again.failed, ['San José']);
  const alias = [{...first[0], team: [{role: 'Contractor', firm: 'E X Makers Inc'}], contacts: [{...first[0].contacts[0], role: 'Contractor', firm: 'EXMakers West'}]}];
  assert.equal((await findLeads(alias, {now: NOW, cities: {sf: city(permit(4, {team: [{role: 'Contractor', firm: 'E X Makers Inc'}]})), sj: city()}})).changed[0].contacts[0].name, 'Sam'); // the permit's spelling
  assert.deepEqual((await findLeads(first, {now: NOW, wait: 20, cities: {sf: () => new Promise(() => {}), sj: async () => ({read: 0, leads: []})}})), {changed: [], failed: ['San Francisco', 'San José']});
});
test('only a rep saves a search: it adds and refreshes, refuses bad links, and cannot be repeated at once', async () => {
  const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@search.test`, password: randomBytes(12).toString('hex'), name: who});
  const [client, plainRep, late] = await Promise.all(['client', 'plain', 'rep'].map(person)), rep = await enrolMfa(late);
  sql(`insert into portal.staff_roles (user_id, role) values ('${plainRep.id}', 'rep'), ('${rep.id}', 'rep'); delete from portal.lead_searches`);
  const [lead] = (await findLeads([], {now: NOW, cities: {sf: city(permit(run)), sj: city()}})).changed, save = (p, leads, failed = []) => rpc(p?.token, 'save_found_leads', {p_leads: leads, p_failed: failed});
  try {
    for (const p of [client, plainRep, null]) assert.ok((await save(p, [lead])).status >= 400);
    for (const bad of [{...lead, sources: []}, {...lead, sources: [{url: 'javascript:alert(1)'}]}, {...lead, contacts: [{url: 'http://x.test'}]}, {...lead, id: 'x'}, 'text']) assert.equal((await save(rep, [bad])).status, 422);
    assert.ok((await save(rep, [lead], ['San José'])).status < 300); assert.equal((await save(rep, [lead])).status, 409);
    sql(`update portal.lead_searches set ran_at = now() - interval '5 minutes'`); assert.ok((await save(rep, [{...lead, value: 5}])).status < 300);
    assert.deepEqual((await must(rest(rep.token, 'lead_searches?select=added,updated,failed&order=ran_at'))), [{added: [lead.id], updated: 0, failed: ['San José']}, {added: [], updated: 1, failed: []}]);
    assert.equal((await must(rest(rep.token, `leads?id=eq.${lead.id}`)))[0].lead.value, 5); assert.deepEqual(await must(rest(client.token, 'lead_searches?select=id')), []);
  } finally { sql(`delete from portal.leads where id = '${lead.id}'; delete from portal.lead_searches`); }
});

test('only a rep saves, reads and removes people on a lead, and only with a LinkedIn profile link', async () => {
  const run = randomBytes(4).toString('hex'), id = randomUUID(), person = who => createPerson({email: `${who}.${run}@people.test`, password: randomBytes(12).toString('hex'), name: who});
  const [client, plainRep, late] = await Promise.all(['client', 'plain', 'rep'].map(person)), rep = await enrolMfa(late), url = 'https://www.linkedin.com/in/dana-example';
  sql(`insert into portal.staff_roles (user_id, role) values ('${plainRep.id}', 'rep'), ('${rep.id}', 'rep'); insert into portal.leads values ('${id}', '{"org": "Example"}', current_date)`);
  const save = (p, more) => rpc(p?.token, 'save_lead_person', {p_lead: id, p_name: 'Dana Example', p_title: 'Designer', p_firm: 'Example Studio', p_url: url, ...more}), read = p => must(rest(p.token, `lead_people?lead_id=eq.${id}&select=id,title,url`));
  try {
    for (const p of [client, plainRep, null]) assert.ok((await save(p)).status >= 400);
    for (const bad of [{p_url: 'https://evil.test/in/x'}, {p_url: 'javascript:alert(1)'}, {p_name: ' '}, {p_lead: randomUUID()}]) assert.ok((await save(rep, bad)).status >= 400, JSON.stringify(bad));
    await save(rep); await save(rep, {p_title: 'Principal'}); const [one, ...none] = await read(rep); assert.deepEqual([one.title, none.length], ['Principal', 0]);
    assert.deepEqual(await Promise.all([client, plainRep].map(read)), [[], []]); assert.ok((await rpc(client.token, 'remove_lead_person', {p_id: one.id})).status >= 400);
    assert.equal((await rest(rep.token, `lead_people?id=eq.${one.id}`, {method: 'DELETE'})).status, 403); await rpc(rep.token, 'remove_lead_person', {p_id: one.id}); assert.deepEqual(await read(rep), []);
  } finally { sql(`delete from portal.leads where id = '${id}'`); }
});

test('only a rep keeps and reads a people search, five people at most, with LinkedIn links or none', async () => {
  const run = randomBytes(4).toString('hex'), key = randomBytes(32).toString('hex'), person = who => createPerson({email: `${who}.${run}@finds.test`, password: randomBytes(12).toString('hex'), name: who});
  const [client, plainRep, late] = await Promise.all(['client', 'plain', 'rep'].map(person)), rep = await enrolMfa(late), dana = {name: 'Dana Example', title: 'Designer', firm: 'Example Studio', place: '', url: 'https://www.linkedin.com/in/dana-example', checked: ''};
  sql(`insert into portal.staff_roles (user_id, role) values ('${plainRep.id}', 'rep'), ('${rep.id}', 'rep')`);
  const save = (p, people, more) => rpc(p?.token, 'save_people_search', {p_key: key, p_firm: 'Example Studio', p_people: people, p_left: 90, ...more}), read = p => must(rest(p.token, `people_searches?key=eq.${key}&select=people,credits_left`));
  try {
    for (const p of [client, plainRep, null]) assert.ok((await save(p, [dana])).status >= 400);
    for (const bad of ['text', {}, null, ['x'], [{...dana, url: 'javascript:alert(1)'}], [{...dana, url: null}], [{...dana, name: ''}], Array(6).fill(dana)]) assert.equal((await save(rep, bad)).status, 422, JSON.stringify(bad));
    assert.ok((await save(rep, [dana], {p_key: 'x'})).status >= 400);
    for (const people of [[], [dana, {...dana, url: ''}]]) assert.ok((await save(rep, people, {p_left: null})).status < 300); // searching again replaces the list
    const [kept] = await read(rep); assert.deepEqual([kept.people.length, kept.credits_left], [2, null]); assert.deepEqual(await Promise.all([client, plainRep].map(read)), [[], []]);
    assert.equal((await rest(rep.token, `people_searches?key=eq.${key}`, {method: 'DELETE'})).status, 403);
  } finally { sql(`delete from portal.people_searches where key = '${key}'`); }
});

test('the weekly lookup runs once a week, one at a time, and stops at its caps', async () => {
  const run = randomBytes(4).toString('hex'), person = who => createPerson({email: `${who}.${run}@lookup.test`, password: randomBytes(12).toString('hex'), name: who});
  const [client, late] = await Promise.all(['client', 'rep'].map(person)), rep = await enrolMfa(late), dana = {name: 'Dana Example', url: ''}; sql(`insert into portal.staff_roles (user_id, role) values ('${rep.id}', 'rep')`);
  const clear = `delete from portal_private.firm_lookups; delete from portal.people_credits; delete from portal.people_searches where firm = 'Lookup ${run}'; update portal_private.lookup_settings set monthly_cap = 80, weekly_cap = 20`;
  const start = async () => must(rpc(rep.token, 'start_firm_lookup')), again = () => sql(`delete from portal_private.firm_lookups`), use = n => sql(`insert into portal.people_credits (firm, credits, automatic) values ('x', ${n}, true)`), args = {p_key: randomBytes(32).toString('hex'), p_firm: `Lookup ${run}`, p_people: [dana, dana], p_left: 9};
  try {
    sql(clear); for (const [fn, a] of [['start_firm_lookup'], ['finish_firm_lookup'], ['lookup_usage'], ['save_firm_people', args]]) for (const p of [client, null]) assert.ok((await rpc(p?.token, fn, a)).status >= 400, fn);
    assert.deepEqual((await Promise.all([start(), start()])).sort(), [0, 20]); assert.equal((await must(rpc(rep.token, 'lookup_usage'))).running, true);
    sql(`update portal_private.firm_lookups set started_at = now() - interval '11 minutes'`); assert.equal(await start(), 20); // picked up again after stopping half way
    await rpc(rep.token, 'finish_firm_lookup'); sql(`update portal_private.firm_lookups set started_at = now() - interval '1 day'`); assert.equal(await start(), 0);
    await rpc(rep.token, 'save_firm_people', args); await rpc(rep.token, 'save_people_search', args); const {automatic, by_hand, cap} = await must(rpc(rep.token, 'lookup_usage')); assert.deepEqual([automatic, by_hand, cap], [2, 2, 80]);
    again(); assert.equal(await start(), 18); again(); sql(`update portal_private.lookup_settings set monthly_cap = 5`); assert.equal(await start(), 3); again(); use(3); assert.equal(await start(), 0);
    assert.deepEqual(await must(rest(client.token, 'people_credits?select=id')), []); assert.equal((await rest(rep.token, 'people_credits?firm=eq.x', {method: 'DELETE'})).status, 403);
  } finally { sql(clear); }
});

test('the summary puts strong, open leads under pursue and names what holds the others back', () => {
  const now = Date.parse('2026-12-23'), one = more => { const l = {id: more.id, kind: 'project', org: 'Example Co', address: '1 Example St', city: 'San Jose', sector: 'office', what: '', team: [], contacts: [], sqft: 40000, value: null, signalDate: '2026-12-15', foundOn: '2026-12-01', ...more}; return {...l, s: score(l, now)}; };
  const phone = {firm: 'Example Co', role: 'Tenant', name: '', phone: '408 555 0100', url: 'https://example.com', checkedOn: '2026-12-20'};
  const rows = [one({id: 'known', contacts: [phone]}), one({id: 'new', foundOn: '2026-12-22'}), one({id: 'taken'}), one({id: 'warned', caution: 'Ask first.'}), one({id: 'nobody', org: ''}), one({id: 'late', signalDate: '2026-08-01'}), one({id: 'weak', sector: 'other', sqft: 100, city: 'Reno'}), {id: 'studio', kind: 'designer', s: null}];
  const s = summary(rows, {now, taken: new Set(['taken'])}), ids = k => s[k].map(x => x.l.id);
  assert.deepEqual(ids('pursue'), ['new', 'known']); assert.equal(s.pursue[1].way.text, 'Call Example Co'); assert.match(s.pursue[0].way.href, /new\/find\?c=0$/);
  assert.deepEqual(ids('consider'), ['warned', 'nobody', 'late']); assert.equal(s.consider[0].doubts[0], 'Ask first.'); assert.match(s.consider[1].doubts[0], /nobody to call/); assert.equal(s.consider[1].way, null); assert.match(s.consider[2].doubts[0], /^Three to six months/);
  const many = summary(['a', 'b', 'c', 'd', 'e', 'f'].map((id, i) => one({id, sector: i === 5 ? 'lab' : 'office'})), {now}); assert.deepEqual(many.pursue.map(x => x.l.id), ['a', 'b', 'c', 'f', 'd']); assert.equal(many.more.pursue, 1);
});
