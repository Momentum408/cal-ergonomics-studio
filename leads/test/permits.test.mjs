// Rows shaped like the two cities' real ones, with made-up names and addresses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {addTeam, CITIES, firm, fromSanFrancisco, fromSanJose, partOf, sqftOf, tenantOf} from '../lib/permits.mjs';
import {importLeads} from '../lib/store.mjs';

const NOW = Date.parse('2026-12-22T18:00:00Z');
const load = list => { const d = {leads: []}, r = importLeads(d, list, NOW); assert.deepEqual(r.refused, []); return d.leads; };

test('San Francisco: keeps fit-outs, one per floor, and drops homes, plant work and small jobs', () => {
  const sf = (n, description, o) => ({permit_number: String(n), description, street_number: '9', street_name: '02nd', street_suffix: 'St', proposed_use: 'office', estimated_cost: '400000', filed_date: '2026-12-01T00:00:00.000', status: 'issued', ...o});
  const got = fromSanFrancisco([
    sf(1, 'l15: interior tenant improvement, new partitions'), sf(1, 'l15: interior tenant improvement, new partitions', {street_name: 'Corner'}),
    sf(2, '15th flr t.i.', {revised_cost: '900000'}), sf(3, '16/f: office t.i.'), sf(4, 'asbestos abatement, interior work'),
    sf(5, 'remodel, add office', {proposed_use: '1 family dwelling'}), sf(6, 'suite 3 t.i.', {estimated_cost: '9000'}), sf(7, 'install new fluid cooler'), sf(8, 'mech & electrical for t.i. 123')], 100000);
  assert.deepEqual(got.map(l => [l.address, l.value]), [['9 2nd St, floor 15', 900000], ['9 2nd St, floor 16', 400000]]);
  assert.equal(got[0].what, '15th flr tenant improvement');
  const [l] = load(got);
  assert.equal(l.status, 'Permit filed, not issued yet');
  assert.match(l.caution, /name the tenant/);
  assert.deepEqual(['full floor of 19,379 sf', '+- 2362 s.f. of 9,000 sq ft', '700 l.f. of wall, 300 sf', 'permit 202604209749'].map(sqftOf), [19379, 9000, null, null]);
  assert.deepEqual(['ste 1750: x', 'level 3: x', '34th flr: x', 'new walls'].map(partOf), ['suite 1750', 'floor 3', 'floor 34', '']);
});

test('San José: names the tenant, and drops plant work, restaurants and placeholder sizes', () => {
  const sj = (n, FOLDERNAME, o) => ({gx_location: `${n}  TEST AV  , SAN JOSE CA 95110`, FOLDERNUMBER: `26-${n}`, FOLDERDESC: 'Commercial/Industrial', FOLDERNAME, SUBTYPEDESCRIPTION: 'Office', WORKDESCRIPTION: 'Tenant Improvement', PERMITVALUATION: '250000', SQUAREFOOTAGE: '4000', APPLICANT: 'TEST BUILDERS INC  A Person', OWNERNAME: 'TEST HOLDINGS LLC   ', ISSUEDATE: '12/3/2026 12:00:00 AM', ...o});
  const got = fromSanJose([
    sj(1, '(STAR) EXAMPLE WIDGETS (BEPM 100%) TENANT IMPROVEMENT '), sj(2, '(BEM 100%) BUILDING 1 - AHU REPLACEMENT'), sj(3, 'NOODLES TI', {SUBTYPEDESCRIPTION: 'Restaurant'}),
    sj(4, '(BEPM 100%) TENANT IMPROVEMENT', {APPLICANT: 'JO OWNER', SQUAREFOOTAGE: '150', SUBTYPEDESCRIPTION: 'Medical/Dental Clinic'})], 100000);
  assert.deepEqual(got.map(l => [l.org, l.address, l.sector, l.sqft, l.signalDate]), [['Example Widgets', '1 Test Av', 'office', 4000, '2026-12-03'], ['', '4 Test Av', 'healthcare', null, '2026-12-03']]);
  assert.deepEqual(got.map(l => l.team), [[{role: 'Contractor', firm: 'Test Builders Inc'}, {role: 'Building owner', firm: 'Test Holdings LLC'}], [{role: 'Building owner', firm: 'Test Holdings LLC'}]]); // no people
  assert.equal(got[0].what, 'Tenant improvement. The city lists the space as office.');
  assert.equal(tenantOf('ACME LLP (B 100%) OFFICE TI'), 'Acme LLP');
  assert.equal(load(got).length, 2);
});

