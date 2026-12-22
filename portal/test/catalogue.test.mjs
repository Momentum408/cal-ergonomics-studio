// Which published model a configuration is, checked against the real catalogue. Needs no Docker.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {catalogue} from '../server/catalogue.mjs';
import {compare} from '../server/design-views.mjs';

const cat = catalogue(fileURLToPath(new URL('../../', import.meta.url))), withModels = cat.list.filter(p => cat.details(p.id).models.length);
const table = entries => String(compare({company: {id: 'x', name: 'x', kind: 'design'}, cat, specs: [], picks: {}, entries, saved: []})).match(/<table class="compare">[\s\S]*<\/table>/)[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every published model of every product is found as the product page writes it', () => {
  let n = 0;
  for (const p of withModels) for (const m of cat.details(p.id).models) { n++; const code = m.code, title = `${p.name} ${code}`;
    for (const cfg of [{spec: code + ' · A', title, opts: [['Model', code], ['Arms', 'A']]}, {spec: code, title, opts: [['Model', m.label || code]]}]) assert.equal(cat.model(p.id, cfg)?.code, code); }
  assert.ok(withModels.length >= 15 && n > 60, `${withModels.length} products, ${n} models`);
});
test('a renamed Truly is found by its exact current code, and nothing else is guessed', () => {
  for (const [code, published] of [['TY67b8', 'TY67b8 (formerly TY678)'], ['TY68b8', 'TY68b8 (formerly TY688)'], ['TY64a8', 'TY64a8']]) assert.equal(cat.model('truly', {spec: code + '-TYS-N', title: 'Truly. ' + code, opts: [['Back', 'Mesh']]}).code, published);
  for (const code of ['TY67', 'TY67b', 'TY678', 'ty67b8', 'TY67b88', 'TY6', 'TR-MB', '(formerly TY678)']) assert.equal(cat.model('truly', {spec: code, title: 'Truly ' + code, opts: [['Model', code]]}), null, code);
  assert.equal(cat.model('lorien', {spec: 'LN5', title: 'Lorien LN5', opts: []}), null, 'the maker publishes two LN5 models, so a bare LN5 is neither'); assert.equal(cat.model('truly', null), null);
});
test('the comparison tells no selection, no published model and no figure apart', () => {
  const own = {spec: 'TY68b8-TYS', title: 'Truly. TY68b8', opts: []}, odd = {spec: 'CUSTOM-1', title: 'Truly custom', opts: []};
  const t = table([{product: 'truly', cfg: own}, {product: 'truly', cfg: odd}, {product: 'werksy', cfg: null}, {product: 'glass-boards', cfg: {spec: '48x36', title: 'Glass 48x36', opts: []}}]), width = t.match(/Overall Width (.*?) Overall Height/)[1];
  assert.equal(width, '27″ No published data for this model Choose a model first Not published'); assert.doesNotMatch(width, /Differs/, 'a gap is not a difference');
  assert.match(table([{product: 'truly', cfg: odd}, {product: 'truly', cfg: {...odd, spec: 'CUSTOM-2'}}]), /No published data for this model/, 'said even when no compared product has figures');
});
