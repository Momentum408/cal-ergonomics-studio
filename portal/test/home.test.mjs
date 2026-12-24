// What each dashboard asks for next, worked out from records alone. No stack needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as h from '../server/home.mjs';
import {how} from '../server/how.mjs';
import * as v from '../server/views.mjs';
import * as x from './fixtures-preview.mjs';
import {catalogue} from '../server/catalogue.mjs';
import {fileURLToPath} from 'node:url';

const {homes, now, request, answerable, approved} = x, titles = list => list.map(a => a.title), ms = (n, unit = 36e5) => new Date(now - n * unit).toISOString();
const client = (over = {}) => titles(h.clientNext({...homes.client, ...over}));

test('a client is asked to answer, then never again for the same revision', () => {
  assert.ok(client().includes('Answer the proposal for “Clinic refresh, level 2”'));
  assert.ok(!client({requests: [approved]}).some(t => /proposal/.test(t)));
  assert.ok(client({now: Date.parse('2026-12-28T18:00:00Z')}).some(t => /has expired/.test(t)));
});
test('a rep’s message shows until it is opened, and shows again when a newer one arrives', () => {
  const r = {...answerable, request_updates: answerable.request_updates.slice(0, 1)}, id = r.id, read = at => client({requests: [r], seen: new Map([[id, at]])}).some(t => /Rae Rep wrote/.test(t));
  assert.ok(client({requests: [r]}).some(t => /Rae Rep wrote/.test(t))); assert.equal(read('2026-12-21T00:00:00Z'), false); assert.equal(read('2026-12-01T00:00:00Z'), true);
  assert.ok(!client().some(t => /wrote/.test(t)), 'your own company wrote last');
});
test('the client sees approval and the order as the status, never a stale “Proposal ready”', () => {
  const page = r => String(v.request({company: homes.client.company, r, cat: catalogue(fileURLToPath(new URL('../../', import.meta.url))), rep: 'Rae Rep'})), head = r => page(r).split('class="track"')[0], track = r => page(r).split('class="track"')[1].split('</ol>')[0];
  assert.match(head(answerable), /Proposal ready/);
  assert.match(head(approved), /Approved, order not placed yet/); assert.doesNotMatch(page(approved), /Proposal ready/);
  assert.match(head(x.ordered), /Order placed/); assert.match(track(x.ordered), /aria-current="step">Order placed/); assert.doesNotMatch(page(x.ordered), /Proposal ready/);
  assert.match(head({...approved, status: 'closed'}), /Closed/, 'closed without an order');
});
test('a proposal closed without an answer is not shown as waiting for one', () => {
  const page = r => String(h.company({...homes.client, requests: [r], next: [], cat: catalogue(fileURLToPath(new URL('../../', import.meta.url)))}));
  assert.match(page(answerable), /Waiting for your answer/); assert.match(page(answerable), /Review and answer/);
  assert.doesNotMatch(page({...answerable, status: 'closed'}), /Waiting for your answer|Review and answer/);
});
test('a project is not nagged about once it is with Cal, because the request follows it', () => {
  const p = homes.client.projects[1], one = version => client({projects: [{...p, version}]});
  for (const v of [3, 4]) assert.ok(!one(v).some(t => /quote|model|changed/.test(t)));
});
test('a rep sees the queue and their own work, never a colleague’s', () => {
  const list = h.repNext(homes.rep), all = titles(list).join('\n');
  for (const t of ['Take request 1044', 'Take request 1045', 'Prepare a proposal for request 1043', 'Place the order for request 1041', 'Revise the proposal for request 1040', 'Follow up on request 1042', 'Reply to Ana North', 'Take samples 5015', 'Answer dealer quote 7012', 'Correct the prices']) assert.match(all, new RegExp(t));
  const other = titles(h.repNext({...homes.rep, me: 'someone else', design: [], dealerQuotes: [], returned: []})); assert.ok(other.every(t => /^Take request/.test(t)), 'only what is free to take');
  assert.doesNotMatch(all, /1039/, 'closed work asks for nothing');
});
test('returned prices stop asking once a newer schedule exists', () => {
  const s = (id, status) => ({id, status, company_id: 'a', quote_id: null}); assert.equal(h.stillReturned([s(1, 'declined'), s(0, 'active')]).length, 1); assert.equal(h.stillReturned([s(2, 'draft'), s(1, 'declined')]).length, 0);
});
test('timings are medians of real records, and empty accounts show no number', () => {
  const r = (claimed, sent) => ({...request, submitted_at: ms(100), opportunities: {...request.opportunities, first_claimed_at: claimed && ms(100 - claimed)}, proposals: sent ? [{...request.proposals[0], sent_at: ms(100 - sent)}] : []});
  assert.deepEqual(h.pace([r(1, 10), r(3), r(20, 30), r(null)]), {claim: {n: 3, text: '3 hours'}, proposal: {n: 2, text: '20 hours'}}); assert.deepEqual(h.pace([]).claim, {n: 0, text: null});
});
test('the same configuration in two projects is one card with the units added', () => {
  const c = h.savedConfigs(homes.client.projects); assert.deepEqual(c.map(i => [i.spec.split(' ')[0], i.qty, i.projects.length]), [['OM5-AS', 8, 2], ['OM5-AN', 32, 2]]);
});
test('an export cannot run a formula, and quotes what needs quoting', () => {
  const out = v.csv([['=HYPERLINK("x")', 'a,b', -5, '@me', null]]); assert.equal(out, '\ufeff"\'=HYPERLINK(""x"")","a,b",-5,\'@me,\r\n');
});
test('every name and message on a home page is escaped', () => {
  const bad = '<img src=x onerror=alert(1)>', next = h.clientNext({...homes.client, requests: [{...answerable, project_name: bad, request_updates: [{author_name: bad, body: bad, from_staff: true, created_at: ms(1)}]}]});
  assert.doesNotMatch(String(h.nextList(next, {none: ''})), /<img/);
});
test('an answered proposal is no longer counted as outstanding', () => {
  const cat = {product: () => ({maker: 'Example'})}, r = v.report([answerable, approved], cat, new Map(), now); assert.deepEqual([r.outstanding.count, r.outstanding.sum], [1, 14758]);
});

