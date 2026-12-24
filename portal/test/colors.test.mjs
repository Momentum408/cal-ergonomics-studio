// The website's colour template: who may choose it, and which pages wear it.
import {after, before, test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createPerson, enrolMfa, must, rest, rpc} from '../scripts/local-client.mjs';
import {sql} from '../scripts/stack-lib.mjs';
import {TEMPLATES, coloured} from '../server/site-colors.mjs';
import {siteRecord} from '../server/site-record.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), read = p => readFileSync(root + p, 'utf8'), THEMED = ['index.html', 'corporate/index.html', 'about/index.html', 'spaces/index.html', 'showroom/index.html'];

test('a chosen template is written into the themed pages, and the original look needs nothing', () => {
  for (const p of THEMED) {
    const page = read(p), plain = coloured(page, 'ocean'), navy = coloured(page, 'navy');
    assert.match(page, /assets\/templates\.js/, p); assert.doesNotMatch(plain, /templates|data-template/, p);
    assert.match(navy, /<html data-template="navy"/, p); assert.match(navy, /assets\/templates-(home|pages)\.css/, p); assert.doesNotMatch(navy, /templates\.js/, p);
  }
  assert.match(coloured(read('index.html'), 'cloud'), /room\.css[^>]*><link rel="stylesheet" href="office-surface\/room-templates\.css/);
  assert.match(coloured(read('index.html'), 'navy', 'linen'), /data-template="linen"/); assert.doesNotMatch(coloured(read('index.html'), 'navy', 'ocean'), /data-template/);
  for (const bad of ['"><script>', '__proto__', '', null]) assert.match(coloured(read('index.html'), 'navy', bad), /data-template="navy"/);
  for (const [id] of TEMPLATES.slice(1)) for (const s of ['home', 'pages']) assert.ok(read(`assets/templates-${s}.css`).includes(`html[data-template=${id}]{`), id);
});
test('no template reaches a catalogue, product, maker or library page', () => {
  const pages = ['products', 'manufacturers', 'catalogue', 'resources'].flatMap(d => readdirSync(root + d, {recursive: true}).filter(f => f.endsWith('.html')).map(f => `${d}/${f}`)); assert.ok(pages.length > 100);
  for (const p of [...pages, 'spaces/spec.html']) assert.equal(coloured(read(p), 'navy', 'navy'), read(p), p);
});

const run = randomBytes(3).toString('hex'), people = {};
const person = async role => { const p = await enrolMfa(await createPerson({email: `${role}.${run}@colors.test`, password: randomBytes(12).toString('hex'), name: `${role} ${run}`})); if (role !== 'client') sql(`insert into portal.staff_roles (user_id, role) values ('${p.id}', '${role}')`); return p; };
before(async () => { for (const r of ['admin', 'rep', 'executive', 'client']) people[r] = await person(r); });
after(() => sql(`update portal.site_look set template = 'ocean', by_name = '', updated_at = null`));

test('only an admin chooses, and everyone sees it', async () => {
  const set = (who, t) => rpc(who?.token ?? null, 'set_site_template', {p_template: t});
  await must(set(people.admin, 'evergreen')); assert.equal(await must(rpc(null, 'site_template')), 'evergreen');
  for (const who of [people.rep, people.executive, people.client, null]) { assert.ok((await set(who, 'navy')).status >= 400); const seen = await rest(who?.token ?? null, 'site_look'); assert.ok(seen.status >= 400 || (await must(seen)).length === 0); }
  for (const bad of ['purple', '', null]) assert.equal((await set(people.admin, bad)).status, 422);
  assert.ok((await rest(people.admin.token, 'site_look?one=eq.true', {method: 'PATCH', body: {template: 'navy'}})).status >= 400);
  assert.equal(await must(rpc(null, 'site_template')), 'evergreen');
  assert.equal(sql(`select detail ->> 'to' from portal.audit_log where action = 'site.colors_changed' and actor_id = '${people.admin.id}'`, {tuples: true}), 'evergreen');
});
test('the site keeps its original colours without the migration, and its last ones when the database is away', async () => {
  let say = () => 'navy'; const api = {rpc: async (_, fn) => fn === 'site_template' ? say() : []}, rec = siteRecord({api, siteRoot: root}), fail = status => () => { throw Object.assign(new Error('no'), {status}); };
  assert.equal(rec.template(), 'ocean'); await rec.refresh(); assert.equal(rec.template(), 'navy');
  const quiet = console.error; console.error = () => {}; say = fail(503); await rec.refresh(); console.error = quiet; assert.equal(rec.template(), 'navy');
  say = fail(404); await rec.refresh(); assert.equal(rec.template(), 'ocean');
});
