import {asHtml, html, money} from './html.mjs';

const ROLE = {rep: 'CE Team', executive: 'Executive', admin: 'Admin', editor: 'Website', developer: 'System'};
export const KIND = {client: 'Client', design: 'Architect / Designer', dealer: 'Dealer'};
export const STATUS = {submitted: 'Submitted', in_review: 'With your rep', proposal_ready: 'Proposal ready', closed: 'Closed'};
export const STAGE = {new: 'Unassigned', assigned: 'Assigned', proposal: 'Proposal sent', won: 'Won', lost: 'Lost'};
export const badge = (text, tone = '') => html`<span class="badge ${tone}">${text}</span>`;
export const statusBadge = s => badge(STATUS[s], {submitted: 'wait', in_review: 'go', proposal_ready: 'ready', closed: ''}[s]);
export const stageBadge = s => badge(STAGE[s], {new: 'wait', assigned: 'go', proposal: 'ready', won: 'won', lost: ''}[s]);
// Every workspace has the same first tool, Home, and names the one that is open. Tools are grouped by what they are for:
// one row across the top on a wide screen, a grid of buttons on a small one.
const TABS = {client: [['', [['', 'Home'], ['/projects', 'Projects and requests'], ['/orders', 'Orders'], ['/service', 'Loans and service'], ['/people', 'People']]]],
  design: [['Your work', [['', 'Home'], ['/projects', 'Projects'], ['/orders', 'Orders']]], ['Design tools', [['/boards', 'Spec boards'], ['/library', 'Library'], ['/compare', 'Compare'], ['/files', 'CAD and files']]], ['Ask Cal', [['/requests', 'Samples and requests'], ['/service', 'Loans and service']]]],
  dealer: [['Your work', [['', 'Home'], ['/projects', 'Projects'], ['/orders', 'Orders']]], ['Selling', [['/quotes', 'Customer quotes'], ['/prices', 'Authorized prices']]], ['Ask Cal', [['/service', 'Loans and service']]]]};
const TEAM = [['Today', [['', 'Home'], ['/inbox', 'Inbox'], ['/mail', 'My email']]], ['Selling', [['/pipeline', 'Pipeline'], ['/checkins', 'Check-ins'], ['/leads', 'Leads'], ['/memory', 'Quote memory'], ['/products', 'Product changes']]], ['Support', [['/samples', 'Samples and files'], ['/dealers', 'Dealers'], ['/service', 'Loans and service']]]];
const EXEC = [['', [['', 'Overview'], ['/week', 'Weekly review'], ['/forecast', 'Forecast'], ['/memory', 'Quote memory'], ['/commission', 'Commission']]]], ADMIN = [['', [['', 'People and access'], ['/commission', 'Commission'], ['/rules', 'Sales rules'], ['/agents', 'Agent rules'], ['/mail', 'Staff email'], ['/colors', 'Website colors'], ['/audit', 'Access log']]]];
// On a phone a long menu shows its first five tools, the open one always among them, and a button for the rest.
const tabNav = (label, base, groups, here) => { const all = groups.flatMap(([, l]) => l.map(([p]) => p)), long = all.length > 6, first = new Set(all.slice(0, 5)); if (long && !first.has(here) && all.includes(here)) { first.delete(all[4]); first.add(here); }
  return html`<nav class="tabs" aria-label="${label}"><div class="tabs-box">${groups.map(([name, list]) => html`${name ? html`<p>${name}</p>` : ''}<ul>${list.map(([path, text]) => html`<li${long && !first.has(path) ? html` class="extra"` : ''}><a href="${base}${path}"${path === here ? html` aria-current="page"` : ''}>${text}</a></li>`)}</ul>`)}${long ? html`<button type="button" class="tabs-more" data-tabs-more aria-expanded="false">${all.length - 5} more</button>` : ''}</div></nav>`; };
export const companyTabs = (company, here) => tabNav(company.name, `/portal/c/${company.id}`, TABS[company.kind], here);
export const staffTabs = here => tabNav('CE Team', '/portal/team', TEAM, here);
export const execTabs = here => tabNav('Executive', '/portal/executive', EXEC, here);
export const adminTabs = here => tabNav('Admin', '/portal/admin', ADMIN, here);
export const systemTabs = here => tabNav('System', '/portal/system', [['', [['', 'System health']]]], here);
export const siteTabs = here => tabNav('Website', '/portal/website', [['', [['', 'Catalogs'], ['/products', 'Products'], ['/sliders', 'Slider photos'], ['/pages', 'Pages'], ['/ideas', 'Suggestions']]]], here);
// long single pages: straight to a part
export const jump = list => html`<nav class="jump" aria-label="On this page"><ul>${list.map(([id, text]) => html`<li><a href="#${id}">${text}</a></li>`)}</ul></nav>`;
// Narrows a long list on the page as someone types: rows of the table, or items of the list, inside `of`.
export const finder = (label, of, placeholder = '') => html`<label class="field find" data-narrow="${of}" hidden><span>${label}</span><input type="search" maxlength="80" placeholder="${placeholder}" autocomplete="off"><small role="status"></small></label>`;
export const lineTitle = (cat, l) => l.cfg?.title || cat.product(l.product_id).name;
export const empty = (title, text, action) => html`<div class="empty"><p class="empty-title">${title}</p><p>${text}</p>${action}</div>`;

// Everywhere this person may work, so the current one is always named and one click from the others.
export function workspaces(ctx) {
  return [...ctx.companies.map(c => ({href: `/portal/c/${c.id}`, name: c.name, label: KIND[c.kind], company: true})),
    ...ctx.staff.map(r => ({href: {rep: '/portal/team', executive: '/portal/executive', admin: '/portal/admin', editor: '/portal/website', developer: '/portal/system'}[r], name: 'Cal Ergonomics', label: ROLE[r]}))];
}