test('“How it works” tells each account only about its own part', () => {
  const co = kind => ({companies: [{id: 'c1', name: 'One', kind}], staff: []}), of = ctx => String(how({ctx}));
  for (const kind of ['client', 'design', 'dealer']) { const s = of(co(kind)); assert.doesNotMatch(s, /\/portal\/(team|executive|admin)|Leads|Internal|private notes that/); assert.match(s, /Order placed/); }
  assert.doesNotMatch(of(co('client')), /Authorized prices|Spec boards/); assert.match(of(co('dealer')), /\/portal\/c\/c1\/prices/);
  const admin = of({companies: [], staff: ['admin']}); assert.doesNotMatch(admin, /\/portal\/(team|executive)|Proposal sent/); assert.match(admin, /two-step sign-in first/);
  const both = of({companies: co('design').companies, staff: ['rep']}); assert.match(both, /Cal Ergonomics · CE Team/); assert.match(both, /One · Architect/);
  assert.match(of({companies: [], staff: []}), /Add a company/);
});

test('unsafe products nobody has answered stay on top, and more than two take one line', () => {
  const claim = n => ({id: 'c' + n, number: n, kind: 'claim', status: 'requested', unsafe: true, due_on: null, created_at: '2026-12-20T18:00:00Z', company_name: 'C', service_events: [], service_work: {assigned_to: null}});
  const list = n => h.serviceNext({base: '/portal/team', rows: Array.from({length: n}, (_, i) => claim(i + 1)), seen: new Map(), staff: true, me: 'me', now: Date.parse('2026-12-22T18:00:00Z')});
  assert.equal(list(2).length, 2); assert.deepEqual(list(9).map(x => [x.title, x.tone, !!x.free]), [['Answer 9 unsafe products', 0, false]]);
});
