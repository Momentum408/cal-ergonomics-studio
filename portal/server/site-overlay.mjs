// Lays what the website editors have published over the public site as it is served. The site's own files are never
// edited: with no changes every page goes out exactly as it is on disk, and undoing a catalog brings that back.
// One change reaches every catalogue: the product library, the maker's page, both kinds of scroll catalog, the lists of
// catalogs, the product's own page, the project board and the dashboard.
import {esc} from './html.mjs';
import {ROOMS, roomPhoto} from './room-photo.mjs';
import {pageAt, rewrite} from './site-pages.mjs';

// Runs here and, sent as text after catalog-data.js, in the visitor's browser. It can use nothing from outside itself.
export function layOver(w, changes) {
  const {families} = w.calCatalog, sections = {};
  for (const f of families) if (w.calSectionOf[f.id]) sections[f.cat] = w.calSectionOf[f.id][0];
  for (const c of changes) {
    const at = families.findIndex(f => f.id === c.id), o = families[at], f = {...c.data}, p = w.calProducts[c.id];
    if (!c.edited) continue;
    if (c.status === 'retired') {
      if (at >= 0) families.splice(at, 1);
      delete w.calSectionOf[c.id];
      w.calProducts[c.id] = {...(p || {maker: f.maker, name: f.name, kind: f.cat, img: f.img ? '../products/' + f.img : '', text: f.summary || f.choose}), retired: true};
      continue;
    }
    const names = new Set((f.modelNames || []).map(n => n.toLowerCase())), added = (f.items || []).filter(i => !names.has(i.name.toLowerCase()));
    f.modelNames = [...f.modelNames || [], ...added.map(i => i.name)];
    f.mi = [...f.mi || [], ...added.map(i => [i.size || '', ''])];
    f.models = Math.max((f.models || 0) + added.length, f.modelNames.length);
    if (at >= 0) families[at] = f;
    else { let last = families.length - 1; while (last >= 0 && families[last].makerSlug !== f.makerSlug) last--; families.splice(last < 0 ? families.length : last + 1, 0, f); }
    w.calSectionOf[c.id] = [sections[f.cat] || w.calSectionOf[c.id]?.[0], c.id];
    const text = f.summary || f.choose;
    w.calProducts[c.id] = !p ? {maker: f.maker, name: f.name, kind: f.cat, img: f.img ? '../products/' + f.img : '', url: `../products/${c.id}/index.html`, cat: `products/${c.id}/index.html`, text}
      : {...p, ...(f.name !== o?.name && {name: f.name}), ...(f.img !== o?.img && {img: '../products/' + f.img}), ...((f.summary !== o?.summary || f.choose !== o?.choose) && {text}), ...(f.cat !== o?.cat && {kind: f.cat})};
  }
}

