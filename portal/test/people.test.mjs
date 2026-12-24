// "Find people": what is sent, what comes back, what it costs, and what happens when it goes wrong. No real database is called.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MAX_PEOPLE, mayRepeat, namesFor, peopleFinder, person, queries, searchKey} from '../server/people.mjs';
import {firmLookup} from '../server/firm-lookup.mjs';
import {findPeople, lead} from '../server/lead-views.mjs';
import {searches} from '../server/linkedin.mjs';
import {validateHosted} from '../server/config.mjs';
import {catalogue} from '../server/catalogue.mjs';
import {fileURLToPath} from 'node:url';

const cat = catalogue(fileURLToPath(new URL('../../', import.meta.url)));
const KEY = 'k'.repeat(40), l = {id: '11111111-1111-4111-8111-111111111111', kind: 'project', org: '', address: '1 Test Way', city: 'San Jose', sector: 'office', what: 'Work.', team: [{role: 'Architect', firm: 'EXAMPLE STUDIO ARCH'}], record: true, signalDate: '2026-12-15', foundOn: '2026-12-22', sources: []};
const g = searches(l)[0], row = {full_name: 'dana <b>o\'example', job_title: 'director of interiors', job_company_name: 'example studio', linkedin_url: 'linkedin.com/in/dana-example', location_name: true, job_last_verified: '2026-10-02'};
const reply = (status, body, headers) => new Response(JSON.stringify(body), {status, headers});
const answers = (t, ...list) => { const sent = []; t.mock.method(globalThis, 'fetch', async (url, o) => { sent.push({url, headers: o.headers, body: JSON.parse(o.body)}); const next = list[Math.min(sent.length, list.length) - 1]; if (next instanceof Error) throw next; return next(); }); return sent; };

