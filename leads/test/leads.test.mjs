// Made-up companies on the reserved .test domain. No network, no real data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readdirSync, readFileSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {importLeads, openStore, Refused} from '../lib/store.mjs';
import {score} from '../lib/score.mjs';
import * as out from '../lib/outreach.mjs';
import {leadNext} from '../lib/next.mjs';
import {fromSanFrancisco, fromSanJose} from '../lib/permits.mjs';
import {serve} from '../lib/server.mjs';

const NOW = Date.parse('2026-12-22T18:00:00Z'), DAY = 864e5;
const raw = (o = {}) => ({org: 'Example Robotics', city: 'Sunnyvale', address: '1 Test Way', sector: 'office', sqft: 60000, what: 'Leased a building.', signalDate: '2026-12-15', sources: [{url: 'https://news.test/a', title: 'News'}], ...o});
const fresh = (list = [raw()], now = NOW) => { const d = {version: 1, sender: {name: 'Rae Rep', email: 'rae@cal.test', phone: ''}, leads: [], blocked: []}; importLeads(d, list, now); return d; };
const ready = (now = NOW) => { const d = fresh(), l = d.leads[0]; l.checked = {by: 'Rae', at: ''}; l.contact = {name: 'Sam Client', role: '', email: 'sam@example.test', source: 'Company website'}; out.makeDraft(d, l, now); return [d, l]; };