test('San Francisco: adds the companies on the permit, once each, without the people', () => {
  const c = (role, firm_name) => ({permit_number: '1', role, firm_name, first_name: 'A', last_name: 'Person'});
  const [a, b] = addTeam([{permit: '1', org: '', caution: 'x'}, {permit: '2', org: '', caution: 'x'}], [c('contractor', 'TEST BUILD CO.'), c('architect', 'Example Design'), c('architect', 'EXAMPLE DESIGN'), c('architect'), c('architect', 'A Person AIA'), c('payor', 'Someone'), c('lessee', 'Example Tenant')]);
  assert.deepEqual(a.team, [{role: 'Tenant', firm: 'Example Tenant'}, {role: 'Architect', firm: 'Example Design'}, {role: 'Contractor', firm: 'Test Build Co'}]);
  assert.deepEqual([a.org, a.caution, b.org, b.caution, b.team], ['Example Tenant', '', '', 'x', []]);
  assert.deepEqual(['ACME BUILD,INC', 'Rmw Arch', 'B N  Builders', 'BAY LLC'].map(firm), ['Acme Build, Inc', 'RMW Arch', 'B N Builders', 'Bay LLC']);
});

test('Clinics, schools and labs are searched further back than offices, and machines are left out', async t => {
  const now = NOW, sj = (n, FOLDERNAME, use, issued, cost = '150000') => ({gx_location: `${n}  TEST AV  , SAN JOSE CA 95110`, FOLDERNUMBER: `26-${n}`, FOLDERDESC: 'Commercial/Industrial', FOLDERNAME, SUBTYPEDESCRIPTION: use, WORKDESCRIPTION: 'Tenant Improvement', PERMITVALUATION: cost, ISSUEDATE: issued});
  const sf = (n, proposed_use, description, filed_date) => ({permit_number: String(n), description, street_number: String(n), street_name: 'Test', street_suffix: 'St', proposed_use, estimated_cost: '150000', filed_date});
  const asked = [];
  t.mock.method(globalThis, 'fetch', async url => {
    asked.push(decodeURIComponent(String(url).replace(/\+/g, ' ')));
    const u = asked.at(-1);
    return Response.json(u.includes('sanjoseca') ? {result: {records: [
      sj(1, 'EXAMPLE PRESCHOOL TI', 'School/Daycare', '8/7/2026 12:00:00 AM'), sj(2, 'OLD OFFICE TI', 'Office', '8/7/2026 12:00:00 AM'), sj(3, 'NEW OFFICE TI', 'Office', '12/7/2026 12:00:00 AM'), sj(4, 'EXAMPLE TOOL INSTALLATION TI', 'Manufacturing', '12/7/2026 12:00:00 AM'), sj(5, 'EXAMPLE LAB TI', 'R & D Lab', '1/7/2026 12:00:00 AM')]}}
      : u.includes('3pee') ? [] : u.includes('proposed_use') ? [sf(6, 'day care center', 'interior remodel', '2026-08-01'), sf(7, 'clinics-medic/dental', 'interior remodel', '2026-08-01')] : [sf(7, 'clinics-medic/dental', 'interior remodel', '2026-12-01'), sf(8, 'office', 'interior remodel', '2026-12-01')]);
  });
  assert.deepEqual((await CITIES.sj({days: 30, min: 100000, now})).leads.map(l => [l.address, l.sector]), [['3 Test Av', 'office'], ['1 Test Av', 'education']]);
  assert.deepEqual((await CITIES.sf({days: 30, min: 100000, now})).leads.map(l => [l.address, l.sector]), [['8 Test St', 'office'], ['6 Test St', 'education'], ['7 Test St', 'healthcare']]);
  assert.ok(asked.some(u => u.includes("filed_date >= '2026-11-22'")) && asked.some(u => u.includes("filed_date >= '2026-06-25'")));
});
