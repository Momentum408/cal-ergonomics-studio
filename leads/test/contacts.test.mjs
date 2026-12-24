// Made-up companies on the reserved .test domain; 555-01xx numbers are reserved for fiction.
import test from 'node:test';
import assert from 'node:assert/strict';
import {attach, firmKey, importContacts} from '../lib/contacts.mjs';
import {importLeads} from '../lib/store.mjs';

const NOW = Date.parse('2026-12-22T18:00:00Z'), page = 'https://studio.test/contact';
const lead = o => ({org: '', city: 'San Francisco', address: '1 Test Way', sector: 'office', what: 'Office work.', signalDate: '2026-12-15', sources: [{url: 'https://news.test/a'}], team: [{role: 'Contractor', firm: 'Example Builders, Inc'}, {role: 'Architect', firm: 'Example Studio Architecture'}], ...o});
const data = (...l) => { const d = {leads: []}; importLeads(d, l, NOW); return d; };

test('a contact reaches every lead that names its company, however the city spells it, architect first', () => {
  const d = data(lead());
  importContacts(d, [{firm: 'Example Builders', phone: '415.555.0101', url: page}, {firm: 'Example Studio', name: 'Sam Test', email: 'SAM@studio.test', url: page}], NOW);
  assert.deepEqual(d.leads[0].contacts.map(c => [c.role, c.firm, c.phone, c.email]), [['Architect', 'Example Studio', '', 'sam@studio.test'], ['Contractor', 'Example Builders', '(415) 555-0101', '']]);
  assert.equal(firmKey('M C S Construction Services'), firmKey('MCS Construction Services'));
});
test('the office nearest the project is the one shown', () => {
  const d = data(lead(), lead({address: '2 Test Way', city: 'San Jose'}));
  importContacts(d, [{firm: 'Example Studio', title: 'SF', phone: '4155550101', area: 'San Francisco', url: page}, {firm: 'Example Studio', title: 'SJ', phone: '4085550101', area: 'South Bay', url: page}], NOW);
  assert.deepEqual(d.leads.map(l => l.contacts.map(c => c.title)), [['SF'], ['SJ']]);
});
test('a contact without a source page, or with a partial number, is refused', () => {
  const d = data(lead()), {refused} = importContacts(d, [{firm: 'Example Studio', phone: '4155550101'}, {firm: 'Example Studio', phone: '908-10', url: page}, {firm: 'Example Studio', email: 'someone', url: page}, {firm: 'Example Studio', url: page}], NOW);
  assert.equal(refused.length, 4); assert.equal(d.leads[0].contacts, undefined);
});
test('a fresh list replaces a company’s old people, and a later permit reading keeps contacts', () => {
  const d = data(lead()), from = name => [{firm: 'Example Studio', name, url: page}];
  importContacts(d, from('Old Person'), NOW); importContacts(d, from('New Person'), NOW); importLeads(d, [lead()], NOW); attach(d);
  assert.deepEqual(d.leads[0].contacts.map(c => c.name), ['New Person']);
});
