// The way back between the website and sales (migrations 0032 and 0033): what a product change means for a rep's open work, and
// what clients ask for that the website could show better. Counted from records; nothing is guessed and nobody is contacted.
import {html, plural, when} from './html.mjs';
import {RULES} from '../../leads/lib/score.mjs';
import {badge, empty, siteTabs, staffTabs} from './layout.mjs';
import {itemsFor} from './outreach.mjs';
import {leadRows} from './leads.mjs';
import {decisionOf, orderOf} from './home.mjs';
import {ROOMS} from './room-photo.mjs';
import {head, scroll} from './sales-views.mjs';

const LABEL = {name: 'name', cat: 'type', summary: 'description', choose: 'why to choose it', need: 'best for', source: 'manufacturer’s page', img: 'photo', items: 'models'};
export const ROOM = {office: 'corporate', healthcare: 'healthcare', lab: 'labs', education: 'education', government: 'government', hospitality: 'publicspaces'};
// the homepage rooms offer a few products under an older id: {older id: product id}
export const olderIds = site => { const ids = new Set(site.calCatalog.families.map(f => f.id)); return Object.fromEntries(Object.keys(site.calProducts).filter(id => !ids.has(id) && ids.has(site.calSectionOf[id]?.[1])).map(id => [id, site.calSectionOf[id][1]])); };
const openMine = (rows, me) => rows.filter(r => r.opportunities.assigned_to === me && !['won', 'lost'].includes(r.opportunities.stage));

