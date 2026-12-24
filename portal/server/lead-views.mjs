// The Leads section: projects that may need furniture soon, what is known about each, and where that came from.
import {RULES, plain, score} from '../../leads/lib/score.mjs';
import {date, html, plural, when} from './html.mjs';
import {badge, empty, staffTabs} from './layout.mjs';
import {NOTE_MAX, messages, personSearch, searches} from './linkedin.mjs';
import {searchKey} from './people.mjs';
import {call, email, itemsFor, reach} from './outreach.mjs';

const BASE = '/portal/team/leads', DAY = 864e5;
const SECTOR = {office: 'Office', healthcare: 'Healthcare', lab: 'Lab', education: 'Education', government: 'Government', hospitality: 'Hospitality', other: 'Other'};
const TONE = {Strong: 'won', Fair: 'wait', Weak: ''};
export const nameOf = l => l.org || l.address;
const where = l => l.org ? [l.address, l.city].filter(Boolean).join(', ') : l.city;
const short = (s, n) => s.length > n ? s.slice(0, s.lastIndexOf(' ', n)) + '…' : s;
const cost = n => n >= 1e6 ? `$${(n / 1e6).toFixed(1).replace('.0', '')} million` : `$${Math.round(n / 1000).toLocaleString('en-US')},000`;
const size = l => [l.sqft && `${l.sqft.toLocaleString('en-US')} sq ft`, l.value && cost(l.value)].filter(Boolean);
const firms = (l, role) => (l.team || []).filter(t => t.role === role).map(t => t.firm);
const lastRun = rows => rows.reduce((d, l) => l.foundOn > d ? l.foundOn : d, '');
const isNew = (l, day) => Date.parse(day) - Date.parse(l.foundOn) < 7 * DAY;
const ranked = (rows, now) => rows.map(l => ({...l, s: score(l, now)})).sort((a, b) => (b.s?.total ?? -1) - (a.s?.total ?? -1) || b.signalDate.localeCompare(a.signalDate));
const band = s => s ? badge(`${s.band} ${s.total}`, TONE[s.band]) : '';
// "RMW", "RMW Arch" and "RMW Architecture & Interior" are one firm in the city's list
const firmKey = f => plain(f).replace(/( (arch|architects?|architecture|interiors?|design|and|inc|llp|llc))+$/, '');
function architects(rows) {
  const by = new Map();
  for (const l of rows) for (const f of new Map(firms(l, 'Architect').map(f => [firmKey(f), f])).entries()) { const had = by.get(f[0]) || {name: f[1], n: 0}; had.n++; if (f[1].length < had.name.length) had.name = f[1]; by.set(f[0], had); }
  return [...by.values()].filter(f => f.n > 1).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).slice(0, 8);
}
const pick = (name, label, all, options) => html`<label class="field"><span>${label}</span><select name="${name}"><option value="">${all}</option>${options.map(([v, t]) => html`<option value="${v}">${t}</option>`)}</select></label>`;
const row = (l, day, items) => html`<tr data-text="${plain([nameOf(l), l.address, l.city, l.area, l.what, ...(l.team || []).map(t => t.firm), ...items.map(i => i.name)].join(' '))}" data-city="${l.city}" data-sector="${l.sector}" data-band="${l.s?.band}" data-new="${isNew(l, day) ? 1 : ''}">
<td><a href="${BASE}/${l.id}"><b>${nameOf(l)}</b></a><br><span class="muted">${where(l)}</span></td><td data-l="Strength">${band(l.s)}</td><td data-l="Work">${short(l.what, 110)}</td><td data-l="Size">${size(l).map((x, i) => html`${i ? html`<br>` : ''}${x}`)}</td><td data-l="Architect">${firms(l, 'Architect').join(', ')}</td><td data-l="Contractor">${firms(l, 'Contractor').join(', ')}</td><td data-l="Pitch"><ul class="picks">${items.map(p => html`<li>${p.name}</li>`)}</ul></td><td data-l="Dated">${date(l.signalDate)}</td></tr>`;
const table = (name, rows, day, cat) => html`<details class="sector" data-group open><summary><h3>${name}</h3> <span class="muted" data-count>${plural(rows.length, 'project')}</span></summary>
<div class="scroll" tabindex="0" role="region" aria-label="${name} projects"><table class="stacks leads"><thead><tr><th>Project</th><th>Strength</th><th>Work</th><th>Size</th><th>Architect</th><th>Contractor</th><th>What to pitch</th><th>Dated</th></tr></thead><tbody>${rows.map(l => row(l, day, itemsFor(l, cat)))}</tbody></table></div></details>`;
// what the last press of the button found, with a way to each new lead
function found(search, all) {
  if (!search) return '';
  const fresh = all.filter(l => search.added.includes(l.id)); // strongest first
  return html`<div role="status"><p><b>Last search ${when(search.ran_at)}:</b> ${search.added.length ? plural(search.added.length, 'new lead') : 'nothing new'}${search.updated ? `, ${search.updated} updated` : ''}.</p>${fresh.length ? html`<ul class="plain">${fresh.slice(0, 5).map(l => html`<li><a href="${BASE}/${l.id}"><b>${nameOf(l)}</b></a> <span class="muted">${[SECTOR[l.sector], l.city].join(' · ')}</span></li>`)}</ul>${fresh.length > 5 ? html`<p class="muted">And ${fresh.length - 5} more in the list below.</p>` : ''}` : ''}${search.failed.length ? html`<p class="line-note"><b>Not checked:</b> ${search.failed.join(' and ')} did not answer. Try again later.</p>` : ''}</div>`;
}

