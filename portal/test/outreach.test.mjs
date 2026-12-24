// The drafts a rep starts from: right person, right items, safe in a page, and nothing that sends by itself.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {catalogue} from '../server/catalogue.mjs';
import {RULES} from '../../leads/lib/score.mjs';
import {call, email, itemsFor, reach} from '../server/outreach.mjs';
import {lead, phone, write} from '../server/lead-views.mjs';

const cat = catalogue(fileURLToPath(new URL('../../', import.meta.url)));
const c = o => ({role: 'Architect', firm: 'Example Studio', name: '', title: '', phone: '', email: '', url: 'https://studio.test/', confirm: false, checkedOn: '2026-12-22', ...o});
const l = {id: '11111111-1111-4111-8111-111111111111', kind: 'project', org: '', address: '1 Test Way', city: 'San Jose', sector: 'office', what: 'Office work.', status: '', team: [], record: true, signalDate: '2026-12-15', foundOn: '2026-12-22', sources: [{url: 'https://news.test/a'}],
  contacts: [c({title: 'Main', phone: '(408) 555-0101', email: 'info@studio.test'}), c({name: 'Sam <b>Test', title: 'Principal'})]};

test('every recommended item is a real product in the catalogue', () => {
  for (const sector of Object.keys(RULES.sector)) for (const i of itemsFor({sector}, cat)) assert.ok(cat.has(i.id) && i.page, `${sector}: ${i.id}`);
});
test('a person without a published line is reached through their own company', () => {
  const r = reach(l, 1); assert.deepEqual([r.phone, r.email, r.viaPhone, r.viaEmail], ['(408) 555-0101', 'info@studio.test', true, true]); assert.equal(reach(l, 9), null);
});
test('the email names the project, the source, three items, who is writing and how to say no', () => {
  const m = email(l, reach(l, 0), cat, 'Rae Rep');
  for (const part of ['1 Test Way', 'public permit record', 'OM5', 'Rae Rep', '21730 Stevens Creek', 'I will not write again']) assert.ok(m.body.includes(part), part);
  assert.doesNotMatch(m.body, /undefined|commission|\$\d/); assert.match(call(l, reach(l, 0), cat, 'Rae Rep').pitch, /OM5/);
});
test('pages escape what they show, and only open the rep’s own phone or email', () => {
  const pages = [lead({l, cat}), phone({l, c: reach(l, 1), cat, sender: 'Rae'}), write({l, c: reach(l, 1), cat, sender: 'Rae'})].map(String);
  for (const p of pages) assert.doesNotMatch(p, /Sam <b>|<form|undefined/);
  assert.match(pages[1], /href="tel:\+14085550101"/); assert.match(pages[2], /href="mailto:info@studio\.test\?subject=/);
});
test('rooms the project mentions come first in what to pitch, and never repeat', () => {
  const ids = what => itemsFor({sector: 'office', what}, cat).map(i => i.id);
  assert.deepEqual(ids('New partitions and finishes.'), ['om5-evolved', 'sun-booth', 'echodeco-clouds']);
  assert.deepEqual(ids('(4) single person phone booths.'), ['sun-booth', 'om5-evolved', 'echodeco-clouds']);
  assert.deepEqual(ids('Open office, meeting rooms and break rooms.'), ['sw-conference', 'sun-signature', 'om5-evolved']);
  for (const [, id] of RULES.items_when) assert.ok(cat.has(id) && cat.details(id).page, id);
});