// each change with the rep's own open requests that hold the product, and the leads it would be pitched to
export function affected({news, rows, leads, me, cat, same = {}}) {
  const mine = openMine(rows, me), pitches = leads.filter(l => l.kind === 'project').map(l => [l, new Set(itemsFor(l, cat).map(i => i.id))]);
  return news.map(n => ({...n, kind: n.status === 'retired' ? 'gone' : !n.was_status ? 'new' : n.was_status === 'retired' ? 'back' : 'changed', requests: mine.filter(r => r.request_items.some(i => (same[i.product_id] || i.product_id) === n.id)), leads: pitches.filter(([, ids]) => ids.has(n.id)).map(([l]) => l)}))
    .sort((a, b) => (b.kind === 'gone' && b.requests.length > 0) - (a.kind === 'gone' && a.requests.length > 0) || b.requests.length - a.requests.length);
}
// "Your next steps": a product that left the website while a client is still waiting for a price or an answer
export function goneNext({rows, me, cat}) {
  return openMine(rows, me).filter(r => decisionOf(r)?.decision !== 'approved' && !orderOf(r)).flatMap(r => {
    const gone = [...new Set(r.request_items.map(i => i.product_id))].filter(id => cat.has(id) && !cat.offered(id)).map(id => cat.product(id).name);
    return gone.length ? [{tone: 1, title: `Offer a replacement in request ${r.number}`, why: `${gone.join(', ')} ${gone.length === 1 ? 'is' : 'are'} no longer on the website. ${r.company_name}.`, href: `/portal/team/r/${r.id}`, at: r.submitted_at}] : [];
  });
}
// everything a page names: which products a homepage room or a published slider photo already shows
export function shown(site, sliders) {
  const ids = new Set(site.calCatalog.families.map(f => f.id)), same = olderIds(site), out = new Set(sliders.flatMap(s => s.data.spots.flatMap(x => x.products)));
  const walk = x => { if (typeof x === 'string') { const id = same[x] || x; if (ids.has(id)) out.add(id); } else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
  for (const s of Object.values(site.calSpaces)) walk([s.hotspots, s.groups, s.extraGroups]);
  return out;
}
export function ideas({demand, products, sliders, inRoom, cat}) {
  const find = new Map(products.map(p => [p.id, p])), asked = demand.products.filter(d => find.has(d.id)).map(d => ({...d, p: find.get(d.id)})), live = asked.filter(d => d.p.status === 'live');
  const pitched = [...new Set([...Object.values(RULES.items).flat().map(([id]) => id), ...RULES.items_when.map(([, id]) => id)])];
  const rooms = Object.entries(ROOM).map(([sector, room]) => ({room, name: ROOMS[room], leads: demand.leads[sector] || 0, photos: sliders.filter(s => s.data.room === room).length})).filter(r => r.leads).sort((a, b) => a.photos - b.photos || b.leads - a.leads);
  const other = demand.products.filter(d => !find.has(d.id)).map(d => ({...d, name: cat.product(d.id).name, maker: cat.product(d.id).maker}));
  return {other, top: live.slice(0, 10), unseen: live.filter(d => !inRoom.has(d.id)).slice(0, 10), bare: live.filter(d => !d.p.data.img).slice(0, 10), gone: asked.filter(d => d.p.status === 'retired' && d.open), pitchedGone: pitched.map(id => find.get(id)).filter(p => p?.status === 'retired'), rooms};
}

// ---------- pages ----------
const KIND = {gone: ['Off the website', 'bad'], new: ['New', 'go'], back: ['Back on the website', 'go'], changed: ['Changed', 'ready']};
export const newsPage = ({list}) => html`${head('CE Team', 'Product changes', '')}${staffTabs('/products')}<p class="lede">What changed on the website in the last 60 days, and which of your open requests it is in and which leads it would be pitched to. Prices are not part of this, and a sent proposal keeps the name and photo it had.</p>
${list.length ? scroll('Product changes', html`<table class="stacks"><thead><tr><th>Product</th><th>What changed</th><th>Your open requests</th><th>Leads</th></tr></thead><tbody>${list.map(n => html`<tr><td>${n.status === 'live' ? html`<a href="/products/${n.id}/index.html"><b>${n.name}</b></a>` : html`<b>${n.name}</b>`}<br><span class="muted">${n.maker}</span></td>
<td data-l="What changed">${badge(...KIND[n.kind])}${n.kind === 'changed' ? html`<br>${n.fields.map(f => LABEL[f]).join(', ') || 'Details'}` : ''}${n.was_name && n.was_name !== n.name ? html`<br><span class="muted">Was “${n.was_name}”</span>` : ''}<br><span class="muted">${n.source ? `${n.source}, ` : ''}${when(n.at)}</span></td>
<td data-l="Your open requests">${n.requests.length ? html`${n.requests.map((r, i) => html`${i ? html`<br>` : ''}<a href="/portal/team/r/${r.id}">${r.number}, ${r.company_name}</a>`)}` : html`<span class="muted">None</span>`}</td>
<td data-l="Leads">${n.leads.length ? html`${n.leads.slice(0, 3).map((l, i) => html`${i ? html`<br>` : ''}<a href="/portal/team/leads/${l.id}">${l.org || l.address || 'Lead'}</a>`)}${n.leads.length > 3 ? html`<br><span class="muted">and ${n.leads.length - 3} more</span>` : ''}` : html`<span class="muted">None</span>`}</td></tr>`)}</tbody></table>`)
  : empty('Nothing has changed', 'When someone publishes a catalog or edits a product, it shows here.', html`<a class="btn quiet" href="/portal/team">Go to your day</a>`)}`;

const W = '/portal/website', thumb = p => p.data.img ? html`<img src="${p.data.img.startsWith('site-photos/') ? `${W}/photo/${p.data.img.slice(12)}` : '/products/' + p.data.img}" alt="" width="72" height="72" loading="lazy">` : html`<span class="noimg">No photo</span>`;
const says = d => `Asked for in ${plural(d.asked, 'request')}${d.won ? `, ${d.won} won` : ''}${d.open ? `, ${d.open} open` : ''}`;
const part = (title, note, list, none, act) => html`<section class="card"><h2>${title}</h2><p class="muted">${note}</p>${list.length ? html`<ul class="plain reviews">${list.map(d => html`<li class="review"><span class="tick"></span>${thumb(d.p)}<div><h3><a href="${W}/products/${d.id}">${d.p.data.name}</a></h3><p class="muted">${d.p.data.maker} · ${says(d)}</p></div><p class="end">${act ? act(d) : ''}</p></li>`)}</ul>` : html`<p class="calm">${none}</p>`}</section>`;
export const ideasPage = ({i}) => html`${head('Website', 'Suggestions', '')}${siteTabs('/ideas')}<p class="lede">What clients asked Cal for in the last 12 months, set beside what the website shows. These are counts, without client names. You decide what to do with them.</p>
${i.gone.length ? part('Still wanted, but off the website', 'A client is waiting on these. Put one back, or make sure its replacement is on the website.', i.gone, '') : ''}
${part('Most asked for', 'Won requests count first. Good candidates for a photo on a page.', i.top, 'No request has come in yet.')}
${part('Asked for, but in no room', 'These appear in no homepage room and no slider photo.', i.unseen, i.top.length ? 'Everything clients asked for is already in a room.' : 'No request has come in yet.', d => html`<a class="btn quiet small" href="${W}/sliders/new?maker=${d.p.data.makerSlug}">Make a slider photo</a>`)}
${i.bare.length ? part('Asked for, but without a photo', 'Ask the manufacturer for one.', i.bare, '') : ''}
${i.other.length ? html`<section class="card"><h2>Asked for, but without a page of its own</h2><p class="muted">Clients can add these from a homepage room. Give one its own page by adding it to that manufacturer’s next catalog.</p><ul class="plain">${i.other.map(d => html`<li><b>${d.name}</b> <span class="muted">${d.maker} · ${says(d)}</span></li>`)}</ul></section>` : ''}
${i.pitchedGone.length ? html`<section class="card"><h2>On the pitch list, but off the website</h2><p class="muted">Leads are no longer shown these. The list of items to pitch needs a replacement: ask whoever runs the portal.</p><ul class="plain">${i.pitchedGone.map(p => html`<li><a href="${W}/products/${p.id}">${p.data.name}</a> <span class="muted">${p.data.maker}</span></li>`)}</ul></section>` : ''}
<section class="card"><h2>Rooms to show next</h2><p class="muted">Open leads by kind of space, with the fewest slider photos first.</p>${i.rooms.length ? html`<ul class="plain">${i.rooms.map(r => html`<li class="page-row"><div><b>${r.name}</b><br><span class="muted">${plural(r.leads, 'lead')}, ${r.photos ? plural(r.photos, 'slider photo') : 'no slider photo yet'}</span></div><a class="btn quiet small" href="${W}/sliders/new">Make a slider photo</a></li>`)}</ul>` : html`<p class="calm">No leads have been loaded.</p>`}</section>`;

export function loopRoutes({api, cat, needStaff, pipeline, site}) {
  const same = olderIds(site);
  return [
    ['GET /portal/team/products', async ({ctx}) => { needStaff(ctx, 'rep'); const [news, rows, leads] = await Promise.all([api.rpc(ctx.token, 'product_news'), pipeline(ctx), leadRows(api, ctx)]); return {title: 'Product changes', body: newsPage({list: affected({news, rows, leads, me: ctx.user.id, cat, same})})}; }],
    [`GET ${W}/ideas`, async ({ctx}) => { needStaff(ctx, 'editor'); const [demand, products, sliders] = await Promise.all([api.rpc(ctx.token, 'product_demand', {p_same: same}), api.get(ctx.token, 'products?order=id&limit=2000'), api.rpc(ctx.token, 'site_sliders')]); return {title: 'Suggestions', body: ideasPage({i: ideas({demand, products, sliders, cat, inRoom: shown(site, sliders)})})}; }],
  ];
}
