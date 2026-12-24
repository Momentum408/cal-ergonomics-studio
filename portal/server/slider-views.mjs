// Interactive photos in the website editor: the list, and the page that builds one.
import {html, plural, when} from './html.mjs';
import {badge, empty, siteTabs} from './layout.mjs';
import {area, back, err, field, head, key, pick} from './sales-views.mjs';
import {ROOMS, roomPhoto} from './room-photo.mjs';

const W = '/portal/website', S = `${W}/sliders`, hidden = (name, value) => html`<input type="hidden" name="${name}" value="${value ?? ''}">`;
const shot = img => `${W}/photo/${img.slice(12)}`, same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const state = s => !s.live ? badge(s.published ? 'Off the website' : 'Draft', s.published ? '' : 'wait') : same(s.live, s.draft) ? badge('On the website', 'won') : badge('Changes not published', 'wait');

export const list = ({rows}) => html`${head('Website', 'Slider photos', html`<a class="btn go" href="${S}/new">Make a slider photo</a>`)}${siteTabs('/sliders')}
<p class="lede">A photo of a room with a slider. Visitors slide to see each piece outlined, then open it in the catalog.</p>
${rows.length ? html`<ul class="plain card reviews">${rows.map(s => html`<li class="review"><span class="tick"></span><img src="${shot(s.draft.img)}" alt="" width="72" height="72" loading="lazy"><div><h3><a href="${S}/${s.id}">${s.draft.title}</a></h3><p class="muted">${ROOMS[s.draft.room] || 'Another room'} · ${plural(s.draft.spots.length, 'piece')} · changed ${when(s.updated_at)}</p></div><p class="end">${state(s)}</p></li>`)}</ul>`
  : empty('No slider photos yet', 'You need one good photo of a room. A second photo of the same view with people in it is optional.', html`<a class="btn" href="${S}/new">Make a slider photo</a>`)}
<p class="muted">The seven rooms on the homepage were built by hand and are not in this list.</p>`;

export const edit = ({s, d, products, versions = [], maker, error, saved, form = {}}) => { const live = products.filter(p => p.status === 'live'), byMaker = [...Map.groupBy(live, p => p.maker)].sort(([a], [b]) => (b === maker) - (a === maker) || a.localeCompare(b)), find = new Map(live.map(p => [p.id, {...p.data, id: p.id}])), act = s ? `${S}/${s.id}` : `${S}/new`;
  const preview = s && roomPhoto(s.draft, {key: 'piece', find: id => find.get(id), photo: shot, image: i => i.startsWith('site-photos/') ? shot(i) : '/products/' + i, link: f => `/products/${f.id}/index.html`});
  return html`<link rel="stylesheet" href="/portal/assets/room-photo.css">${siteTabs('/sliders')}${back(S, 'Slider photos')}<div class="head"><div><p class="eyebrow">Slider photo</p><h1>${s ? s.draft.title : 'Make a slider photo'}</h1></div>${s ? state(s) : ''}</div>${err(error)}
${saved === 'published' && s.live ? html`<section class="card callout stack"><div><h2>It is on the website</h2><p>Visitors find it under Spaces, and on the page of every manufacturer and product in it.</p></div><p><a class="btn quiet" href="/rooms/${s.slug}/index.html">See it on the website</a></p></section>` : saved ? html`<p class="notice" role="status">${{hidden: 'It is off the website. Your draft is still here.'}[saved] || 'Draft saved. The website has not changed.'}</p>` : ''}
${!s && maker ? html`<p class="notice">Products from ${maker} are at the top of each product list.</p>` : ''}
<noscript><p class="notice">Drawing on a photo needs JavaScript. Turn it on in this browser to use this page.</p></noscript>
<form method="post" action="${act}" class="form" data-slider data-once>${s ? hidden('version', form.version ?? s.version) : key(form.key)}${hidden('data', JSON.stringify(d))}
<section class="card form"><h2>1. The photo</h2><label class="field"><span>${d.img ? 'Replace the photo' : 'Photo of the room'}</span><input type="file" accept="image/*" data-room-file="room"><small role="status">A wide photo works best. JPG, PNG or WebP.</small></label>
<div data-second hidden><label class="field"><span>The same view with people in it (optional)</span><input type="file" accept="image/*" data-room-file="people"><small role="status">${d.people ? 'Added. It shows on the right of the slider.' : 'It shows on the right of the slider. Without it, the plain photo does.'}</small></label><button type="button" class="link" data-drop-people hidden>Take the second photo out</button></div>
<div class="cols">${field('Title', 'title', {required: true, maxlength: 80, value: d.title, placeholder: 'Open office with Sunline workstations'})}${pick('Kind of room', 'room', d.room, Object.entries(ROOMS), {none: 'Choose one', required: true})}</div>
${area('Describe the photo', 'alt', d.alt, {rows: 2, maxlength: 400}, 'One sentence, for people who can’t see it and for search engines.')}</section>
<section class="card form" data-outline hidden><h2>2. The pieces</h2><p>Add a piece, then drag the corners of its outline. Drag a small dot between two corners to add another. To remove a corner, select it and press Remove corner.</p>
<div class="spot-stage" data-stage hidden></div><p><button type="button" class="btn" data-add-piece>Add a piece</button> <button type="button" class="btn quiet" data-drop-corner disabled>Remove corner</button></p><p class="muted" role="status" data-says></p>
<p class="calm" data-none hidden>No pieces yet.</p><ol class="spot-list" data-pieces></ol></section>
<p class="row"><button class="btn go" name="do" value="publish">${s?.live ? 'Publish the changes' : 'Publish to the website'}</button><button class="btn quiet" name="do" value="save">Save as a draft</button></p></form>
<template data-products><select><option value="">Choose a product</option>${byMaker.map(([m, list]) => html`<optgroup label="${m}">${list.sort((a, b) => a.name.localeCompare(b.name)).map(p => html`<option value="${p.id}">${p.name}</option>`)}</optgroup>`)}</select></template>
${preview ? html`<section class="card" id="preview"><h2>Preview of the saved draft</h2><div class="spot-preview">${raw(preview)}</div></section>` : ''}
${s?.live ? html`<details class="card"><summary>Take it off the website</summary><form method="post" action="${act}/hide" class="form" data-once>${hidden('version', s.version)}<p>Its page and every place it shows go away. The draft and history stay here.</p><button class="btn quiet">Take it off</button></form></details>` : ''}
${versions.length ? html`<section class="card"><h2>History</h2><ol class="plain">${versions.map(v => html`<li class="row"><p><b>Version ${v.version}</b>${s.live && v.version === s.published ? ' (now)' : ''}<br><span class="muted">${v.by_name || 'System'}, ${when(v.at)} · ${v.title}</span></p>${s.live && v.version === s.published ? '' : html`<form method="post" action="${act}/restore" data-once>${hidden('version', s.version)}${hidden('to', v.version)}<button class="link">Publish this again<span class="vh">, version ${v.version}</span></button></form>`}</li>`)}</ol></section>` : ''}`; };
const raw = s => html([s]); // made by roomPhoto, which escapes everything it is given