test('only the company and job titles are sent, to one address, for a handful of people', async t => {
  const sent = answers(t, () => reply(200, {data: [row]}, {'x-totallimit-remaining': '95'})), r = await peopleFinder(KEY).find(g), text = JSON.stringify(sent[0].body);
  assert.equal(sent.length, 1); assert.equal(sent[0].url, 'https://api.peopledatalabs.com/v5/person/search'); assert.equal(sent[0].headers['x-api-key'], KEY); assert.equal(sent[0].body.size, MAX_PEOPLE); assert.ok(Array.isArray(sent[0].body.query.query.bool.must)); // nested, as their examples show
 
  assert.match(text, /"example studio"/); assert.doesNotMatch(text, /1 Test Way|San Jose|k{40}/); assert.doesNotMatch(sent[0].body.data_include, /email|phone|address/);
  assert.equal(r.left, 95); assert.deepEqual(r.people, [{name: 'Dana <b>O\'Example', title: 'Director of Interiors', firm: 'Example Studio', place: '', url: 'https://www.linkedin.com/in/dana-example', checked: '2026-10-02'}]);
});
test('no match looks wider, then stops', async t => {
  const sent = answers(t, () => reply(404, {error: {}})), r = await peopleFinder(KEY).find(g); assert.deepEqual(r.people, []);
  assert.equal(sent.length, 3); assert.match(JSON.stringify(sent[1].body), /"prefix":\{"job_company_name":"example studio "/); assert.doesNotMatch(JSON.stringify(sent[2].body), /california/); assert.match(JSON.stringify(sent[2].body), /united states/);
});
test('two presses at once share one search; a kept list is repeated only after a month, or when it was empty', async t => {
  const sent = answers(t, () => reply(200, {data: [row]})), f = peopleFinder(KEY), day = n => new Date(Date.now() - n * 864e5).toISOString();
  await Promise.all([f.find(g), f.find(g)]); assert.equal(sent.length, 1);
  assert.deepEqual([[[1], 1], [[1], 31], [[], 0]].map(([people, n]) => mayRepeat({people, ran_at: day(n)})), [false, true, true]);
  assert.equal(searchKey(g), searchKey({...g, firm: 'Example Studio, Inc'})); assert.notEqual(searchKey(g), searchKey({...g, titles: []})); assert.match(searchKey(g), /^[0-9a-f]{64}$/);
});
test('a bad key, used-up credits and an outage say so, and are not remembered', async t => {
  t.mock.method(console, 'error', () => {});
  answers(t, () => reply(401, {}), () => reply(402, {}), () => reply(429, {}), new Error('down'), () => new Response('<html>'), () => reply(200, {data: [row]})); const f = peopleFinder(KEY);
  for (const why of [/CAL_PDL_KEY/, /used up/, /Wait a minute/, /did not answer/, /did not answer/]) await assert.rejects(f.find(g), e => e.status === 502 && why.test(e.message) && !e.message.includes(KEY));
  assert.equal((await f.find(g)).people.length, 1);
});
test('titles match in any order, and every search asks for a LinkedIn link', () => {
  const q = queries('Example Inc', ['Facilities Director', 'Head of Real Estate']);
  for (const x of q) assert.match(JSON.stringify(x), /"exists":\{"field":"linkedin_url"\}/);
  assert.deepEqual(q[0].query.bool.must.at(-1).bool.should[0].bool.must.map(m => m.match['job_title.text']), ['facilities facility', 'director']); assert.doesNotMatch(JSON.stringify(q), /"of"/);
  assert.match(JSON.stringify(queries('Example', ['Office Manager'])[0]), /"match_phrase":\{"job_title.text":"office manager"\}/);
});
test('a company is asked for the ways it may be written', () => {
  assert.ok(namesFor('Example Semi-Conductor Corp').exact.includes('example semiconductor')); assert.ok(namesFor('E X Builders Inc').exact.includes('exbuilders'));
  assert.deepEqual(['Example Architects', 'Example Bank', 'Example R&D', 'Example Builders'].map(f => namesFor(f).base), ['example', 'example', 'example', '']);
  assert.equal(queries('Example Architects', ['Interior Designer']).length, 4);
});
test('without a key the button explains the set-up and nothing is asked', async t => {
  const sent = answers(t, () => reply(200, {})), f = peopleFinder(''); assert.equal(f.on, false); await assert.rejects(f.find(g), /not switched on/); assert.equal(sent.length, 0);
  const page = String(findPeople({l, g, n: 0, on: false, found: null, people: []})); assert.match(page, /CAL_PDL_KEY/); assert.doesNotMatch(page, /<form/);
  assert.match(String(lead({l, find: false, cat})), /\/find\?c=0/);
});
test('a lead shows what was already found instead of paying again', () => {
  const page = n => String(lead({l, cat, find: true, looked: new Map([[searchKey(g), n]])})); assert.match(page(3), /See 3 people found/); assert.doesNotMatch(page(3), /data-search/); assert.match(page(0), /Nobody found last time/);
  assert.match(String(lead({l, cat, find: true})), /data-search/);
});
test('results are escaped, link to the profile, and can be saved once', () => {
  const p = person(row), found = {ran_at: '2026-12-21T18:00:00Z', people: [p, person({...row, full_name: 'no link', linkedin_url: true})]}, at = {l, g, n: 0, on: true, found, left: 95};
  const page = String(findPeople({...at, people: []})); assert.doesNotMatch(page, /Dana <b>|undefined/); assert.match(page, /href="https:\/\/www\.linkedin\.com\/in\/dana-example"/); assert.equal(page.match(/<form/g).length, 1); assert.match(page, /Find on LinkedIn/); assert.match(page, /Credits left: 95/);
  assert.doesNotMatch(String(findPeople({...at, people: [{url: p.url}]})), /<form/);
});
test('the key is optional, and an unusable one leaves the feature off', () => {
  const env = {CAL_PORTAL_ORIGIN: 'https://portal.example', CAL_SUPABASE_REF: 'a'.repeat(20), CAL_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_' + 'x'.repeat(30), CAL_COOKIE_KEY: 'c'.repeat(40), CAL_INSTANCE_ID: 'd'.repeat(40), PORT: '1'};
  for (const [given, kept] of [[undefined, ''], [` ${KEY}\n`, KEY], ['two words of a key here', ''], ['short', '']]) assert.equal(validateHosted({...env, CAL_PDL_KEY: given}).peopleKey, kept);
});
test('the weekly lookup takes the busiest firms nobody looked up, inside its allowance, and never fails a page', async t => {
  t.mock.method(console, 'error', () => {});
  const on = (n, firm) => ({...l, id: `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`, signalDate: '2026-12-15', team: [{role: 'Architect', firm}]}), rows = [on(1, 'Quiet Studio'), on(2, 'Busy Studio'), on(3, 'Busy Studio'), on(4, 'Known Studio'), on(5, 'Known Studio'), on(6, 'Known Studio')];
  const known = searchKey(searches(rows[3])[0]), ctx = {token: 't', staff: ['rep']}, make = (allowance, find) => { const calls = [], asked = []; let clock = Date.parse('2026-12-23');
    const api = {rpc: async (_, fn, b) => { calls.push([fn, b?.p_firm]); return fn === 'start_firm_lookup' ? allowance : null; }, get: async () => [{key: known, people: []}]};
    return {calls, asked, tick: ms => { clock += ms; }, go: firmLookup({api, rowsOf: async () => rows, pause: 0, now: () => clock, finder: {on: true, find: async (g, size) => { asked.push([g.firm, size]); return find(g, size); }}})}; };
  const some = (g, size) => ({left: 50, people: Array(size).fill(person(row))});
  const a = make(7, some); assert.equal(await a.go(ctx), 2); assert.deepEqual(a.asked, [['Busy Studio', 5], ['Quiet Studio', 2]]); assert.deepEqual(a.calls.map(c => c[0]), ['start_firm_lookup', 'save_firm_people', 'save_firm_people', 'finish_firm_lookup']);
  assert.equal(a.go(ctx), null); a.tick(11 * 60000); assert.ok(a.go(ctx)); // asked at most every ten minutes
  const b = make(5, some); await b.go(ctx); assert.deepEqual(b.asked, [['Busy Studio', 5]]);
  const none = make(0, some); await none.go(ctx); assert.deepEqual(none.asked, []);
  const down = make(20, () => { throw new Error('down'); }); assert.equal(await down.go(ctx), null); assert.ok(!down.calls.some(c => c[0] === 'finish_firm_lookup'));
  let no = 1; const busy = make(5, (g, size) => { if (no-- > 0) throw Object.assign(new Error('busy'), {busy: true}); return some(g, size); }); assert.equal(await busy.go(ctx), 1); assert.equal(busy.asked.length, 2); // over the limit: waits and asks again
  const stuck = make(5, () => { throw Object.assign(new Error('busy'), {busy: true}); }); assert.equal(await stuck.go(ctx), null); assert.equal(stuck.asked.length, 4);
  const other = make(20, some); assert.equal(other.go({token: 't', staff: ['executive']}), null); assert.deepEqual(other.calls, []);
});
