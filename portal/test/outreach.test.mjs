// The drafts a rep starts from: right person, right items, safe in a page, and nothing that sends by itself.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {catalogue} from '../server/catalogue.mjs';
import {RULES} from '../../leads/lib/score.mjs';
import {call, email, itemsFor, reach} from '../server/outreach.mjs';
import {messages, personSearch, profile, roleAt, searches} from '../server/linkedin.mjs';
import {designFirms} from '../server/firms.mjs';
import {firmList, lead, linkedIn, phone, write} from '../server/lead-views.mjs';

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
  const pages = [lead({l, cat}), phone({l, c: reach(l, 1), cat, sender: 'Rae'}), write({l, c: reach(l, 1), cat, sender: 'Rae'}), linkedIn({l, c: reach(l, 1), cat, sender: 'Rae'})].map(String);
  for (const p of pages) { assert.doesNotMatch(p, /Sam <b>|undefined/); for (const [f] of p.matchAll(/<form[^>]*>/g)) assert.match(f, /leads\/[0-9a-f-]{36}\/people"/); } // the one form saves a person
  assert.match(pages[1], /href="tel:\+14085550101"/); assert.match(pages[2], /href="mailto:info@studio\.test\?subject=/);
});
test('rooms the project mentions come first in what to pitch, and never repeat', () => {
  const ids = what => itemsFor({sector: 'office', what}, cat).map(i => i.id);
  assert.deepEqual(ids('New partitions and finishes.'), ['om5-evolved', 'sun-booth', 'echodeco-clouds']);
  assert.deepEqual(ids('(4) single person phone booths.'), ['sun-booth', 'om5-evolved', 'echodeco-clouds']);
  assert.deepEqual(ids('Open office, meeting rooms and break rooms.'), ['sw-conference', 'sun-signature', 'om5-evolved']);
  for (const [, id] of RULES.items_when) assert.ok(cat.has(id) && cat.details(id).page, id);
});

test('LinkedIn tools search each company by the titles for that sector, and only open LinkedIn', () => {
  const lab = {...l, sector: 'lab', org: 'Example Widgets Inc', team: [{role: 'Architect', firm: 'EXAMPLE STUDIO ARCH'}, {role: 'Contractor', firm: 'Test Builders Inc'}, {role: 'Engineer', firm: 'Test Eng'}]}, g = searches(lab);
  assert.deepEqual(g.map(x => [x.firm, x.role, x.titles[0].title]), [['Example Widgets Inc', 'Tenant', 'Lab Operations Manager'], ['Example Studio', 'Architect', 'Lab Planner'], ['Test Builders Inc', 'Contractor', 'Project Manager']]);
  assert.equal(new URL(g[0].titles[0].url).searchParams.get('keywords'), '"Example Widgets" "Lab Operations Manager"'); assert.match(new URL(g[2].all).searchParams.get('keywords'), /^"Test Builders" \("Project Manager" OR "Preconstruction Manager"\)$/);
  for (const u of [...g.map(x => x.all), personSearch(reach(l, 1))]) assert.equal(new URL(u).origin, 'https://www.linkedin.com');
  assert.deepEqual([roleAt(lab, 'example studio'), roleAt(lab, 'Someone Else')], ['Architect', 'Other']); assert.deepEqual(searches({...l, org: '', team: []}), []);
  for (const sector of Object.keys(RULES.sector)) assert.ok(RULES.titles[sector].buy.length && RULES.titles[sector].specify.length, sector);
});
test('a profile link is cleaned, and anything else is refused', () => {
  for (const s of ['linkedin.com/in/dana-e', ' https://www.linkedin.com/in/dana-e/?trk=x ', 'http://uk.linkedin.com/in/dana-e#a']) assert.equal(profile(s), 'https://www.linkedin.com/in/dana-e');
  for (const s of ['', 'https://evil.test/linkedin.com/in/x', 'javascript:alert(1)', 'https://www.linkedin.com/company/x', 'https://linkedin.com.evil.test/in/x']) assert.equal(profile(s), '');
});
test('the LinkedIn note fits a free account, and the drafts suit the person’s part in the project', () => {
  for (const role of ['Architect', 'Tenant', 'Contractor', 'Building owner', 'Other']) for (const address of ['1 Test Way', '1'.repeat(120)]) { const m = messages({...l, address}, {name: 'Dana Example', firm: 'Example Studio', role}, cat, 'Rae Rep'); assert.ok(m.note.length <= 200, role); assert.doesNotMatch(m.note + m.message, /undefined/); assert.match(m.message, /OM5[\s\S]*Rae Rep\nCal Ergonomics$/); }
});
test('design firms are ranked by active projects, with one entry however a permit spells them', () => {
  const on = (id, firm, more) => ({...l, id, contacts: [], value: 100000, team: firm ? [{role: 'Architect', firm}, {role: 'Contractor', firm: 'Test Builders'}] : [], signalDate: '2026-12-01', ...more}), now = Date.parse('2026-12-23');
  const rows = [on('a', 'Zed Studio', {value: 9e6}), on('b', 'Example Arch', {contacts: [c({firm: 'Example', title: 'Main', phone: '(408) 555-0101'})]}), on('c', 'EXAMPLE'), on('d', 'Example', {signalDate: '2025-06-01'}), on('e', ''), on('f', 'ASD'), on('g', 'ASD | Sky'), on('h', 'ASD | Sky'),
    {...on('i', ''), kind: 'designer', org: 'Fjord <b>Design'}], f = designFirms(rows, {now});
  assert.deepEqual(f.map(x => [x.name, x.projects.length]), [['ASD | Sky', 3], ['EXAMPLE', 2], ['Zed Studio', 1], ['Fjord <b>Design', 0]]);
  assert.deepEqual([f[1].contacts.length, f[1].contacts[0].lead, f[1].find.firm], [1, 'b', 'Example']); assert.equal(f[3].about.id, 'i');
  const page = String(firmList({rows, find: false, now})); assert.doesNotMatch(page, /Fjord <b>|undefined|Test Builders/); assert.match(page, /3 active projects/); assert.match(page, /7 of 8 projects name/); assert.match(page, /\/b\/call\?c=0/);
  assert.match(String(firmList({rows: []})), /No design firms yet/);
});
