// Made-up companies on the reserved .test domain. No network, no real data.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {importLeads, openStore} from '../lib/store.mjs';
import {score} from '../lib/score.mjs';

const NOW = Date.parse('2026-12-22T18:00:00Z'), WEEK = 7 * 864e5;
const raw = (o = {}) => ({org: 'Example Robotics', city: 'Sunnyvale', address: '1 Test Way', sector: 'office', sqft: 60000, what: 'Leased a building.', signalDate: '2026-12-15', sources: [{url: 'https://news.test/a', title: 'News'}], ...o});
const fresh = (list = [raw()]) => { const d = {leads: []}; importLeads(d, list, NOW); return d; };

test('a lead without a source, a real date or a known sector is refused', () => {
  const d = fresh([raw({sources: []}), raw({sources: [{url: 'javascript:alert(1)'}]}), raw({signalDate: '2027-01-05'}), raw({signalDate: '2026-02-31'}), raw({sector: 'yachts'}), raw({city: ''})]);
  assert.equal(d.leads.length, 0);
});
test('finding a lead again refreshes it, keeps when it was found, and never lets old news replace new', () => {
  const d = fresh([raw({caution: 'Not signed yet.', team: [{role: 'Architect', firm: 'Example Studio'}, {role: 'Stranger', firm: 'x'}]})]), [l] = d.leads, id = l.id;
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/); assert.equal(l.team.length, 1);
  assert.deepEqual(importLeads(d, [raw({caution: 'Not signed yet.'})], NOW), {added: 0, updated: 0, same: 1, refused: []});
  importLeads(d, [raw({signalDate: '2026-12-20', sqft: 90000, sources: [{url: 'https://news.test/b'}]})], NOW + WEEK);
  assert.deepEqual([d.leads.length, l.id, l.sqft, l.caution, l.foundOn, l.team.length, l.sources.length], [1, id, 90000, '', '2026-12-22', 1, 2]);
  importLeads(d, [raw({signalDate: '2026-11-01', sqft: 5, sources: [{url: 'https://news.test/c'}]})], NOW + WEEK);
  assert.deepEqual([l.sqft, l.signalDate, l.sources.length], [90000, '2026-12-20', 3]);
});
test('a tenant found later survives the next reading of the same permit', () => {
  const permit = o => raw({org: '', key: 'permit:sf:1 test way', record: true, caution: 'The permit does not name the tenant.', ...o}), d = fresh([permit()]);
  importLeads(d, [permit({org: 'Example Tenant', caution: '', sources: [{url: 'https://news.test/t'}]})], NOW); importLeads(d, [permit()], NOW + WEEK);
  assert.deepEqual([d.leads.length, d.leads[0].org, d.leads[0].caution, d.leads[0].sources.length], [1, 'Example Tenant', '', 2]);
});
test('scores explain themselves, add up, and leave designers and dealers unscored', () => {
  const [a, b, c] = fresh([raw(), raw({org: 'Old Giant', sqft: 2000000, signalDate: '2025-06-01'}), raw({org: 'Studio', kind: 'designer'})]).leads;
  const s = score(a, NOW); assert.equal(s.total, s.parts.reduce((n, p) => n + p.points, 0)); assert.equal(s.band, 'Strong');
  assert.ok(score(b, NOW).total < s.total); assert.equal(score(c, NOW), null);
});
test('the data file is private to this user and stays out of git', () => {
  const store = openStore(mkdtempSync(join(tmpdir(), 'leads-'))); store.change(d => importLeads(d, [raw()], NOW));
  assert.equal(statSync(store.file).mode & 0o777, 0o600); assert.equal(store.read().updatedOn, '2026-12-22');
  assert.match(readFileSync(new URL('../../.gitignore', import.meta.url), 'utf8'), /^leads\/\.data\/$/m);
});