// `from` names whoever a printed page is from: browsers print the title and use it as the PDF's file name
// every view writes its menu where it is read in the code; the page puts it first, above the title
const menuFirst = body => { const s = String(body), a = s.indexOf('<nav class="tabs"'), b = s.indexOf('</nav>', a) + 6; return a < 0 ? body : html(['', ''], [asHtml(s.slice(a, b)), asHtml(s.slice(0, a)), asHtml(s.slice(b))]); };
export function page({theme = 'dark', title, from = 'Cal Ergonomics', ctx, path = '', view = path, body, narrow, wide, notice, scripts = [], banner = 'Local test build. Synthetic people and companies only.'}) {
  const spaces = ctx ? workspaces(ctx) : [], here = spaces.find(w => path === w.href || path.startsWith(w.href + '/'));
  return html`<!doctype html>
<html lang="en" data-theme="${theme}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · ${from}</title><meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="${theme === 'dark' ? '#0a1213' : '#0f2225'}">
<link rel="stylesheet" href="/portal/assets/portal.css"><script src="/portal/assets/gate.js"></script><script type="module" src="/portal/assets/portal.js"></script>${scripts.map(s => html`<script type="module" src="/portal/assets/${s}"></script>`)}</head>
<body${ctx ? html` data-owner="${ctx.user.owner}" data-page="${view}"` : ''}><a class="skip" href="#main">Skip to content</a>
<div class="testbar" role="region" aria-label="Test build">${banner}</div>
<header class="top"><a class="brand" href="/portal/">Cal <strong>Ergonomics</strong></a>
${ctx ? html`<details class="who"><summary><span class="who-place">${here ? html`<b>${here.name}</b> <span>${here.label}</span>` : html`<b>My account</b>`}</span></summary>
  <div class="who-menu"><p>Signed in as <b>${ctx.user.name}</b><br>${ctx.user.email}</p>
  ${spaces.length ? html`<h2>Work in</h2><ul>${spaces.map(w => html`<li><a href="${w.href}"${w === here ? html` aria-current="true"` : ''}><b>${w.name}</b> <span>${w.label}</span></a></li>`)}</ul>` : ''}
  <ul><li><a href="/portal/how"${path === '/portal/how' ? html` aria-current="page"` : ''}>How it works</a></li></ul>
  <h2>Website</h2><ul><li><a href="/">Website home</a></li><li><a href="/products/index.html">Product Library</a></li><li><a href="/catalogue/index.html">3D Studio</a></li></ul>
  <ul>${here?.company ? html`<li><a href="${here.href}/people">People and company settings</a></li>` : ''}${ctx.companies.length || !ctx.staff.length ? html`<li><a href="/portal/welcome">Add a company</a></li>` : ''}<li><a href="/portal/security">Password and two-step sign-in</a></li></ul>
  <form method="post" action="/portal/theme" data-theme-form><input type="hidden" name="theme" value="${theme === 'dark' ? 'light' : 'dark'}"><button class="btn quiet">Use ${theme === 'dark' ? 'light' : 'dark'} colors</button></form>
  <form method="post" action="/portal/logout" data-logout><button class="btn quiet">Sign out or switch account</button></form></div></details>` : ''}
<nav aria-label="Public website"><a class="to-site" href="/">Back to website</a><a class="to-products" href="/products/index.html">Browse products</a></nav></header>
<main id="main" class="${narrow ? 'narrow' : wide ? 'wide' : ''}">${notice ? html`<p class="notice ${notice.tone || ''}" role="status">${notice.text}</p>` : ''}${menuFirst(body)}</main></body></html>`;
}

export const lineTable = (lines, cat, {price = l => l.unit_list, priceLabel = 'Estimate', extra, sums} = {}) => {
  const rooms = new Map();
  for (const l of lines) { const r = cat.space(l.space) || l.zone || 'No room yet'; rooms.set(r, [...(rooms.get(r) || []), l]); }
  return html`${[...rooms].map(([room, rows]) => html`<section class="room"><h3>${room}</h3><ul class="lines">${rows.map(l => line(l, cat, price, priceLabel, extra, sums))}</ul></section>`)}`;
};
const line = (l, cat, price, priceLabel, extra, sums) => {
  const p = cat.product(l.product_id), pic = l.cfg?.thumb || l.cfg?.img || p.img, opts = (l.cfg?.opts || []).filter(([k]) => k !== 'Model'), value = price(l);
  return html`<li class="line"><span class="qty" aria-label="Quantity ${l.qty}">${l.qty} ×</span>${pic ? html`<img src="${pic}" alt="" width="72" height="72" loading="lazy">` : html`<span></span>`}
  <div class="line-main"><p class="maker">${p.maker}${l.zone && cat.space(l.space) ? ` · ${l.zone}` : ''}</p><h4>${l.cfg?.title || p.name}</h4>
  ${l.cfg?.head ? html`<p>${l.cfg.head}</p>` : ''}${l.spec ? html`<p class="spec"><span class="vh">Configuration reference </span>${l.spec}</p>` : html`<p class="muted">Model not chosen yet</p>`}
  ${l.note ? html`<p class="line-note"><b>Note:</b> ${l.note}</p>` : ''}${opts.length ? html`<details><summary>${opts.length} options</summary><dl>${opts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl></details>` : ''}${extra ? extra(l) : ''}</div>
  <p class="price"><span>${value == null ? '' : priceLabel}</span><b>${value == null ? 'Price on request' : new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(value)}</b>${value == null ? '' : html`<span>each</span>`}${sums && value != null && l.qty > 1 ? html`<span>${l.qty} for <b>${money(Math.round(value * 100) * l.qty / 100)}</b></span>` : ''}</p></li>`;
};