export function list({rows, cat, search, now = Date.now()}) {
  const all = ranked(rows, now), day = lastRun(all), projects = all.filter(l => l.kind === 'project'), others = all.filter(l => l.kind !== 'project'), known = architects(projects), bySector = [...Map.groupBy(projects, l => l.sector)].sort((a, b) => b[1].length - a[1].length);
  const cities = [...Map.groupBy(projects, l => l.city)].sort((a, b) => b[1].length - a[1].length).map(([c, r]) => [c, `${c} (${r.length})`]), sectors = bySector.map(([s, r]) => [s, `${SECTOR[s]} (${r.length})`]);
  const start = html`<section class="card"><h2>Search now</h2><p>Checks San Francisco and San José building permits: offices from the last 30 days, and healthcare, education and labs from the last six months. It takes a few seconds and contacts nobody.</p><form method="post" action="${BASE}/search" data-search><button class="btn go">Find new leads</button></form>${found(search, all)}<p class="fine">A fuller search runs by itself every Monday and adds the news and new contacts.</p></section>`;
  const count = b => projects.filter(l => l.s.band === b).length;
  return html`<p class="eyebrow">CE Team</p><h1>Leads</h1>${staffTabs('/leads')}
${all.length ? html`<p class="lede">Bay Area projects that may need furniture soon, from city building permits and the news. The last new leads came in on ${date(day)}.</p>
${start}
<ul class="stats four"><li><b>${projects.length}</b><span>Projects</span></li><li><b>${count('Strong')}</b><span>Strong matches</span></li><li><b>${projects.filter(l => isNew(l, day)).length}</b><span>New in the latest week</span></li><li><b>${projects.filter(l => firms(l, 'Architect').length).length}</b><span>Name the architect</span></li></ul>
${known.length ? html`<section class="card"><h2>Architects on several of these projects</h2><p class="muted">An architect or designer often picks the furniture. Choose one to see its projects.</p><p class="firms">${known.map(f => html`<button type="button" class="btn quiet" data-find="${plain(f.name)}">${f.name} <span class="muted">${f.n}</span></button>`)}</p></section>` : ''}
<h2>Projects</h2><form class="card cols" data-leads role="search"><label class="field"><span>Search</span><input type="search" name="q" autocomplete="off" placeholder="Street, company or architect"></label>${pick('city', 'City', 'All cities', cities)}${pick('sector', 'Type', 'All types', sectors)}${pick('band', 'Strength', 'All', ['Strong', 'Fair', 'Weak'].map(b => [b, `${b} (${count(b)})`]))}</form>
<p class="muted" role="status" data-shown>${plural(projects.length, 'project')}, best match first</p>
${bySector.map(([s, r]) => table(SECTOR[s], r, day, cat))}
<p class="calm" data-none hidden>No project matches. Clear the search or choose another city.</p>
${others.length ? html`<h2>Designers and dealers to know</h2><ul class="cards">${others.map(l => html`<li class="card"><h3><a href="${BASE}/${l.id}">${nameOf(l)}</a></h3><p class="muted">${l.kind === 'dealer' ? 'Dealer' : 'Designer'}, ${l.city}</p><p>${l.what}</p></li>`)}</ul>` : ''}` : html`${start}${empty('No leads yet', 'Press “Find new leads”, or wait for the Monday search.')}`}`;
}

