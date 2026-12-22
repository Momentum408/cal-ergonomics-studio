// Product names and pictures come from the public site's own data files, read once at start.
import {existsSync, readFileSync} from 'node:fs';
import vm from 'node:vm';

export function catalogue(siteRoot) {
  const w = {location: {origin: 'http://site'}, document: {currentScript: {src: 'http://site/spaces/space-data.js'}, addEventListener() {}}};
  w.window = w;
  const context = vm.createContext(w);
  for (const f of ['spaces/space-data.js', 'products/catalog-data.js']) vm.runInContext(readFileSync(siteRoot + f, 'utf8'), context, {timeout: 2000});
  const products = JSON.parse(JSON.stringify(w.calProducts)), spaces = JSON.parse(JSON.stringify(w.calSpaces));
  const families = new Map(JSON.parse(JSON.stringify(w.calCatalog.families)).map(f => [f.id, f])), checked = w.calCatalog.sourced;
  return {
    has: id => Object.hasOwn(products, id),
    // a product that later leaves the catalogue still shows its reference
    product(id) {
      const p = Object.hasOwn(products, id) ? products[id] : {name: id, maker: 'No longer listed', kind: ''};
      const img = p.img ? new URL(p.img, 'http://site/spaces/').pathname : null;
      return {name: p.name, maker: p.maker, kind: p.kind, img};
    },
    list: Object.entries(products).map(([id, p]) => ({id, name: p.name, maker: p.maker, kind: p.kind})).sort((a, b) => a.maker.localeCompare(b.maker) || a.name.localeCompare(b.name)),
    checked, // when the public catalogue's facts and links were last collected
    // What the public product page says and links to. Price lists are left out: this feeds price-free design pages.
    details: remember(id => {
      const f = families.get(id), p = Object.hasOwn(products, id) ? products[id] : null;
      const spec = read(siteRoot + `products/${id}/spec.json`), page = f && existsSync(siteRoot + `products/${id}/index.html`) ? readFileSync(siteRoot + `products/${id}/index.html`, 'utf8') : '';
      const files = documents(page), has = k => files.some(g => g.kind === k);
      return {id, page: f ? `/products/${id}/index.html` : null, category: f?.cat || p?.kind || '', need: f?.need || p?.use || '', choose: f?.choose || p?.when || '', tradeoff: f?.tradeoff || '', summary: f?.summary || p?.text || '', certs: f?.certs || [],
        modelNames: f?.modelNames || [], models: spec?.models || [], source: f?.source || p?.url || '', files, cad: has('CAD'), revit: has('Revit')};
    }),
    // The published facts for the model a configuration names, or null. Only the maker's own code counts, as the product
    // pages and the 3D configurator write it: nothing is matched by likeness, and a code two models share matches neither.
    model(id, cfg) {
      const {models} = this.details(id), named = [cfg?.opts?.find(([k]) => k === 'Model')?.[1], cfg?.spec?.split(' · ')[0]];
      const only = test => { const found = models.filter(test); return found.length === 1 ? found[0] : null; };
      return only(m => named.includes(m.code) || named.includes(current(m.code))) || only(m => [m.code, current(m.code)].some(code => cfg?.title?.endsWith(' ' + code)));
    },
    // chosen options in words: product pages store short codes, and the published list knows their names
    options(id, cfg) {
      const model = (cfg?.opts || []).length ? this.model(id, cfg) : null;
      return (cfg?.opts || []).filter(([k]) => k !== 'Model').map(([k, v]) => [k, model?.options.flatMap(g => g.options).find(o => (o.code || o.label) === v)?.label || v]);
    },
    space: id => Object.hasOwn(spaces, id) ? spaces[id].name : '',
  };
}

// a renamed model is published as "TY67b8 (formerly TY678)", and its current code is the part before the bracket
const current = code => code.replace(/ \(formerly [^()]+\)$/, '');
const read = path => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; } };
const remember = fn => { const kept = new Map(); return id => { if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return fn(''); if (!kept.has(id)) kept.set(id, fn(id)); return kept.get(id); }; };
const plain = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
function documents(page) {
  const section = page.match(/<section class="block" id="resources"[\s\S]*?<\/section>/)?.[0] || '';
  return [...section.matchAll(/<div class="doc-group"><h3>([\s\S]*?)<\/h3>([\s\S]*?)<\/div>/g)].map(([, title, body]) => ({
    kind: plain(title.replace(/<small[\s\S]*?<\/small>/, '')),
    links: [...body.matchAll(/<a href="(https:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(([, href, inner]) => ({href: plain(href), title: plain(inner.replace(/<span class="doc-ext">[\s\S]*$/, '')), type: inner.match(/class="doc-ext">([A-Z0-9]{2,5})\b/)?.[1] || ''}))
      .filter(l => !/pric(e|ing)/i.test(l.title + ' ' + decodeURIComponent(l.href.split('?')[0]).split('/').pop())),
  })).filter(g => g.kind !== 'Pricing' && g.links.length);
}
