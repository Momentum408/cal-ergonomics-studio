// The files people download: right content, safe in a spreadsheet, nothing private in what a client gets. No stack needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {catalogue} from '../server/catalogue.mjs';
import * as f from '../server/files.mjs';
import * as x from './fixtures-preview.mjs';

const cat = catalogue(fileURLToPath(new URL('../../', import.meta.url))), origin = 'http://site', lines = x.quote.revisions[0].dealer_quote_lines, full = lines.filter(l => l.spec);

test('a studio’s schedule has rooms, quantities and options, and neither a price nor a private note', () => {
  const out = f.scheduleCsv({b: x.board, cat, origin}); assert.match(out, /CH-1,Waiting room,Selected,24,OM Seating/); assert.match(out, /Alternate/); assert.match(out, /To be confirmed/); assert.doesNotMatch(out, /dislikes teal|\$|USD|price/i);
});
test('a name that looks like a formula stays text in every spreadsheet file', () => {
  const evil = '=HYPERLINK("http://evil.test","x")', b = {...x.board, rooms: [{name: evil, lines: [{...x.board.rooms[0].lines[0], ref: '+1', note: '@x'}]}]}, r = {...x.approved, company_name: evil, project_name: '-2+3', deliver_to: '\tx'};
  for (const out of [f.scheduleCsv({b, cat, origin}), f.orderCsv({r, p: r.proposals[0], d: r.proposals[0].proposal_decisions[0], cat}), f.quoteCsv({q: x.quote, r: {...x.quote.revisions[0], dealer_quote_lines: [{...lines[0], room: evil}]}, cat})]) for (const row of out.slice(1).split('\r\n')) for (const cell of row.match(/("([^"]|"")*"|[^,]*)/g)) assert.doesNotMatch(cell.replace(/^"/, ''), /^[=+@\t]|^-\D/, cell);
});
test('the dealer’s worksheet multiplies in cents and leaves an unpriced line empty', () => {
  const rows = f.quoteCsv({q: x.quote, r: x.quote.revisions[0], cat}).split('\r\n'); assert.match(rows[1], /212\.4,265\.5,5097\.6,6372/); assert.match(rows[4], /,,,,/);
});
test('a SIF file starts each product with PN, pairs options, is plain ASCII and carries no price or private note', () => {
  const out = f.sif({name: 'order-7012-r2', title: 'Quote 7012', lines: full, cat, codes: x.codes}), rows = out.split('\r\n');
  assert.deepEqual(rows.slice(0, 7), ['SF=order-7012-r2', 'ST=Quote 7012', 'PN=OM5-AN', 'PD=OM5 Active OM5-AN', 'MC=OMS', 'QT=24', 'TG=Waiting room']); assert.equal(rows.filter(r => r.startsWith('ON=')).length, rows.filter(r => r.startsWith('OD=')).length);
  assert.match(out, /^[\x20-\x7e\r\n]*$/); assert.doesNotMatch(out, /212|265|288|PL=|20 percent/); assert.ok(rows.slice(0, -1).every(r => /^[A-Z]{2}=/.test(r)));
  const forged = f.sif({name: 'a', title: 'b\r\nPN=FAKE', lines: [{...full[0], room: 'x\nMC=EVIL'}], cat, codes: x.codes}); assert.equal(forged.match(/^PN=/gm).length, 1, 'a room name cannot add a line'); assert.equal(forged.match(/^MC=/gm).length, 1);
});
test('a SIF file is held back while a model or a manufacturer code is missing', () => {
  const c = f.sifCheck(lines, cat, {'OM Seating': 'OMS'}); assert.equal(c.unmodelled.length, 2); assert.deepEqual(c.uncoded, ['MergeWorks']); assert.equal(f.sifCheck(full, cat, x.codes).uncoded.length + f.sifCheck(full, cat, x.codes).unmodelled.length, 0);
});
test('the rep’s order sheet names who approved, the PO, where it goes and the total', () => {
  const p = x.approved.proposals[0], out = f.orderCsv({r: x.approved, p, d: p.proposal_decisions[0], cat, delivery: 'Installed'}); for (const t of ['Ana North', 'PO-88214', '40 Example Ave', '14758']) assert.ok(out.includes(t), t); assert.doesNotMatch(out, /facilities lead/, 'no internal notes');
});
