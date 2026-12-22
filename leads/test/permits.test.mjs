// Rows shaped like the two cities' real ones, with made-up names and addresses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {fromSanFrancisco, fromSanJose, partOf, tenantOf} from '../lib/permits.mjs';
import {importLeads} from '../lib/store.mjs';

const NOW = Date.parse('2026-12-22T18:00:00Z');
const load = list => { const d = {leads: [], blocked: []}, r = importLeads(d, list, NOW); assert.deepEqual(r.refused, []); return d.leads; };

test('San Francisco: keeps fit-outs, one per floor, and drops homes, plant work and small jobs', () => {
  const sf = (n, description, o) => ({permit_number: String(n), description, street_number: '9', street_name: '02nd', street_suffix: 'St', proposed_use: 'office', estimated_cost: '400000', filed_date: '2026-12-01T00:00:00.000', status: 'issued', ...o});
  const got = fromSanFrancisco([
    sf(1, 'l15: interior tenant improvement, new partitions'), sf(1, 'l15: interior tenant improvement, new partitions', {street_name: 'Corner'}),
    sf(2, '15th flr t.i.', {revised_cost: '900000'}), sf(3, '16/f: office t.i.'), sf(4, 'asbestos abatement, interior work'),
    sf(5, 'remodel, add office', {proposed_use: '1 family dwelling'}), sf(6, 'suite 3 t.i.', {estimated_cost: '9000'}), sf(7, 'install new fluid cooler'), sf(8, 'mech & electrical for t.i. 123')], 100000);
  assert.deepEqual(got.map(l => [l.address, l.value]), [['9 2nd St, floor 15', 900000], ['9 2nd St, floor 16', 400000]]);
  const [l] = load(got);
  assert.equal(l.checked.by, 'City record');
  assert.match(l.caution, /name the tenant/);
  assert.deepEqual(['ste 1750: x', 'level 3: x', '34th flr: x', 'new walls'].map(partOf), ['suite 1750', 'floor 3', 'floor 34', '']);
});

test('San José: names the tenant, and drops plant work, restaurants and placeholder sizes', () => {
  const sj = (n, FOLDERNAME, o) => ({gx_location: `${n}  TEST AV  , SAN JOSE CA 95110`, FOLDERNUMBER: `26-${n}`, FOLDERDESC: 'Commercial/Industrial', FOLDERNAME, SUBTYPEDESCRIPTION: 'Office', WORKDESCRIPTION: 'Tenant Improvement', PERMITVALUATION: '250000', SQUAREFOOTAGE: '4000', APPLICANT: 'TEST BUILDERS INC  A Person', ISSUEDATE: '12/3/2026 12:00:00 AM', ...o});
  const got = fromSanJose([
    sj(1, '(STAR) EXAMPLE WIDGETS (BEPM 100%) TENANT IMPROVEMENT '), sj(2, '(BEM 100%) BUILDING 1 - AHU REPLACEMENT'), sj(3, 'NOODLES TI', {SUBTYPEDESCRIPTION: 'Restaurant'}),
    sj(4, '(BEPM 100%) TENANT IMPROVEMENT', {APPLICANT: 'JO OWNER', SQUAREFOOTAGE: '150', SUBTYPEDESCRIPTION: 'Medical/Dental Clinic'})], 100000);
  assert.deepEqual(got.map(l => [l.org, l.address, l.sector, l.sqft, l.signalDate]), [['Example Widgets', '1 Test Av', 'office', 4000, '2026-12-03'], ['', '4 Test Av', 'healthcare', null, '2026-12-03']]);
  assert.match(got[0].what, /Applicant: Test Builders Inc\./);
  assert.ok(!got[0].what.includes('Person') && !got[1].what.includes('Owner'));
  assert.equal(tenantOf('ACME LLP (B 100%) OFFICE TI'), 'Acme LLP');
  assert.equal(load(got).length, 2);
});