test('a lead without a source, a real date or a known sector is refused', () => {
  const d = fresh([raw({sources: []}), raw({sources: [{url: 'javascript:alert(1)'}]}), raw({signalDate: '2027-01-05'}), raw({signalDate: '2026-02-31'}), raw({sector: 'yachts'}), raw({city: ''})]);
  assert.equal(d.leads.length, 0);
});
test('finding a company again keeps the rep’s work and asks for a new check when the news is newer', () => {
  const [d, l] = ready(); out.approve(d, l, 'Rae', NOW);
  assert.deepEqual(importLeads(d, [raw()], NOW), {added: 0, updated: 0, same: 1, refused: []});
  assert.equal(l.drafts[0].status, 'approved');
  importLeads(d, [raw({signalDate: '2026-12-20', sqft: 90000, sources: [{url: 'https://news.test/b'}]})], NOW);
  assert.equal(d.leads.length, 1); assert.equal(l.sqft, 90000); assert.equal(l.contact.email, 'sam@example.test');
  assert.equal(l.checked, null); assert.equal(l.drafts[0].status, 'draft');
});
test('scores explain themselves, add up, and leave designers and dealers unscored', () => {
  const [a, b, c] = fresh([raw(), raw({org: 'Old Giant', sqft: 2000000, signalDate: '2025-06-01'}), raw({org: 'Studio', kind: 'designer'})]).leads;
  const s = score(a, NOW); assert.equal(s.total, s.parts.reduce((n, p) => n + p.points, 0)); assert.equal(s.band, 'Strong');
  assert.ok(score(b, NOW).total < s.total); assert.equal(score(c, NOW), null);
});
test('an email needs a checked source, a person, where the address came from, and a named approver', () => {
  const [d, l] = ready();
  for (const [break_, words] of [[() => l.checked = null, /Open the source/], [() => l.contact.email = '', /work email/], [() => l.contact.email = 'a@b.test\nBcc: x@y.test', /work email/], [() => l.contact.source = '', /came from/], [() => l.drafts[0].body = 'Hi [name]', /gap/], [() => l.drafts[0].subject = ' ', /subject/]]) {
    const keep = structuredClone(l); break_(); assert.throws(() => out.approve(d, l, 'Rae', NOW), e => e instanceof Refused && words.test(e.message)); Object.assign(l, keep);
  }
  assert.throws(() => out.approve(d, l, ' ', NOW), /who/); out.approve(d, l, 'Rae', NOW);
});
test('only approved words to the approved person can be opened, with the address and opt-out attached', () => {
  const [d, l] = ready(); assert.throws(() => out.composeLink(d, l, NOW), /Approve/); assert.throws(() => out.markSent(d, l, NOW), /Approve/);
  out.approve(d, l, 'Rae', NOW); const u = new URL(out.composeLink(d, l, NOW));
  assert.equal(u.searchParams.get('to'), 'sam@example.test'); assert.ok(u.searchParams.get('body').includes(out.FIRM.address)); assert.ok(u.searchParams.get('body').includes(out.OPT_OUT));
  l.contact.email = 'else@example.test'; assert.throws(() => out.composeLink(d, l, NOW), /Approve/);
  l.contact.email = 'sam@example.test'; out.editDraft(l, 'New', 'Words'); assert.throws(() => out.composeLink(d, l, NOW), /Approve/);
});
test('follow-ups wait, and stop after three', () => {
  const [d, l] = ready(); let now = NOW; out.approve(d, l, 'Rae', now); out.markSent(d, l, now);
  assert.equal(l.followUpOn, '2026-12-29');
  out.makeDraft(d, l, now + DAY); assert.throws(() => out.approve(d, l, 'Rae', now + DAY), /Wait until 2026-12-29/);
  now += 8 * DAY; out.approve(d, l, 'Rae', now); out.markSent(d, l, now); now += 15 * DAY; out.makeDraft(d, l, now); out.approve(d, l, 'Rae', now); out.markSent(d, l, now);
  assert.throws(() => out.makeDraft(d, l, now + 30 * DAY), /3 emails/);
});
test('after a reply nothing more is drafted', () => { const [d, l] = ready(); out.approve(d, l, 'Rae', NOW); out.markSent(d, l, NOW); l.stage = 'replied'; assert.throws(() => out.makeDraft(d, l, NOW + 20 * DAY), /answered/); });
test('stop means stop: approved drafts go, a domain covers colleagues, and a later find stays blocked', () => {
  const [d, l] = ready(); out.approve(d, l, 'Rae', NOW); out.block(d, 'Example.test', '', NOW);
  assert.equal(l.stage, 'do-not-contact'); assert.equal(l.drafts.length, 0); assert.equal(leadNext(d, NOW).length, 0);
  importLeads(d, [raw({org: 'Example Two'})], NOW); const two = d.leads[1]; two.checked = {by: 'Rae', at: ''}; two.contact = {name: '', role: '', email: 'COO@EXAMPLE.test', source: 'site'};
  out.makeDraft(d, two, NOW); assert.throws(() => out.approve(d, two, 'Rae', NOW), /asked not/);
});
test('permits: keeps commercial fit-outs, drops homes, roofs and small jobs, and joins one address', () => {
  const sf = o => ({permit_number: '1', description: 'Office tenant improvement, new partitions', street_number: '9', street_name: 'Test', street_suffix: 'St', estimated_cost: '400000', filed_date: '2026-12-01T00:00:00.000', status: 'issued', ...o});
  const got = fromSanFrancisco([sf(), sf({permit_number: '2', revised_cost: '900000'}), sf({street_number: '10', description: 'Reroofing office'}), sf({street_number: '11', description: 'Interior remodel of apartment, home office'}), sf({street_number: '12', estimated_cost: '9000'})], 100000);
  assert.equal(got.length, 1); assert.equal(got[0].value, 900000); assert.equal(fresh(got).leads[0].checked.by, 'City record');
  const sj = fromSanJose([{gx_location: '5 TEST AV , SAN JOSE CA 95110', FOLDERNUMBER: '26-1', FOLDERNAME: 'Example clinic TI', WORKDESCRIPTION: 'Tenant Improvement', PERMITVALUATION: '$250,000', ISSUEDATE: '12/3/2026 12:00:00 AM'}], 100000);
  assert.deepEqual([sj[0].address, sj[0].sector, sj[0].signalDate], ['5 TEST AV', 'healthcare', '2026-12-03']); assert.equal(fresh(sj).leads.length, 1);
});
test('the page only answers this computer, checks its token, escapes text and walks one lead to sent', async t => {
  const store = openStore(mkdtempSync(join(tmpdir(), 'leads-'))), at = Date.now();
  store.change(d => importLeads(d, [raw({org: '<script>x</script>', signalDate: new Date(at - 5 * DAY).toISOString().slice(0, 10)})]));
  assert.equal(statSync(store.file).mode & 0o777, 0o600);
  const s = await serve(store, {port: 0}); t.after(() => s.close());
  const base = `http://127.0.0.1:${s.address().port}`, id = store.read().leads[0].id, get = async p => (await fetch(base + p)).text(), lead = () => store.read().leads[0];
  const html = await get(`/lead/${id}`), token = html.match(/name="token" value="([^"]+)/)[1]; assert.ok(!html.includes('<script>'));
  const post = (p, o, tok = token) => fetch(base + p, {method: 'POST', redirect: 'manual', body: new URLSearchParams({token: tok, ...o})});
  assert.equal((await post(`/lead/${id}/check`, {by: 'Rae'}, 'wrong')).status, 403); assert.equal(lead().checked, null);
  const {request} = await import('node:http'); assert.equal(await new Promise(ok => request(base, {headers: {host: 'evil.test'}}, r => { r.resume(); ok(r.statusCode); }).end()), 421);
  assert.equal((await post(`/lead/${id}/constructor`, {})).status, 404); assert.equal((await post(`/lead/${id}/draft`, {})).status, 409);
  await post('/settings', {name: 'Rae Rep', email: 'rae@cal.test', phone: ''}); await post(`/lead/${id}/draft`, {}); assert.equal((await post(`/lead/${id}/approve`, {by: 'Rae'})).status, 409);
  await post(`/lead/${id}/check`, {by: 'Rae'}); await post(`/lead/${id}/contact`, {name: 'Sam C', role: '', email: 'sam@example.test', source: 'site'}); assert.match(lead().drafts[0].body, /^Hello Sam,/);
  assert.equal((await fetch(`${base}/lead/${id}/compose`, {redirect: 'manual'})).status, 409); await post(`/lead/${id}/approve`, {by: 'Rae'});
  assert.match((await fetch(`${base}/lead/${id}/compose`, {redirect: 'manual'})).headers.get('location'), /^https:\/\/mail\.google\.com\//);
  await post(`/lead/${id}/sent`, {}); assert.equal(lead().stage, 'contacted'); await post(`/lead/${id}/stop`, {}); assert.equal(lead().stage, 'do-not-contact');
  assert.equal((await post(`/lead/${id}/stage`, {stage: 'new'})).status, 409);
  for (const p of ['/', '/leads', '/leads?closed=1', '/blocked', '/settings']) assert.match(await get(p), /<h1>/);
});
test('nothing in this folder can send mail, and real data stays out of git', () => {
  const dir = fileURLToPath(new URL('../', import.meta.url)), code = ['cli.mjs', ...readdirSync(join(dir, 'lib')).map(f => join('lib', f))].map(f => readFileSync(join(dir, f), 'utf8')).join('\n');
  assert.doesNotMatch(code, /nodemailer|smtp|sendgrid|mailgun|resend\.com|gmail\.googleapis|graph\.microsoft/i);
  assert.match(readFileSync(join(dir, '../.gitignore'), 'utf8'), /^leads\/\.data\/$/m);
});