// one block per company, its office first, then its people
function contacts(l) {
  const firms = Map.groupBy((l.contacts || []).map((c, i) => ({...reach(l, i), i})), c => c.firm);
  return html`<section class="card" id="contacts"><h2>Who to contact</h2>${firms.size ? [...firms].map(([firm, people]) => html`<div class="firm"><h3>${firm} <span class="muted">${people[0].role}</span></h3><ul class="people">${people.map(c => { const to = c.name || firm; return html`<li><div><b>${c.name || c.title || 'Main office'}</b>${c.name && c.title ? html`<br><span class="muted">${c.title}</span>` : ''}<p class="reach">${c.phone && !c.viaPhone ? html`<span>${c.phone}</span>` : ''}${c.email && !c.viaEmail ? html`<span>${c.email}</span>` : ''}</p><p class="fine"><a href="${c.url}" rel="noreferrer" target="_blank">${c.confirm ? 'From a directory, so confirm it first' : 'From the company’s site'}</a>, ${date(c.checkedOn)}</p></div>
<div class="reach-acts">${c.phone ? html`<a class="btn" href="${BASE}/${l.id}/call?c=${c.i}">Phone<span class="vh"> ${to}</span></a>` : ''}<a class="btn quiet" href="${BASE}/${l.id}/email?c=${c.i}">Email<span class="vh"> ${to}</span></a>${c.name ? html`<a class="btn quiet" href="${BASE}/${l.id}/linkedin?c=${c.i}">LinkedIn<span class="vh"> ${to}</span></a>` : ''}</div></li>`; })}</ul></div>`) : html`<p class="muted">No published contact found yet. The weekly search keeps looking.</p>`}</section>`;
}
// who to look for, a search for each, and the people a rep saved
function linkedInTools(l, people, find, looked) {
  const groups = searches(l), out = {rel: 'noreferrer', target: '_blank'}, a = (href, text, cls = '') => html`<a${cls ? html` class="${cls}"` : ''} href="${href}" rel="${out.rel}" target="${out.target}">${text}</a>`;
  return html`<section class="card" id="linkedin"><h2>LinkedIn tools</h2>${groups.length ? html`<p class="muted">${find === undefined ? '' : 'Find people looks the company up in a business contact database. '}Choose a job title to search LinkedIn for it yourself.</p>${groups.map((g, i) => html`<div class="firm"><h3>${g.firm} <span class="muted">${g.role}</span></h3><p class="muted">${g.why}</p>${find === undefined ? '' : findButton(l, i, find, looked.get(searchKey(g)))}<p class="titles">${g.titles.map(t => a(t.url, t.title, 'btn quiet'))}${a(g.all, 'All of these', 'btn')}</p></div>`)}${l.kind === 'project' && !l.org ? html`<p class="line-note"><b>The tenant is not named yet.</b> The companies above can tell you who is moving in.</p>` : ''}` : html`<p class="muted">No company is named on this lead yet, so there is nobody to search for. The weekly search looks for one.</p>`}
<div class="firm"><h3>Saved people</h3>${people.length ? html`<ul class="people">${people.map(p => html`<li><div>${a(p.url, html`<b>${p.name}</b>`)}${p.title || p.firm ? html`<br><span class="muted">${[p.title, p.firm].filter(Boolean).join(', ')}</span>` : ''}</div><div class="reach-acts"><a class="btn" href="${BASE}/${l.id}/linkedin?p=${p.id}">Message<span class="vh"> ${p.name}</span></a><form method="post" action="${BASE}/${l.id}/people/${p.id}/remove"><button class="btn quiet">Remove<span class="vh"> ${p.name}</span></button></form></div></li>`)}</ul>` : html`<p class="muted">Nobody saved yet. When you find the right person, add them here.</p>`}</div>
<details class="answer"><summary>Add a person</summary><form class="form" method="post" action="${BASE}/${l.id}/people"><label class="field"><span>Name</span><input name="name" required maxlength="120" autocomplete="off"></label><label class="field"><span>LinkedIn profile link</span><input name="url" required maxlength="400" autocomplete="off" inputmode="url" placeholder="linkedin.com/in/their-name"></label><label class="field"><span>Job title (optional)</span><input name="title" maxlength="160" autocomplete="off"></label><label class="field"><span>Company</span><input name="firm" required maxlength="160" autocomplete="off" list="firms" value="${groups.length === 1 ? groups[0].firm : ''}"></label><datalist id="firms">${groups.map(g => html`<option value="${g.firm}"></option>`)}</datalist><button class="btn">Save person</button></form></details></section>`;
}
// after a search the button opens what it found, which costs nothing
const findButton = (l, n, on, had) => on && had === undefined ? findForm(l, n) : html`<p class="titles"><a class="btn go" href="${BASE}/${l.id}/find?c=${n}">${had ? `See ${had === 1 ? '1 person' : `${had} people`} found` : had === 0 ? 'Nobody found last time' : 'Find people'}</a></p>`;
const findForm = (l, n, again) => html`<form class="titles" method="post" action="${BASE}/${l.id}/find" data-search data-busy="Looking…"><input type="hidden" name="c" value="${n}">${again ? html`<input type="hidden" name="again" value="1">` : ''}<button class="btn ${again ? 'quiet' : 'go'}">${again ? 'Search again' : 'Find people'}</button></form>`;
// people at one company from the contact database; the rep opens each profile, checks it, and saves the right one
export function findPeople({l, g, n, on, found, again, left = null, people, problem}) {
  const line = p => { const mine = people.some(x => x.url === p.url); return html`<li><div><b>${p.name}</b><br><span class="muted">${[p.title, p.firm].filter(Boolean).join(', ')}</span>${p.place || p.checked ? html`<br><span class="muted">${[p.place, p.checked && `job last confirmed ${date(p.checked)}`].filter(Boolean).join(' · ')}</span>` : ''}</div><div class="reach-acts">${p.url ? html`<a class="btn" href="${p.url}" rel="noreferrer" target="_blank">Open profile<span class="vh"> of ${p.name}</span></a>${mine ? html`<span>Saved</span>` : html`<form method="post" action="${BASE}/${l.id}/people"><input type="hidden" name="c" value="${n}"><input type="hidden" name="name" value="${p.name}"><input type="hidden" name="title" value="${p.title}"><input type="hidden" name="firm" value="${g.firm}"><input type="hidden" name="url" value="${p.url}"><button class="btn quiet">Save<span class="vh"> ${p.name}</span></button></form>`}` : html`<a class="btn" href="${personSearch({name: p.name, firm: g.firm})}" rel="noreferrer" target="_blank">Find on LinkedIn<span class="vh">: ${p.name}</span></a>`}</div></li>`; };
  const manual = html`<p class="titles">${g.titles.map(t => html`<a class="btn quiet" href="${t.url}" rel="noreferrer" target="_blank">${t.title}</a>`)}</p>`;
  return html`${staffTabs('/leads')}<p class="back"><a href="${BASE}/${l.id}#linkedin">← ${nameOf(l)}</a></p><p class="eyebrow">Find people</p><h1>${g.firm}</h1><p class="lede">${g.role}. ${g.why}</p>${problem ? html`<p class="notice" role="alert">${problem}</p>` : ''}
${!on ? html`<section class="card"><h2>Not switched on yet</h2><p>Find people needs a free People Data Labs account and its key.</p><ol class="steps"><li>Create the account at <a href="https://dashboard.peopledatalabs.com" rel="noreferrer" target="_blank">dashboard.peopledatalabs.com</a>.</li><li>There, open Account, then API Keys, and copy the key.</li><li>In Render, open this service’s Environment page and add <b>CAL_PDL_KEY</b> with the key as its value. Save, and let it redeploy.</li></ol><p class="muted">Until then you can search LinkedIn yourself:</p>${manual}</section>`
  : !found ? html`<section class="card"><h2>Look for people here</h2><p>Looks for: ${g.titles.map(t => t.title).join(', ')}.</p><p class="muted">Uses up to 5 of your monthly credits, one for each person found. No match is free.</p>${findForm(l, n)}</section>`
  : found.people.length ? html`<section class="card"><h2>${found.people.length === 1 ? '1 person' : `${found.people.length} people`} found</h2><p class="line-note"><b>Check first:</b> people change jobs. Open the profile and make sure they still work there before you save them.</p><ul class="people">${found.people.map(line)}</ul></section>`
  : html`<section class="card"><h2>Nobody found</h2><p>The database has no one with these job titles at ${g.firm}. This search was free. You can still look on LinkedIn yourself:</p>${manual}</section>`}
${on && found ? html`<p class="fine">From People Data Labs, not LinkedIn. Searched ${date(found.ran_at)} and kept here, so opening it again is free.${left === null ? '' : ` Credits left: ${left}.`}</p>${again ? html`${found.people.length ? html`<p class="muted">This list is over a month old. Searching again uses up to 5 credits.</p>` : ''}${findForm(l, n, true)}` : ''}` : ''}`;
}
const heading = (l, c, what) => html`${staffTabs('/leads')}<p class="back"><a href="${BASE}/${l.id}">← ${nameOf(l)}</a></p><p class="eyebrow">${what}</p><h1>${c.name || c.firm}</h1><p class="lede">${[c.name && c.title, c.name && c.firm, nameOf(l) !== c.firm && nameOf(l)].filter(Boolean).join(' · ')}</p>`;
const compose = (base, keys) => base + (base.includes('?') ? '&' : '?') + keys.map(([k, x]) => `${k}=${encodeURIComponent(x)}`).join('&');

