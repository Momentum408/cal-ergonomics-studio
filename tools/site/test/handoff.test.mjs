// Every published Truly model, option by option, from the product page to 3D Studio and back. No browser.
//   node --test tools/site/test/handoff.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const root = new URL('../../../', import.meta.url), file = p => readFileSync(new URL(p, root), 'utf8');
const h = createRequire(import.meta.url)('../../../catalogue/Catalogue/handoff.js');
const box = vm.createContext({URL, document: {currentScript: {src: 'http://x/a.js'}}, window: {}});
vm.runInContext(file('catalogue/Catalogue/chairs.js') + ';globalThis.C=chairCatalogue', box);
const chair = JSON.parse(JSON.stringify(box.C.find(c => c.slug === 'truly'))), fam = JSON.parse(file('products/truly/spec.json'));
const part = key => chair.parts.find(p => p.key === key), picked = (indices, key) => { const i = chair.parts.findIndex(p => p.key === key); return chair.parts[i].options[indices[i]]; };
const groupsOf = m => { // the builder shows OM's several arm lists as one
  const arms = m.options.filter(g => /^arm group/i.test(g.group));
  return [...m.options.filter(g => !/^arm group/i.test(g.group)), {group: 'Arms', options: arms.flatMap(g => g.options)}];
};
const studioModels = part('mechanism').options.map(o => 'TY6' + o.code + '8');

test('each published model opens as itself; TY6-TS opens as nothing', () => {
  const seen = [];
  for (const m of fam.models) {
    const {indices, issues} = h.toStudio(chair, {model: m.code}), code = h.current(m.code);
    if (code === 'TY6-TS') { assert.equal(issues.mechanism.code, 'TY6-TS'); assert.equal(issues.mechanism.model, true); continue; }
    assert.equal('TY6' + picked(indices, 'mechanism').code + '8', code); assert.deepEqual(issues, {}); seen.push(code);
  }
  assert.deepEqual(seen.sort(), [...studioModels].sort());
});

test('the product page names exactly the models the studio has', () => {
  for (const p of ['products/truly/index.html', 'tools/catalogue/build.py']) assert.deepEqual(file(p).match(/data-studio-models="([^"]+)"/)[1].split(' ').sort(), [...studioModels].sort(), p);
});

test('every option of every model arrives as picked and comes back, or is reported', () => {
  const missing = new Set(); let there = 0;
  for (const m of fam.models.filter(m => h.current(m.code) !== 'TY6-TS')) for (const g of groupsOf(m)) for (const o of g.options) {
    const code = o.code || o.label, {indices, issues} = h.toStudio(chair, {model: m.code, opts: {[g.group]: code}});
    if (Object.keys(issues).length) { assert.deepEqual(Object.values(issues), [{group: g.group, code}]); missing.add(code.split(' | ')[0]); continue; }
    const studio = Object.fromEntries(chair.parts.map((p, i) => [p.key, p.options[indices[i]].code + (indices[i] === chair.defaults[i] ? '*' : '')]));
    assert.equal(h.toPage(groupsOf(m), studio).opts[g.group], code, `${m.code} ${g.group} ${code}`); there++;
  }
  assert.ok(there > 300, String(there));
  // OM publishes these on the model pages, but its online configurator (the studio's source) doesn't have them
  assert.deepEqual([...missing].sort(), ['AR11', 'JR77-65', 'KR100-51M', 'KR200-51M']);
});

test('choices only the studio has survive the trip, and are never turned into a neighbour', () => {
  const m = fam.models.find(m => m.code === 'TY628');
  const back = h.toPage(groupsOf(m), {mechanism: '2', back: 'J', backFabric: '3800', seatFabric: '2589', arms: 'KR2345', polyback: 'GR07', nameplate: 'NBL03', fire: 'NONE*', casters: '55MSTY*'});
  assert.deepEqual(back.extras, {back: 'J', backFabric: '3800', seatFabric: '2589', arms: 'KR2345', nameplate: 'NBL03'});
  const again = h.toStudio(chair, {model: m.code, opts: back.opts, studio: back.extras});
  assert.deepEqual(again.issues, {});
  for (const [key, code] of Object.entries({mechanism: '2', back: 'J', backFabric: '3800', seatFabric: '2589', arms: 'KR2345', polyback: 'GR07', nameplate: 'NBL03'})) assert.equal(picked(again.indices, key).code, code, key);
});

test('links carry public codes and nothing else, and bad values are refused', () => {
  const q = h.write({model: 'TY608', opts: {Arms: 'KR200 | AVERAGE Height'}, studio: {back: 'J'}, qty: 14, room: 'healthcare', line: 'truly|healthcare|TY608'});
  assert.deepEqual(h.read(q), {model: 'TY608', opts: {Arms: 'KR200 | AVERAGE Height'}, studio: {back: 'J'}, qty: 14, room: 'healthcare', line: 'truly|healthcare|TY608'});
  assert.deepEqual(h.read('m=TY608&qty=-3&room=%3Cimg%3E&o=broken&s=%E0%A4%A:x'), {model: 'TY608', opts: {}, studio: {}, qty: null, room: '', line: ''});
  assert.equal(h.read('?category=tables'), null);
});
