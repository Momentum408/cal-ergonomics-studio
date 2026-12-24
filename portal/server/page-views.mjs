// Changing the website's own pages: the list, the words and photos of one page, and a preview.
import {html, plural, when} from './html.mjs';
import {badge, siteTabs} from './layout.mjs';
import {back, err, head} from './sales-views.mjs';

const P = '/portal/website/pages', hidden = (name, value) => html`<input type="hidden" name="${name}" value="${value ?? ''}">`, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), count = d => Object.keys(d).length;
const state = r => !r || !count(r.draft) && !count(r.live) ? badge('Live, original version') : !same(r.draft, r.live) ? badge('Changes not published', 'wait') : badge(plural(count(r.live), 'change') + ' on the website', 'won');
const KIND = {h1: 'Main heading', h2: 'Heading', h3: 'Heading', p: 'Text', li: 'List item', figcaption: 'Photo caption', span: 'Line under the heading'};

export const list = ({pages, rows}) => html`${head('Website', 'Pages', '')}${siteTabs('/pages')}<p class="lede">Change the words and photos on the website’s own pages. Nothing shows until you publish, and every earlier version can come back.</p>
<ul class="plain card reviews">${pages.map(p => html`<li class="page-row"><div><h2><a href="${P}/${p.id}">${p.name}</a></h2><p class="muted">${p.about}</p></div><p class="end">${state(rows.get(p.id))}</p></li>`)}</ul>
<p class="muted">Product texts are under <a href="/portal/website/products">Products</a>. Menus, links and the footer are not changed here.</p>`;