export function phone({l, c, cat, sender}) {
  const p = call(l, c, cat, sender);
  return html`${heading(l, c, 'Phone call')}<section class="card"><h2>${c.phone}</h2>${c.viaPhone ? html`<p class="muted">This is the main office line. Ask for ${c.name}.</p>` : ''}${c.confirm ? html`<p class="line-note"><b>Check first:</b> this number came from a directory.</p>` : ''}<a class="btn go" href="tel:+1${c.phone.replace(/\D/g, '')}">Call ${c.phone}</a></section>
<section class="card"><h2>What to say</h2><dl class="script">${[['Open', p.opening], ['Why you are calling', p.reason], ['Suggest', p.pitch], ['Ask', p.ask], ['If you reach voicemail', p.voicemail]].map(([k, x]) => html`<div><dt>${k}</dt><dd>${x}</dd></div>`)}</dl></section>
<section class="card"><h2>Recommended items</h2><ul class="plain">${p.items.map(i => html`<li>${i.page ? html`<a href="${i.page}"><b>${i.name}</b></a>` : html`<b>${i.name}</b>`} <span class="muted">${i.maker}</span><br>${i.why.charAt(0).toUpperCase() + i.why.slice(1)}.</li>`)}</ul><p class="fine">Picked by type of space and the rooms this project mentions. Change them if you know more about the project.</p></section>`;
}
export function write({l, c, cat, sender}) {
  const m = email(l, c, cat, sender), body = m.body.replace(/\n/g, '\r\n'), to = encodeURIComponent(m.to).replace('%40', '@');
  return html`${heading(l, c, 'Email draft')}${m.to ? c.viaEmail ? html`<p class="notice">${c.name}’s own address is not published, so this goes to the company’s general inbox.</p>` : '' : html`<p class="notice">No email is published for this company. Add one below, or call first.</p>`}
<section class="card" data-email><label class="field"><span>To</span><input type="email" data-to value="${m.to}" autocomplete="off"></label><label class="field"><span>Subject</span><input data-subject value="${m.subject}" autocomplete="off"></label><label class="field"><span>Message</span><textarea data-body rows="20">${m.body}</textarea></label>
<p class="muted">Read it and change what you like. Nothing is sent from here: a button opens the message in your own email, and it goes only when you press Send there.</p>
<div class="reach-acts"><a class="btn go" data-open="mail" href="mailto:${to}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(body)}">Open in my email</a><a class="btn quiet" data-open="gmail" rel="noreferrer" target="_blank" href="${compose('https://mail.google.com/mail/?view=cm&fs=1', [['to', m.to], ['su', m.subject], ['body', body]])}">Gmail</a><a class="btn quiet" data-open="outlook" rel="noreferrer" target="_blank" href="${compose('https://outlook.office.com/mail/deeplink/compose', [['to', m.to], ['subject', m.subject], ['body', body]])}">Outlook</a></div></section>`;
}

