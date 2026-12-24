// Access log, System health and agent rules: what is counted, what is never kept, and who may read or change what.
import {before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes, randomUUID} from 'node:crypto';
import {cfg, createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {health, codeOf, placeOf} from '../server/health.mjs';
import {didWhat, placeName, visited} from '../server/access.mjs';
import {summary} from '../server/system.mjs';

const ID = '11111111-1111-4111-8111-111111111111', refused = r => assert.ok([401, 403, 404].includes(r.status), String(r.status));
test('a health report keeps no id, no question mark part and no error text', async () => {
  assert.equal(placeOf(`/portal/team/r/${ID}?q=Dana`), '/portal/team/r/ID'); assert.equal(placeOf('/portal/website/photo/' + 'a'.repeat(64) + '.webp'), '/portal/website/photo/ID.webp');
  const e = Object.assign(new Error('Key (email)=(dana@secret.test) already exists'), {code: '23505'}); assert.doesNotMatch(codeOf(e), /dana|secret|Key/); assert.match(codeOf(e), /^23505/);
  const sent = []; let down = true; const w = health(async (p, x) => { if (down) throw new Error('down'); sent.push([p, x]); });
  w.page(`/portal/team/r/${ID}`, 20); w.page(`/portal/team/r/${randomUUID()}`, 1800, true); w.error('/portal/team', e); w.job('Find new leads'); w.job('Find new leads', 'stopped');
  await w.flush(); assert.equal(sent.length, 0); w.error('/portal/team', e); down = false; await w.flush(); // nothing is lost while the database is away
  const [[pages, events]] = sent; assert.deepEqual(pages, [{page: '/portal/team/r/ID', shown: 2, slow: 1, failed: 1, total: 1820, longest: 1800}]); assert.deepEqual(events.map(x => [x.kind, x.what.slice(0, 7), x.times]), [['error', '23505 a', 2], ['job', 'ok', 1], ['job', 'stopped', 1]]);
  await w.flush(); assert.equal(sent.length, 1);
});
test('the numbers add up, and a job that failed last is shown as failed', () => {
  const now = Date.parse('2026-12-22T18:00:00Z'), s = summary({now, pages: [{day: '2026-12-22', page: '/a', shown: 3, slow: 1, failed: 0, total_ms: 3000, longest_ms: 2000}, {day: '2026-12-21', page: '/a', shown: 1, slow: 0, failed: 1, total_ms: 10, longest_ms: 10}],
    events: [{day: '2026-12-22', kind: 'job', place: 'X', what: 'ok', times: 1, last_at: '2026-12-22T01:00:00Z'}, {day: '2026-12-22', kind: 'job', place: 'X', what: 'stopped', times: 1, last_at: '2026-12-22T02:00:00Z'}, {day: '2026-12-21', kind: 'error', place: '/a', what: 'E', times: 2, first_at: '2026-12-21T01:00:00Z', last_at: '2026-12-21T02:00:00Z'}, {day: '2026-12-22', kind: 'error', place: '/a', what: 'E', times: 1, first_at: '2026-12-22T01:00:00Z', last_at: '2026-12-22T02:00:00Z'}]});
  assert.deepEqual(s.today, {shown: 3, slow: 1, failed: 0, errors: 1}); assert.equal(s.errors[0].times, 3); assert.equal(s.errors[0].first, '2026-12-21T01:00:00Z'); assert.ok(s.jobs[0].bad > s.jobs[0].ok); assert.equal(s.slow[0].shown, 4);
});
test('pages and changes are told in words', () => {
  assert.deepEqual(visited(`/portal/team/r/${ID}/order.csv`), {p_page: '/portal/team/r/ID/order.csv', p_record: ID}); assert.equal(placeName('/portal/team/r/ID'), 'Client request'); assert.equal(placeName('/portal/team/inbox/new'), 'Inbox'); assert.equal(didWhat('proposal.sent'), 'Sent a proposal'); assert.equal(didWhat('deal.won'), 'Changed a pipeline project');
});

let rae, eli, ada, dev, ana;
before(async () => {
  const run = randomBytes(3).toString('hex'), make = w => createPerson({email: `${w}.${run}@watch.test`, password: randomBytes(12).toString('hex'), name: w});
  ana = await make('ana'); [rae, eli, ada, dev] = await Promise.all(['rae', 'eli', 'ada', 'dev'].map(async w => enrolMfa(await make(w))));
  sql(`insert into portal.staff_roles (user_id, role) values ('${rae.id}', 'rep'), ('${eli.id}', 'executive'), ('${ada.id}', 'admin')`);
});
test('an admin makes someone a developer, who sees system health and nothing else', async () => {
  await must(rpc(ada.token, 'grant_staff_role', {p_user: dev.id, p_role: 'developer'})); const c = await must(rpc(dev.token, 'system_checks')); assert.ok(c.size > 0 && c.latest); assert.equal(typeof c.two_step, 'boolean');
  for (const t of ['quote_requests', 'deals', 'leads', 'email_log', 'audit_log', 'access_log', 'companies', 'agent_rules', 'quote_memory', 'past_quotes', 'commission_rates', 'products']) assert.deepEqual(await must(rest(dev.token, t)), [], t);
  for (const p of [rae, eli, ada, ana]) { refused(await rpc(p.token, 'system_checks')); for (const t of ['system_pages', 'system_events']) assert.deepEqual(await must(rest(p.token, t)), []); }
});
test('only the server itself can report, and its report adds up', async () => {
  const page = '/test/' + randomBytes(4).toString('hex'), pages = [{page, shown: 2, slow: 0, failed: 1, total: 50, longest: 40}], events = [{kind: 'error', place: page, what: 'E', times: 2}];
  refused(await rpc(null, 'report_system', {p_instance: 'x'.repeat(40), p_pages: pages, p_events: events})); refused(await rpc(dev.token, 'report_system', {p_instance: cfg.instanceId, p_pages: pages, p_events: events}));
  for (let i = 0; i < 2; i++) await must(rpc(null, 'report_system', {p_instance: cfg.instanceId, p_pages: pages, p_events: events}));
  const [r] = await must(rest(dev.token, `system_pages?page=eq.${page}`)); assert.deepEqual([r.shown, r.failed, +r.total_ms, r.longest_ms], [4, 2, 100, 40]); assert.equal((await must(rest(dev.token, `system_events?place=eq.${page}`)))[0].times, 4);
});
test('opening a page is logged once in ten minutes, for the Cal team only, and only admins read it', async () => {
  for (let i = 0; i < 2; i++) await must(rpc(rae.token, 'log_access', {p_page: '/portal/team/inbox', p_record: null})); await must(rpc(ana.token, 'log_access', {p_page: '/portal/team/inbox', p_record: null}));
  assert.equal((await rpc(rae.token, 'log_access', {p_page: '/elsewhere?x=1', p_record: null})).status, 422); refused(await rpc(null, 'log_access', {p_page: '/portal/team', p_record: null}));
  const rows = await must(rest(ada.token, `access_log?actor_id=in.(${rae.id},${ana.id})`)); assert.deepEqual(rows.map(r => [r.actor_name, r.page]), [['rae', '/portal/team/inbox']]);
  for (const p of [rae, eli, dev, ana]) assert.deepEqual(await must(rest(p.token, 'access_log')), []);
  for (const q of ['delete from portal.access_log', "update portal.access_log set page = 'x'", 'truncate portal.access_log']) assert.throws(() => sql(q));
});
test('only an admin writes agent rules, never over a newer version, and every version stays', async () => {
  const [r] = await must(rest(ada.token, 'agent_rules?agent=eq.leads')), args = {p_agent: 'leads', p_version: r.version, p_allowed: !r.allowed, p_tone: 'warm', p_instructions: 'Be kind. ' + randomBytes(3).toString('hex'), p_avoid: '', p_day_limit: 5};
  for (const p of [rae, eli, dev, ana]) { refused(await rpc(p.token, 'save_agent_rules', args)); assert.deepEqual(await must(rest(p.token, 'agent_rules')), []); }
  for (const bad of [{p_instructions: ' '}, {p_tone: 'x'}, {p_day_limit: -1}, {p_allowed: null}, {p_instructions: 'x'.repeat(6001)}]) assert.equal((await rpc(ada.token, 'save_agent_rules', {...args, ...bad})).status, 422);
  await must(rpc(ada.token, 'save_agent_rules', args)); assert.equal((await rpc(ada.token, 'save_agent_rules', args)).status, 409);
  const kept = await must(rest(ada.token, 'agent_rule_versions?agent=eq.leads&order=version.desc')); assert.equal(kept[0].instructions, args.p_instructions); assert.ok(kept.some(v => v.version === r.version && v.instructions === r.instructions));
  await must(rpc(ada.token, 'save_agent_rules', {...args, p_version: r.version + 1, p_allowed: r.allowed, p_tone: r.tone, p_instructions: r.instructions, p_avoid: r.avoid, p_day_limit: r.day_limit}));
});