const text = (x, now, label = KIND[x.tag]) => { const lines = Math.min(8, Math.max(1, Math.ceil(now.length / 70), now.split('\n').length)), changed = now !== x.was; return html`<label class="field"><span>${label}${changed ? html` ${badge('Changed', 'ready')}` : ''}</span><textarea name="${x.key}" data-stars rows="${lines}" maxlength="${/^h/.test(x.tag) ? 160 : 2000}" required>${now}</textarea>${changed ? html`<small>As built: ${x.was}</small>` : ''}</label>`; };
const photo = (x, c, p) => { const src = c ? `/portal/website/photo/${c.img.slice(12)}` : new URL(x.was, 'http://site.invalid' + p.path).pathname; return html`<div class="photo-field" data-photo data-prefix="${x.key}_"><img src="${src}" alt="" width="120" height="120" loading="lazy">${['img', 'w', 'h'].map(k => hidden(`${x.key}_${k}`, c?.[k]))}
<div class="form"><label class="field" data-needs-script hidden><span>Replace the photo${c ? html` ${badge('Changed', 'ready')}` : ''}</span><input type="file" accept="image/*" data-photo-file><small data-photo-status role="status">${c ? 'Your new photo. Choose another, or go back to an earlier version below.' : 'The current one stays unless you choose another.'}</small></label><label class="field"><span>What the photo shows</span><input name="${x.key}_alt" maxlength="400" value="${c ? c.alt : x.alt}"><small>Used when you replace the photo.</small></label></div></div>`; };
// a heading and what follows it stay together; a photo or a small line opens the part it stands above
function parts(list) {
  const out = []; let open = false;
  for (const x of list) { const starts = /^h/.test(x.tag) && !open || x.tag === 'img' || x.lead || !out.length; if (starts) out.push([]); out.at(-1).push(x); open = x.tag === 'img' || x.lead; }
  return out;
}
// which text is which: where it stands in its part, counted when there is more than one of a kind
const named = (l, x) => { const alike = l.filter(y => y.tag === x.tag), n = alike.indexOf(x) + 1, at = l.indexOf(x), h = l.findIndex(y => /^h/.test(y.tag)); return x.tag === 'p' && h > at ? 'Small text above the heading' : x.tag === 'p' && h >= 0 ? `Text under the heading${alike.filter(y => l.indexOf(y) > h).length > 1 ? `, paragraph ${alike.filter(y => l.indexOf(y) > h).indexOf(x) + 1}` : ''}` : alike.length > 1 ? `${KIND[x.tag]} ${n}` : KIND[x.tag]; };
export const edit = ({p, row, list, d, lost, versions, error, saved, version}) => { const at = `${P}/${p.id}`, val = x => d[x.key]?.text ?? x.was, name = (l, i) => { const h = l.find(x => /^h/.test(x.tag)) || l.find(x => x.tag !== 'img'); return h ? val(h).replace(/\*+/g, '').replace(/\n/g, ' ').slice(0, 70) : `Photo ${i + 1}`; };
  return html`${siteTabs('/pages')}${back(P, 'Pages')}<div class="head"><div><p class="eyebrow">Website page</p><h1>${p.name}</h1><p><a href="${p.path === '/' ? '/' : p.path + 'index.html'}">See it on the website</a></p></div>${state(row)}</div>${err(error)}
${saved ? html`<p class="notice" role="status">${saved === 'published' ? 'Published. The website shows it now.' : 'Draft saved. The website has not changed.'}</p>` : ''}
${lost.length ? html`<p class="notice">The page was rebuilt, and ${plural(lost.length, 'earlier change')} no longer ${lost.length === 1 ? 'fits' : 'fit'}: ${lost.map(x => `“${(x.text || x.alt || '').slice(0, 60)}”`).join(', ')}.</p>` : ''}
<p class="lede">Open a part to change it. To make words bold or slanted, select them and press Bold or Italic. The stars that appear around them are not shown to visitors.</p>
<form method="post" action="${at}" class="form page-form" data-once>${hidden('version', version ?? row.version)}
${parts(list).map((l, i) => html`<details class="card"${i === 0 || error && l.some(x => d[x.key]) ? html` open` : ''}><summary><span>${name(l, i)}${l.some(x => d[x.key]) ? html` ${badge('Changed', 'ready')}` : ''}</span></summary><div class="form">${l.map(x => x.tag === 'img' ? photo(x, d[x.key], p) : text(x, val(x), named(l, x)))}</div></details>`)}
<p class="row page-acts"><button class="btn go" name="do" value="preview">Save and preview</button><button class="btn quiet" name="do" value="save">Save as a draft</button><button class="btn quiet" name="do" value="publish">Publish to the website</button></p></form>
${versions.length ? html`<section class="card"><h2>History</h2><ol class="plain">${versions.map(x => entry(at, row, x.version, html`${x.by_name || 'System'}, ${when(x.at)}`))}${entry(at, row, 0, 'The page as it was built')}</ol></section>` : ''}`; };
const entry = (at, row, n, by) => html`<li class="row"><p><b>${n ? `Version ${n}` : 'Original'}</b>${n === row.published ? ' (now)' : ''}<br><span class="muted">${by}</span></p>${n === row.published ? '' : html`<form method="post" action="${at}/restore" data-once>${hidden('version', row.version)}${hidden('to', n)}<button class="link">Publish this again<span class="vh">, ${n ? `version ${n}` : 'the original page'}</span></button></form>`}</li>`;

// the public page itself, with its own addresses, and one line that says what this is. A photo that is not published yet
// has no public address, so it comes from the editor's.
export const preview = (p, page) => page.replace(/ src="(?:\.\.\/)?products\/site-photos\//g, ' src="/portal/website/photo/').replace(/<head\b[^>]*>/i, m => `${m}<base href="${p.path}"><meta name="robots" content="noindex">`).replace(/<body\b[^>]*>/i, m => `${m}<p style="position:fixed;left:50%;bottom:1rem;transform:translateX(-50%);z-index:9999;margin:0;padding:.7rem 1rem;border-radius:.6rem;background:#fffefa;color:#0f2225;box-shadow:0 0 0 2px #ef8a6b,0 6px 24px rgba(0,0,0,.35);font:600 1rem/1.35 Saira,system-ui,sans-serif;width:max-content;max-width:calc(100vw - 2rem);box-sizing:border-box">Preview. Visitors don’t see this yet. <a href="${P}/${p.id}" style="color:#0f2225">Back to the editor</a></p>`);