export function linkedIn({l, c, cat, sender}) {
  const m = messages(l, c, cat, sender), box = (id, title, hint, text, rows, max) => html`<section class="card" data-copybox><h2>${title}</h2><p class="muted">${hint}</p><label class="field"><span class="vh">${title}</span><textarea rows="${rows}"${max ? html` maxlength="${max}"` : ''}>${text}</textarea></label><p class="reach-acts"><button type="button" class="btn quiet" data-copy>Copy</button><span role="status" data-copied></span></p></section>`;
  return html`${heading(l, c, 'LinkedIn message')}<section class="card"><p>Copy a draft, open LinkedIn and send it there yourself. Nothing is sent from here.</p><a class="btn go" rel="noreferrer" target="_blank" href="${c.url?.startsWith('https://www.linkedin.com/in/') ? c.url : personSearch(c)}">${c.url?.startsWith('https://www.linkedin.com/in/') ? 'Open their profile' : 'Find them on LinkedIn'}</a></section>
${box('note', 'Note with your invitation', `If you are not connected yet. Up to ${NOTE_MAX} characters, which is LinkedIn’s limit for a free account.`, m.note, 4, NOTE_MAX)}${box('message', 'Message once you are connected', 'Change what you like before you send it.', m.message, 14)}`;
}

