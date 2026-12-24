// The shared header, metadata, sitemap and robots, on every public page. node --test tools/site/test/shell.test.mjs
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';

const PY = process.env.PYTHON || 'python3', root = fileURLToPath(new URL('../../../', import.meta.url)), read = p => readFileSync(join(root, p), 'utf8'), {base, index} = JSON.parse(read('tools/site/site.json'));
const walk = d => readdirSync(join(root, d), {withFileTypes: true}).flatMap(e => e.name.startsWith('.') || ['node_modules', 'portal', 'tools', 'docs'].includes(e.name) && !d ? [] : e.isDirectory() ? walk(d + e.name + '/') : e.name.endsWith('.html') ? [d + e.name] : []);
const all = walk(''), embedded = all.filter(p => /^catalogue\/(Catalogue\/tours|Truly Chair Study)\//.test(p)), pages = all.filter(p => !embedded.includes(p)), PRIVATE = ['spaces/spec.html'], open = pages.filter(p => !PRIVATE.includes(p));
const one = (s, re) => { const m = [...s.matchAll(re)]; assert.equal(m.length, 1, `${m.length} × ${re}`); return m[0][1]; };
const facts = new Map(pages.map(p => { const s = read(p), h = s.slice(0, s.indexOf('</head>')); return [p, {s, h, title: one(h, /<title>(.*?)<\/title>/g), desc: one(h, /<meta name="description" content="([^"]*)">/g)}]; }));

test('running the pass again changes nothing', () => { execFileSync(PY, [join(root, 'tools/site/shell.py'), '--check']); assert.ok(pages.length > 130); });
test('every title and description is its own, whole and a sensible length', () => {
  for (const k of ['title', 'desc']) { const seen = new Map(); for (const [p, f] of facts) { assert.ok(!seen.has(f[k]), `${p} and ${seen.get(f[k])} share a ${k}`); seen.set(f[k], p); } }
  for (const [p, f] of facts) { assert.ok(f.title.length >= 12 && f.title.length <= 75, `${p}: title ${f.title.length}`); assert.ok(f.desc.length >= 40 && f.desc.length <= 175, `${p}: description ${f.desc.length}`); assert.match(f.desc, /[.!?…”")]$/, p); }
});
test('every page has exactly one main heading', () => { for (const p of pages) assert.equal((facts.get(p).s.match(/<h1[\s>]/g) || []).length, 1, p); });
test('canonical and preview addresses are absolute, on the configured site, and never carry a query', () => {
  for (const p of open) {
    const {h} = facts.get(p), url = one(h, /<link rel="canonical" href="([^"]*)">/g); assert.equal(url, base + p.replace(/(^|\/)index\.html$/, '$1'));
    assert.equal(one(h, /property="og:url" content="([^"]*)"/g), url); const img = one(h, /property="og:image" content="([^"]*)"/g); assert.ok(img.startsWith(base) && existsSync(join(root, img.slice(base.length))), img);
    assert.doesNotMatch(url + img, /[?#]/); assert.equal(one(h, /name="twitter:card" content="([^"]*)"/g), 'summary_large_image');
  }
});
test('structured data parses, matches the page and claims no price, offer, rating or stock', () => {
  const kinds = new Set();
  for (const p of pages) for (const [, text] of facts.get(p).s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    const d = JSON.parse(text), {s} = facts.get(p); kinds.add(d['@type']); assert.doesNotMatch(text, /"(offers|price|aggregateRating|review|availability)"/, p);
    for (const [, u] of text.matchAll(/"(https?:\/\/[^"]+)"/g)) assert.ok(u === 'https://schema.org' || u.startsWith(base), `${p}: ${u}`);
    if (d['@type'] === 'FAQPage') for (const q of d.mainEntity) assert.ok(s.includes(q.name), `${p}: question is not on the page`);
    if (d['@type'] === 'BreadcrumbList') for (const i of d.itemListElement) assert.ok(existsSync(join(root, i.item.slice(base.length), 'index.html')), i.item);
  }
  assert.deepEqual([...kinds].sort(), ['BreadcrumbList', 'FAQPage', 'FurnitureStore', 'Product', 'WebSite']);
});
test('sitemap lists each public page once, and nothing private, embedded, made up or query-specific', () => {
  const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]); assert.equal(new Set(urls).size, urls.length);
  assert.deepEqual(urls.sort(), open.map(p => base + p.replace(/(^|\/)index\.html$/, '$1')).sort()); assert.ok(!urls.some(u => /\/(portal|tools|docs)\/|spec\.html|tours|Study|[?#]/.test(u)));
  for (const p of [...PRIVATE, ...embedded]) assert.match(read(p), /<meta name="robots" content="noindex">/, p);
  for (const p of open) assert.equal(/name="robots" content="noindex"/.test(facts.get(p).h), !index, p);
  assert.match(read('robots.txt'), /Disallow: \S*\/portal\//); assert.equal(/Sitemap:/.test(read('robots.txt')), index);
});
test('every page has the same menu, one current entry at most, and no link to a login that is not there', () => {
  const labels = 'Product Library,Product Catalog,3D Studio,Manufacturers,Spaces,Resources,Showroom,About,Start a Project';
  for (const p of pages) {
    const {s} = facts.get(p), head = one(s, /(<header class="site-head[\s\S]*?<\/header>)/g), nav = head.slice(head.indexOf('<nav'), head.indexOf('</nav>'));
    assert.equal([...nav.matchAll(/<a[^>]*>([^<]*)<\/a>/g)].map(m => m[1]).join(), labels, p); assert.ok((nav.match(/aria-current/g) || []).length === (p === 'index.html' ? 0 : 1), p + ' current');
    assert.doesNotMatch(s, /href="[^"]*(\/portal\/|login|sign-?in)/i, p);
    for (const [, href] of head.matchAll(/href="([^"]*)"/g)) if (!/^(https:|#)/.test(href)) assert.ok(existsSync(join(root, dirname(p), decodeURIComponent(href.split(/[?#]/)[0]))), `${p}: ${href}`);
  }
});
test('launch: one setting moves every address, and a working copy can not be indexed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cal-shell-')); try {
    for (const p of ['tools/site/shell.py', 'assets/shell.css', 'assets/shell.js', 'assets/share', 'index.html', 'products/truly/index.html', 'spaces/spec.html']) { mkdirSync(dirname(join(dir, p)), {recursive: true}); cpSync(join(root, p), join(dir, p), {recursive: true}); }
    const go = c => { writeFileSync(join(dir, 'tools/site/site.json'), JSON.stringify(c)); return spawnSync(PY, [join(dir, 'tools/site/shell.py')], {encoding: 'utf8'}); };
    for (const b of [base, 'https://localhost/', 'https://127.0.0.1/']) assert.equal(go({base: b, index: true}).status, 1, b); assert.equal(go({base: 'http://example.test/', index: true}).status, 1); assert.equal(go({base: 'https://example.test', index: true}).status, 1);
    assert.equal(go({base: 'https://furniture.example/', index: true}).status, 0); const t = readFileSync(join(dir, 'products/truly/index.html'), 'utf8'); assert.ok(!t.includes(base)); assert.match(t, /rel="canonical" href="https:\/\/furniture\.example\/products\/truly\/"/); assert.doesNotMatch(t, /noindex/);
    assert.match(readFileSync(join(dir, 'spaces/spec.html'), 'utf8'), /noindex/); assert.match(readFileSync(join(dir, 'robots.txt'), 'utf8'), /Disallow: \/portal\/\n\nSitemap: https:\/\/furniture\.example\/sitemap\.xml/);
  } finally { rmSync(dir, {recursive: true}); }
});