const E = '(?:(?!</li>)[\\s\\S])*'; // inside one list item
const tm = s => esc(s).replace(/[®™]/g, c => `<sup class="tm">${c}</sup>`);
const amp = s => esc(s).replace(/&#39;/g, "'"); // the site's own files leave apostrophes as they are
const families = n => `${n} ${n === 1 ? 'family' : 'families'}`;
const first = s => /^[\s\S]*?[.!?](?=\s|$)/.exec(s || '')?.[0] || s || '';
export const blurb = f => { const s = f.summary ? first(f.summary) : first(f.choose).replace(/^Choose (?:[^.]*? )?for /i, ''); return s ? s[0].toUpperCase() + s.slice(1) : ''; };
const alt = f => f.name.startsWith(f.maker) ? f.name : `${f.maker} ${f.name}`;
const img = (f, cls, root, more = ' loading="lazy" decoding="async"') => `<img class="${cls} ${f.kind || 'photo'}" src="${root}${esc(f.img)}" width="${f.w || 900}" height="${f.h || 900}" alt="${esc(alt(f))}"${more}>`;
const count = f => f.models ? `${f.models} ${f.models === 1 ? 'model' : 'models'}` : '';
const meta = f => amp(f.cat) + (count(f) ? ' · ' + count(f) : '');

export function siteOverlay(data, base, changes, sliders = [], pages = {}) {
  // data: the site's data with the changes laid over it. base: the same from the files alone.
  const now = new Map(data.calCatalog.families.map(f => [f.id, f])), old = new Map(base.calCatalog.families.map(f => [f.id, f]));
  // added here and taken off again: the address still answers, with the name and nothing else
  const left = new Map(changes.filter(c => c.status === 'retired' && !old.has(c.id)).map(({data: d}) => [d.id, {id: d.id, name: d.name, maker: d.maker, makerSlug: d.makerSlug, cat: d.cat, img: '', kind: '', summary: '', choose: '', need: '', source: '', models: 0, items: []}]));
  const touched = new Map(changes.filter(c => c.edited && (now.has(c.id) || old.has(c.id))).map(c => [c.id, c])), all = [...now.values()];
  const section = f => data.calSectionOf[f.id]?.[0], added = all.filter(f => !old.has(f.id));
  const inSection = slug => all.filter(f => section(f) === slug), byMaker = slug => all.filter(f => f.makerSlug === slug);
  const moved = (f, k) => JSON.stringify(f[k] ?? '') !== JSON.stringify(old.get(f.id)?.[k] ?? '');

  // ---------- the pieces pages share ----------
  const newCard = (f, root, level = 'h2', maker = true) => `<li class="card" data-id="${f.id}" data-cat="${esc(f.cat)}"><a href="${root}${f.id}/index.html">
      <div class="card-media">${f.img ? img(f, 'card-img', root) : '<span class="noimg">Photos on request</span>'}</div>
      ${maker ? `<p class="card-maker">${esc(f.maker)}</p>` : ''}<${level} class="card-name">${tm(f.name)}</${level}>${maker ? `<p class="card-meta">${meta(f)}</p>` : ''}</a></li>`;
  function cards(html, root) {
    for (const [id] of touched) {
      const f = now.get(id);
      html = html.replace(new RegExp(`<li class="card" data-id="${id}"${E}</li>`, 'g'), li => {
        if (!f) return '';
        if (moved(f, 'cat')) li = li.replace(/data-cat="[^"]*"/, () => `data-cat="${esc(f.cat)}"`);
        if (moved(f, 'img')) li = li.replace(/(<div class="card-media">)[\s\S]*?(<\/div>)/, (_, a, b) => a + img(f, 'card-img', root) + b);
        if (moved(f, 'name')) li = li.replace(/(class="card-name">)[\s\S]*?(<\/h\d>)/, (_, a, b) => a + tm(f.name) + b);
        if (moved(f, 'cat') || moved(f, 'models')) li = li.replace(/(<p class="card-meta">)[\s\S]*?(<\/p>)/, (_, a, b) => a + meta(f) + b);
        return li;
      });
    }
    return html;
  }
  const append = (html, attr, items) => html.replace(new RegExp(`(<ul class="grid[^>]*${attr}[^>]*>)([\\s\\S]*?)(</ul>)`), (_, a, list, b) => a + list + items.join('') + b);

  // ---------- one page each ----------
  function library(html) {
    html = append(cards(html, ''), 'data-grid', added.map(f => newCard(f, '')));
    html = html.replace(/(data-count>)\d+ families/, `$1${families(all.length)}`).replace(/\d+ families and \d+ models/g, `${families(all.length)} and ${all.reduce((n, f) => n + f.models, 0)} models`);
    return html.replace(/(data-gchip="([\w-]+)">[^<]*<span>)\d+/g, (_, a, slug) => a + inSection(slug).length);
  }
  function maker(html, slug) {
    const list = byMaker(slug), cats = [...new Set(list.map(f => f.cat))];
    html = append(cards(html, '../../products/'), 'data-mk-grid', added.filter(f => f.makerSlug === slug).map(f => newCard(f, '../../products/', 'h2', false)));
    html = html.replace(/(class="lib-meta mk-meta">)\d+ famil(?:y|ies)/, `$1${families(list.length)}`);
    return html.replace(/(<nav class="mk-cats"[^>]*>)[\s\S]*?(<\/nav>)/, (_, a, b) => a + `<button type="button" data-mk-cat="" aria-pressed="true">All <span>${list.length}</span></button>` + cats.map(c => `<button type="button" data-mk-cat="${esc(c)}" aria-pressed="false">${amp(c)} <span>${list.filter(f => f.cat === c).length}</span></button>`).join('') + b);
  }
  const makers = html => html.replace(/(<a class="mk-flip" href="([\w-]+)\/index\.html">[\s\S]*?<p class="card-meta">)\d+ famil(?:y|ies)/g, (_, a, slug) => a + families(byMaker(slug).length));
  const size = slug => (inSection(slug).length || byMaker(slug).length);
  const catalogs = html => html.replace(/(<li><a href="([\w-]+)\/index\.html">(?:(?!<\/li>)[\s\S])*?<span class="sc-ix-n">)\d+ famil(?:y|ies)/g, (_, a, slug) => a + families(size(slug)));

  // A scroll catalog is taken apart into its stops, changed, and put back together, so the picture, the list of names,
  // the menu, the counter and the grid below always agree.
  function scroll(html, slug) {
    const isMaker = byMaker(slug).length > 0 || base.calCatalog.families.some(f => f.makerSlug === slug), want = isMaker ? byMaker(slug) : inSection(slug), wanted = new Map(want.map(f => [f.id, f]));
    const json = /(<script type="application\/json" data-sc-data>)([\s\S]*?)(<\/script>)/.exec(html), figs = [...html.matchAll(/<figure class="sc-item (\w+)"[^>]*>([\s\S]*?)<\/figure>/g)], grid = /(<ul class="sc-cards">)([\s\S]*?)(<\/ul>)/.exec(html);
    if (!json || !grid || !want.length) return html;
    const lis = grid[2].match(/<li>[\s\S]*?<\/li>/g) || [];
    let stops = JSON.parse(json[2]).map((d, i) => ({d, kind: figs[i]?.[1], pic: figs[i]?.[2], li: lis[i]}));
    if (stops.length !== figs.length || stops.length !== lis.length) return html;
    const picture = f => f.img ? `<img src="../../${esc(f.img)}" width="${f.w || 900}" height="${f.h || 900}" alt="${esc(alt(f))}" decoding="async">` : `<span class="sc-noimg">${esc(f.name)}<small>Photos on request from ${esc(f.maker)}</small></span>`;
    const tile = f => `<li><a href="../../${f.id}/index.html"><span class="sc-c-img">${f.img ? `<img src="../../${esc(f.img)}" alt="" width="${f.w || 900}" height="${f.h || 900}" loading="lazy" decoding="async">` : ''}</span><span class="sc-c-maker">${esc(f.maker)}</span><span class="sc-c-name">${esc(f.name)}</span></a></li>`;
    const facts = f => f.models ? [`${f.models} ${f.models === 1 ? 'item' : 'items'}`] : [];
    const fresh = f => ({d: {id: f.id, name: f.name, maker: f.maker, cat: f.cat, src: f.source || '', text: blurb(f), facts: facts(f)}, kind: f.img ? f.kind || 'photo' : 'none', pic: picture(f), li: tile(f)});
    stops = stops.filter(s => wanted.has(s.d.id)).map(s => {
      const f = wanted.get(s.d.id); if (!touched.has(f.id)) return s;
      const d = {...s.d, name: f.name, cat: f.cat, src: f.source || ''}, out = {...s, d};
      if (moved(f, 'summary') || moved(f, 'choose')) d.text = blurb(f);
      if (moved(f, 'models')) d.facts = [...facts(f), ...d.facts.filter(x => !/^\d+ (models|items?)$/.test(x))].slice(0, 3);
      if (moved(f, 'img')) Object.assign(out, {kind: f.kind || 'photo', pic: picture(f), li: tile(f)}); else if (moved(f, 'name')) out.li = s.li.replace(/(class="sc-c-name">)[^<]*/, (_, a) => a + esc(f.name));
      return out;
    });
    for (const f of want) if (!stops.some(s => s.d.id === f.id)) { const at = stops.findLastIndex(s => s.d.cat === f.cat); stops.splice(at < 0 ? stops.length : at + 1, 0, fresh(f)); }
    const n = stops.length, now0 = stops[0].d, cats = [...new Set(stops.map(s => s.d.cat))];
    const eager = s => s.replace(/ data-src=/, ' src=').replace(/ data-srcset=/, ' srcset='), lazy = s => /<img[^>]* src=/.test(s) ? s.replace(/ src=/, ' data-src=').replace(/ srcset=/, ' data-srcset=').replace(' fetchpriority="high"', '') : s;
    const put = (re, fn) => { html = html.replace(re, fn); };
    put(/(<div class="sc-lineup">)[\s\S]*?(<\/div>)/, (_, a, b) => a + stops.map((s, i) => `<figure class="sc-item ${s.kind}" data-i="${i}" aria-hidden="${i ? 'true' : 'false'}">${i < 2 ? eager(s.pic) : lazy(s.pic)}</figure>`).join('') + b);
    put(/(<nav class="sc-names"[^>]*>)[\s\S]*?(<\/nav>)/, (_, a, b) => a + stops.map((s, i) => `<button type="button" data-go="${i}" aria-current="${i ? 'false' : 'true'}">${esc(s.d.name)}</button>`).join('') + b);
    put(/(<select data-sc-jump>)[\s\S]*?(<\/select>)/, (_, a, b) => a + stops.map((s, i) => `<option value="${i}">${esc(s.d.name)}</option>`).join('') + b);
    put(/(<ul class="sc-cards">)[\s\S]*?(<\/ul>)/, (_, a, b) => a + stops.map(s => s.li).join('') + b);
    put(/(<script type="application\/json" data-sc-data>)[\s\S]*?(<\/script>)/, (_, a, b) => a + JSON.stringify(stops.map(s => s.d)).replace(/</g, '\\u003c') + b);
    put(/style="--n:\d+"/, () => `style="--n:${n}"`);
    put(/(data-sc-count>)[^<]*/, (_, a) => a + (isMaker ? `1 / ${n}` : `1 of ${n}`));
    put(/(id="all">All )\d+( [\s\S]*?) famil(?:y|ies)/, (_, a, b) => a + n + b + (n === 1 ? ' family' : ' families'));
    put(/(content="[^"]*?)\b\d+ product families/g, (_, a) => `${a}${n} product ${n === 1 ? 'family' : 'families'}`);
    // the first stop is written into the page for people and search engines that don't run scripts
    put(/(<span data-sc-name>)[\s\S]*?(<\/span>)/, (_, a, b) => a + tm(now0.name) + b);
    put(/(data-sc-text>)[^<]*/, (_, a) => a + esc(now0.text)); put(/(data-sc-link href=")[^"]*/, (_, a) => `${a}../../${now0.id}/index.html`); put(/(data-sc-add=")[^"]*/, (_, a) => a + now0.id);
    put(/(data-sc-facts>)[\s\S]*?(<\/ul>)/, (_, a, b) => a + now0.facts.map(x => `<li>${esc(x)}</li>`).join('') + b);
    put(/(data-sc-cat>)[^<]*/, (_, a) => a + esc(isMaker ? now0.cat : `${now0.maker} · ${now0.cat.replace(/ seating$/, '')}`));
    if (isMaker && cats.length > 1) {
      const pills = cats.map(c => `<button type="button" data-sc-cat-go="${esc(c)}" aria-pressed="${c === now0.cat}">${esc(c.replace(/ seating$/, ''))}</button>`).join('');
      if (/<nav class="sc-cats"/.test(html)) put(/(<nav class="sc-cats"[^>]*>)[\s\S]*?(<\/nav>)/, (_, a, b) => a + pills + b); else put(/(<span class="sc-mk-name">[^<]*<\/span>)/, (_, a) => `${a}<nav class="sc-cats" aria-label="Jump to a category">${pills}</nav>`);
    }
    return html;
  }
  const menus = html => html.replace(/(<option value="\.\.\/([\w-]+)\/index\.html">[^<(]*\()\d+\)/g, (_, a, slug) => `${a}${size(slug)})`).replace(/(<li><a href="\.\.\/([\w-]+)\/index\.html">[^<]*<span>)\d+/g, (_, a, slug) => a + size(slug));

  // ---------- a product's own page ----------
  const link = (f, i) => i.url || f.source, hostOf = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
  const slugOf = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const model = (f, i) => `<li class="model" id="m-${slugOf(i.name)}">
          ${i.img ? `<div class="model-img"><img class="m-img photo" src="../${esc(i.img)}" width="${i.w || 900}" height="${i.h || 900}" alt="${esc(`${f.maker} ${i.name}`)}" loading="lazy" decoding="async"></div>` : ''}
          <div class="model-text"><h3 class="model-name">${tm(i.name)}</h3>${i.size ? `<p class="model-size">${esc(i.size)}</p>` : ''}
          <details class="mrow"><summary>About this model</summary>
          ${i.text ? `<p>${esc(i.text)}</p>` : ''}<p class="model-links"><button class="textlink" type="button" data-add="${f.id}" data-model="${esc(i.name)}">Save ${esc(i.name)} to board</button>${link(f, i) ? `<a class="textlink" href="${esc(link(f, i))}" rel="noopener" target="_blank">Manufacturer page<span class="vh"> for ${esc(i.name)} (opens on ${esc(hostOf(link(f, i)))})</span> ↗</a>` : ''}</p></details></div></li>`;
  function models(html, f) {
    let more = f.items || [];
    html = html.replace(new RegExp(`<li class="model"${E}</li>`, 'g'), li => {
      const name = /class="model-name">([\s\S]*?)<\/h3>/.exec(li)?.[1].replace(/<[^>]+>/g, ''), i = more.find(x => amp(x.name).toLowerCase() === name?.toLowerCase());
      if (!i) return li;
      more = more.filter(x => x !== i);
      if (i.text) li = li.replace(/(<details class="mrow">[\s\S]*?<\/summary>\s*)(<p>[\s\S]*?<\/p>)?/, (_, a) => `${a}<p>${esc(i.text)}</p>`);
      if (i.size) li = li.replace(/(<\/h3>)/, a => `${a}<p class="model-size">${esc(i.size)}</p>`);
      if (i.img) li = li.replace(/<img class="m-img[^>]*>/, () => `<img class="m-img photo" src="../${esc(i.img)}" width="${i.w || 900}" height="${i.h || 900}" alt="${esc(`${f.maker} ${i.name}`)}" loading="lazy" decoding="async">`);
      return li;
    });
    if (!more.length) return html;
    const list = more.map(i => model(f, i)).join('');
    if (/<ul class="models mlist">/.test(html)) return html.replace(/(<ul class="models mlist">[\s\S]*?)(<\/ul>)/, (_, a, b) => a + list + b).replace(/(id="models-title">Models <span class="count">\()\d+/, (_, a) => a + f.models);
    const had = /id="models"/.test(html), block = `<section class="block" id="${had ? 'more-models' : 'models'}" aria-labelledby="added-title"><div class="block-head"><h2 id="added-title">${had ? 'Also in this line' : 'Models'} <span class="count">(${more.length})</span></h2></div>
      <ul class="models mlist">${list}</ul></section>`;
    return html.replace(/(?=<section class="block" id="resources")/, () => block);
  }
  const about = f => first(f.summary || f.choose);
  function product(html, f) {
    const put = (re, fn) => { html = html.replace(re, fn); };
    if (moved(f, 'name')) {
      const was = esc(old.get(f.id).name), name = esc(f.name);
      put(/<title>[\s\S]*?<\/title>/, () => `<title>${name} · ${esc(f.maker)} · Cal Ergonomics</title>`); put(/(property="og:title" content=")[^"]*/, (_, a) => `${a}${name} · ${esc(f.maker)} · Cal Ergonomics`);
      put(/(<h1 id="pp-title">)[\s\S]*?(<\/h1>)/, (_, a, b) => a + tm(f.name) + b); put(/(<li aria-current="page">)[\s\S]*?(<\/li>)/, (_, a, b) => a + tm(f.name) + b);
      put(/<aside aria-label="Quick actions"[\s\S]*?<\/aside>/, s => s.replaceAll(was, name)); put(/subject=Quote request: [^"]*/g, () => `subject=Quote request: ${esc(f.maker)} ${name}`);
    }
    if (moved(f, 'summary') || moved(f, 'choose')) { put(/(<p class="lede">)[\s\S]*?(<\/p>)/, (_, a, b) => a + esc(about(f)) + b); put(/((?:name|property)="(?:og:)?description" content=")[^"]*/g, (_, a) => a + esc(about(f))); }
    if (moved(f, 'need')) put(/(<dt>Best for<\/dt><dd>)[\s\S]*?(<\/dd>)/, (_, a, b) => a + esc(f.need.replace(/\.$/, '')) + b);
    if (moved(f, 'img') && f.img) {
      put(/<img class="stage-img[^>]*>/, () => `<img class="stage-img ${f.kind || 'photo'}" src="../${esc(f.img)}" width="${f.w}" height="${f.h}" alt="${esc(alt(f))}" fetchpriority="high">`); put(/class="stage-view \w+"/, () => `class="stage-view ${f.kind || 'photo'}"`);
      put(/(<ul class="thumbs"[^>]*>)([\s\S]*?)(<\/ul>)/, (_, a, list, b) => a + thumb(f) + list.replace(/data-i="(\d+)" data-group="product"/g, (_, i) => `data-i="${+i + 1}" data-group="product"`) + b); put(/(data-tab="product">[^<]*<span>)(\d+)/, (_, a, n) => a + (+n + 1)); put(/(data-caption>)[^<]*/, (_, a) => a + esc(f.name));
    }
    put(/(<script type="application\/ld\+json">)(\{[^\n]*?"@type": ?"Product"[^\n]*?\})(<\/script>)/, (all, a, body, b) => { try { const d = JSON.parse(body); return a + JSON.stringify({...d, name: f.name, category: f.cat, description: about(f), ...(moved(f, 'img') && f.img && d.url && {image: new URL('../' + f.img, d.url).href})}).replace(/</g, '\\u003c') + b; } catch { return all; } });
    return models(html, f);
  }
  const thumb = f => `<li><button type="button" class="thumb ${f.kind || 'photo'}" data-i="0" data-group="product" data-full="../${esc(f.img)}" data-w="${f.w}" data-h="${f.h}" data-kind="${f.kind || 'photo'}" data-label="${esc(f.name)}" aria-label="Show ${esc(f.name)}"><img src="../${esc(f.img)}" alt="" width="${f.w}" height="${f.h}" loading="lazy" decoding="async"></button></li>`;
  // A product that has no page of its own yet borrows the header, footer and viewers of one that has, and nothing else.
  function newProduct(html, f, like) {
    const from = [[alt(like), alt(f)], [like.name, f.name], [`/products/${like.id}/`, `/products/${f.id}/`]].map(([a, b]) => [esc(a), esc(b)]);
    const swap = s => from.reduce((t, [a, b]) => t.replaceAll(a, b), s), name = esc(f.name), mk = esc(f.maker), top = html.slice(0, html.indexOf('<main')), end = html.slice(html.indexOf('</main>') + 7);
    const related = all.filter(x => x.id !== f.id && (x.makerSlug === f.makerSlug || x.cat === f.cat)).sort((a, b) => (b.cat === f.cat) - (a.cat === f.cat) || (b.makerSlug === f.makerSlug) - (a.makerSlug === f.makerSlug)).slice(0, 4), ask = `mailto:support@omcal.com?subject=${esc(`Quote request: ${f.maker} ${f.name}`)}`;
    const headPart = top.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${name} · ${mk} · Cal Ergonomics</title>`).replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '').replace(/(property="og:title" content=")[^"]*/, (_, a) => `${a}${name} · ${mk} · Cal Ergonomics`)
      .replace(/((?:name|property)="(?:og:)?description" content=")[^"]*/g, (_, a) => a + esc(about(f) || `${f.name} from ${f.maker}.`));
    const main = `<main id="main" class="pp" data-family="${f.id}">
    <nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="../index.html">Products</a></li><li><a href="../../manufacturers/${f.makerSlug}/index.html">${mk}</a></li><li aria-current="page">${tm(f.name)}</li></ol><a class="crumb-back" href="../../manufacturers/${f.makerSlug}/index.html">← ${mk}</a></nav>
    <section class="pp-hero" aria-labelledby="pp-title" data-hero>
      <div class="pp-hero-media">${f.img ? `<div class="stage" data-stage data-group="product"><div class="stage-main"><button type="button" class="stage-view ${f.kind || 'photo'}" data-lightbox aria-label="Open full-screen photo viewer"><img class="stage-img ${f.kind || 'photo'}" src="../${esc(f.img)}" width="${f.w}" height="${f.h}" alt="${esc(alt(f))}" fetchpriority="high"><span class="zoom-lens" aria-hidden="true"></span></button><div class="zoom-pane" aria-hidden="true"></div><p class="stage-caption" aria-live="polite" data-caption>${name}</p><div class="stage-tools"><button type="button" class="stage-full" data-lightbox><span aria-hidden="true">⤢</span> Full screen</button></div></div><ul class="thumbs" data-thumbs aria-label="Photos">${thumb(f)}</ul></div>` : '<div class="doc-none"><p>Photos on request.</p></div>'}</div>
      <div class="pp-hero-text"><h1 id="pp-title">${tm(f.name)}</h1>${about(f) ? `<p class="lede">${esc(about(f))}</p>` : ''}
        ${f.need ? `<dl class="facts"><div class="f-wide"><dt>Best for</dt><dd>${esc(f.need.replace(/\.$/, ''))}</dd></div></dl>` : ''}
        <div class="hero-actions"><button class="btn" type="button" data-add="${f.id}">Save to project board</button><a class="btn ghost" href="${ask}" data-quote>Request a quote</a></div><p class="hero-msg" role="status" data-hero-msg></p></div>
    </section>
    <div class="pp-body"><div class="pp-main"><section class="block" id="resources" aria-labelledby="res-title"><h2 id="res-title">Specifications on request</h2>
        <div class="doc-none"><p>Ask your Cal rep for ${mk}’s current catalog, finish samples and project specifications.</p><p class="doc-none-act"><a class="btn small ghost" href="mailto:support@omcal.com?subject=${esc(`Specifications request: ${f.name}`)}">Request specifications</a>${f.source ? `<a class="textlink" href="${esc(f.source)}" rel="noopener" target="_blank">Manufacturer website ↗<span class="vh"> (${esc(hostOf(f.source))})</span></a>` : ''}</p></div></section></div></div>
    ${related.length ? `<section class="related" aria-labelledby="rel-title"><h2 id="rel-title">Related products</h2><ul class="grid">${related.map(x => newCard(x, '../', 'h3')).join('')}</ul></section>` : ''}
    <section class="related recent" aria-labelledby="recent-title" data-recent hidden><h2 id="recent-title">Recently viewed</h2><ul class="grid" data-recent-list></ul></section>
  </main>`;
    return models(swap(headPart) + main + swap(end).replaceAll(`data-add="${like.id}"`, `data-add="${f.id}"`).replace(/(<aside aria-label="Quick actions"[\s\S]*?<p>)[^<]*/, (_, a) => `${a}${mk} · ${name}`).replace(/<dialog class="(?:dimsbox|viewer3d)"[\s\S]*?<\/dialog>\s*/g, '').replace(/(data-sticky[\s\S]*?)href="mailto:[^"]*"/, (_, a) => `${a}href="${ask}"`), f);
  }
  // Old links and boards keep working: the page stays, says so, and offers no way to add it to a project.
  const gone = html => html.replace(/<button\b[^>]*data-(?:add|compare)="[^"]*"[^>]*>[\s\S]*?<\/button>/g, '').replace(/<a class="btn" href="#builder">[\s\S]*?<\/a>/, '').replace(/(<h1 id="pp-title">[\s\S]*?<\/h1>)/, a => `${a}<p class="lede"><strong>No longer in Cal’s catalogue.</strong> Your Cal rep can suggest what replaces it.</p>`);

  // ---------- interactive photos ----------
  // Each has its own page, shows on the page of every maker and product in it, and is listed under Spaces.
  const rooms = sliders.map(r => ({...r, has: new Set(r.data.spots.flatMap(s => s.products).filter(id => now.has(id)))})).filter(r => r.has.size), room = new Map(rooms.map(r => [r.slug, r]));
  const drawn = (r, root) => roomPhoto(r.data, {key: r.slug, find: id => now.get(id), photo: i => `${root}products/${i}`, image: i => `${root}products/${i}`, link: f => `${root}products/${f.id}/index.html`});
  const roomHead = html => html.replace('</head>', () => '<link rel="stylesheet" href="/portal/assets/room-photo.css"></head>').replace(/<\/body>(?![\s\S]*<\/body>)/i, () => '<script type="module" src="/portal/assets/room-photo.js"></script></body>');
  function withRooms(html, mine, before) {
    const list = rooms.map(r => [r, [...r.has].filter(id => mine(now.get(id))).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([r]) => r); if (!list.length) return html;
    const more = list.slice(1), block = `<section class="related rp-block" aria-labelledby="rp-title"><h2 id="rp-title">${esc(list[0].data.title)}</h2>${drawn(list[0], '../../')}${more.length ? `<p class="rp-more">More rooms: ${more.map(r => `<a href="../../rooms/${r.slug}/index.html">${esc(r.data.title)}</a>`).join(', ')}</p>` : ''}</section>`;
    return roomHead(html.replace(before, m => block + m));
  }
  const like = r => now.get([...r.has][0]).makerSlug;
  function roomPage(html, r) {
    const d = r.data, title = esc(d.title), top = html.slice(0, html.indexOf('<main')), end = html.slice(html.indexOf('</main>') + 7);
    const main = `<main id="main" class="lib"><nav class="crumbs" aria-label="Breadcrumb"><ol><li><a href="../../spaces/index.html">Spaces</a></li><li aria-current="page">${title}</li></ol><a class="crumb-back" href="../../spaces/index.html">← Spaces</a></nav>
    <section class="lib-head" aria-labelledby="room-title"><div class="mk-id"><h1 id="room-title">${title}</h1>${ROOMS[d.room] && d.room !== 'other' ? `<p class="mk-sub">${esc(ROOMS[d.room])}</p>` : ''}<p class="lib-meta">Slide to see each piece, then open it in the catalog.</p></div></section>
    <section class="rp-block" aria-label="${title}">${drawn(r, '../../')}</section></main>`;
    const headPart = top.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${title} · Cal Ergonomics</title>`).replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '').replace(/(property="og:title" content=")[^"]*/, (_, a) => `${a}${title} · Cal Ergonomics`)
      .replace(/((?:name|property)="(?:og:)?description" content=")[^"]*/g, (_, a) => a + esc(d.alt)).replace(/((?:rel="canonical" href|property="og:url" content)="[^"]*?)\/manufacturers\/[\w-]+\//g, (_, a) => `${a}/rooms/${r.slug}/`).replace(' aria-current="true"', '');
    return roomHead(headPart + main + end.replace(/<script>\s*\(\(\) => \{\s*const pills[\s\S]*?<\/script>/, ''));
  }
  const spaces = html => !rooms.length ? html : html.replace(/(?=<p class="spaces-note">)/, () => `<h2 class="rp-more">More rooms</h2><div class="featured-sectors">${rooms.map(r => `<article id="room-${r.slug}"><img loading="lazy" src="../products/${esc(r.data.img)}" width="${r.data.w}" height="${r.data.h}" alt="${esc(r.data.alt)}"><h2>${esc(r.data.title)}</h2><p>${r.data.spots.length === 1 ? '1 piece' : `${r.data.spots.length} pieces`} you can open in the catalog.</p><a href="../rooms/${r.slug}/index.html">Look around the room</a></article>`).join('')}</div>`);

  return {
    on: touched.size + left.size + rooms.length + Object.keys(pages).length > 0,
    // the page to start from for an address that has no file of its own
    borrows(path) { const r = room.get(/^\/rooms\/([a-z0-9-]+)\/(?:index\.html)?$/.exec(path)?.[1]); if (r) return `/manufacturers/${like(r)}/index.html`; const id = /^\/products\/([a-z0-9-]+)\/(?:index\.html)?$/.exec(path)?.[1], f = now.get(id) || left.get(id); return f && !old.has(f.id) ? `/products/${likeOf(f).id}/index.html` : null; },
    // draft: an editor's preview, whose own words are already in place
    page(path, html, {draft} = {}) {
      path = path.replace(/index\.html$/, '');
      let m;
      const own = pageAt(path); if (own && !draft) html = rewrite(own, html, pages[own.id]);
      if (path === '/spaces/') return spaces(html);
      if ((m = /^\/rooms\/([\w-]+)\/$/.exec(path))) return room.has(m[1]) ? roomPage(html, room.get(m[1])) : html;
      if (path === '/products/') return library(html);
      if (path === '/manufacturers/') return makers(html);
      if (path === '/products/sections/') return catalogs(html);
      if ((m = /^\/manufacturers\/([\w-]+)\/$/.exec(path))) return withRooms(maker(html, m[1]), f => f.makerSlug === m[1], /<\/main>/);
      if ((m = /^\/products\/sections\/([\w-]+)\/$/.exec(path))) return menus(scroll(html, m[1]));
      if ((m = /^\/products\/([\w-]+)\/$/.exec(path))) {
        const f = now.get(m[1]), off = left.get(m[1]);
        if (off) return gone(newProduct(html, off, likeOf(off)));
        const seen = page => withRooms(page, x => x.id === m[1], /<section class="related" aria-labelledby="rel-title"|<\/main>/);
        if (f && !old.has(f.id)) return seen(newProduct(html, f, likeOf(f)));
        html = cards(html, '../');
        return !touched.has(m[1]) ? seen(html) : f ? seen(product(html, f)) : gone(html);
      }
      return html;
    },
    script: () => `\n;(${layOver})(window, ${JSON.stringify(changes.filter(c => c.edited).map(({id, status, data, edited}) => ({id, status, data, edited}))).replace(/</g, '\\u003c')});\n`,
  };
  // a plain page: no models, no configurator
  function likeOf(f) { const plain = base.calCatalog.families.filter(x => !x.models && x.img && x.makerSlug !== 'om-seating'); return plain.find(x => x.makerSlug === f.makerSlug) || plain[0]; }
}