export function lead({l, cat, people = [], deal, find, looked = new Map(), now = Date.now()}) {
  const s = score(l, now), facts = [['Address', [l.address, l.city].filter(Boolean).join(', ')], ['Area', l.area], ['Type', SECTOR[l.sector]], ['Size', l.sqft && `${l.sqft.toLocaleString('en-US')} sq ft`], ['Cost of work', l.value && cost(l.value)], ['Status', l.status], [l.record ? 'Permit date' : 'Reported', date(l.signalDate)], ['Found', date(l.foundOn)]].filter(([, x]) => x);
  return html`${staffTabs('/leads')}<p class="back"><a href="${BASE}">← Leads</a></p><div class="head"><div><p class="eyebrow">${{project: 'Project', designer: 'Designer', dealer: 'Dealer'}[l.kind]}</p><h1>${nameOf(l)}</h1></div>${band(s)}</div>
${l.kind === 'project' ? html`<p>${deal ? html`<a class="btn quiet" href="/portal/team/pipeline/${deal.id}">In the pipeline: project ${deal.number}</a>` : html`<a class="btn go" href="/portal/team/pipeline/new?lead=${l.id}">Add to pipeline</a>`}</p>` : ''}
<div class="split"><div><section class="card"><h2>What is happening</h2><p>${l.what}</p>${l.caution ? html`<p class="line-note"><b>Check first:</b> ${l.caution}</p>` : ''}<dl class="facts">${facts.map(([k, x]) => html`<div><dt>${k}</dt><dd>${x}</dd></div>`)}</dl></section>
${l.kind === 'project' ? html`<section class="card"><h2>Who is on it</h2>${l.team?.length ? html`<dl class="facts">${l.team.map(t => html`<div><dt>${t.role}</dt><dd>${t.firm}</dd></div>`)}</dl>` : html`<p class="muted">No company is named yet.</p>`}</section>` : ''}
${contacts(l)}
${linkedInTools(l, people, find, looked)}
<section class="card"><h2>Sources</h2><ul class="plain">${l.sources.map(x => html`<li><a href="${x.url}" rel="noreferrer" target="_blank">${x.title || new URL(x.url).host}</a></li>`)}</ul></section></div>
<aside>${l.kind === 'project' ? html`<section class="card"><h2>What to pitch</h2><ul class="plain pitch">${itemsFor(l, cat).map(i => html`<li>${i.img ? html`<img src="${i.img}" alt="" width="72" height="72" loading="lazy">` : html`<span></span>`}<div>${i.page ? html`<a href="${i.page}"><b>${i.name}</b></a>` : html`<b>${i.name}</b>`}<br><span class="muted">${i.maker}</span><br>${i.why.charAt(0).toUpperCase() + i.why.slice(1)}.</div></li>`)}</ul><p class="fine">Phone and Email use these items. Also worth a look: ${RULES.lines[l.sector].charAt(0).toLowerCase() + RULES.lines[l.sector].slice(1)}</p></section>` : ''}${s ? html`<section class="card"><h2>Why it scores ${s.total}</h2><dl class="facts">${s.parts.map(p => html`<div><dt>${p.name} ${p.points > 0 ? '+' : ''}${p.points}</dt><dd>${p.why.charAt(0).toUpperCase() + p.why.slice(1)}</dd></div>`)}</dl><p class="fine">Out of 100. The points are a starting guess until there are wins and losses to compare.</p></section>` : ''}</aside></div>`;
}

// the best of the latest week, on the rep's first page
export function homeLeads(rows, now = Date.now()) {
  const day = lastRun(rows), fresh = ranked(rows.filter(l => l.kind === 'project' && isNew(l, day)), now);
  return fresh.length ? html`<section class="card"><div class="head"><h2>New leads</h2><a href="${BASE}">All leads</a></div><ul class="plain brief">${fresh.slice(0, 4).map(l => html`<li><a href="${BASE}/${l.id}"><b>${nameOf(l)}</b></a> ${band(l.s)}<span class="muted">${[where(l), SECTOR[l.sector], ...size(l), firms(l, 'Architect')[0]].filter(Boolean).join(' · ')}</span></li>`)}</ul></section>` : '';
}
