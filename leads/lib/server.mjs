// The lead desk: a page on this machine only. It has no sign-in, so it answers nobody but this computer.
import {createServer} from 'node:http';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {score, RULES} from './score.mjs';
import {KINDS, Refused, today} from './store.mjs';
import {approve, block, blockers, composeLink, editDraft, footer, isClosed, makeDraft, markSent} from './outreach.mjs';
import {leadNext, nameOf} from './next.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const STAGES = {new: 'New', contacted: 'Contacted', replied: 'Replied', meeting: 'Meeting', won: 'Won', 'not-a-fit': 'Not a fit', 'do-not-contact': 'Do not contact'};
const css = readFileSync(new URL('./desk.css', import.meta.url), 'utf8');
const asset = n => readFileSync(new URL(`../../assets/${n}`, import.meta.url));
const FONTS = {'/saira.woff2': asset('saira.woff2'), '/instrument-serif.woff2': asset('instrument-serif.woff2')};
const long = d => new Date((d.length > 10 ? today(Date.parse(d)) : d) + 'T12:00:00Z').toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
const size = l => l.sqft ? `${l.sqft.toLocaleString('en-US')} sq ft` : l.value ? `$${l.value.toLocaleString('en-US')} job` : 'Size unknown';
const badge = l => { const s = score(l); return s ? `<span class="badge ${s.band.toLowerCase()}">${s.band} ${s.total}</span>` : `<span class="badge">${KINDS[l.kind]}</span>`; };

const page = (title, body, here = '') => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Cal lead desk</title><style>${css}</style>
<a class="skip" href="#main">Skip to content</a><header><a class="brand" href="/">Cal <b>lead desk</b></a><nav aria-label="Main">${[['/', 'Today'], ['/leads', 'Leads'], ['/blocked', 'Do not contact'], ['/settings', 'Settings']].map(([h, t]) => `<a href="${h}"${h === here ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav></header><main id="main">${body}</main></html>`;
const row = l => `<li><a href="/lead/${l.id}"><span><b>${esc(nameOf(l))}</b><small>${esc([l.city, size(l), KINDS[l.kind] !== 'Project' ? '' : long(l.signalDate)].filter(Boolean).join(' · '))}</small></span><span>${badge(l)}${l.stage !== 'new' ? `<span class="badge">${STAGES[l.stage]}</span>` : ''}</span></a></li>`;

const home = data => { const todo = leadNext(data), show = todo.slice(0, 12), open = data.leads.filter(l => !isClosed(l)); return page('Today', `<h1>Today</h1><p class="lede">${open.length} open leads. ${todo.length ? `${todo.length} things to do, best first.` : 'Nothing to do yet.'}</p>
${data.sender.name ? '' : '<p class="notice">Add your name and email under <a href="/settings">Settings</a> before writing to anyone.</p>'}
<ol class="list">${show.map(t => `<li><a href="${t.href}"><span><b>${esc(t.title)}</b><small>${esc(t.why)}</small></span></a></li>`).join('')}</ol>${todo.length > show.length ? `<p><a href="/leads">See all leads</a></p>` : ''}`, '/'); };
function leadsPage(data, q) {
  const kind = KINDS[q.get('kind')] ? q.get('kind') : 'project', closed = q.get('closed') === '1';
  const list = data.leads.filter(l => l.kind === kind && isClosed(l) === closed).sort((a, b) => (score(b)?.total ?? 0) - (score(a)?.total ?? 0) || nameOf(a).localeCompare(nameOf(b)));
  return page('Leads', `<h1>Leads</h1><nav class="tabs" aria-label="Kind of lead">${Object.entries(KINDS).map(([k, t]) => `<a href="/leads?kind=${k}"${k === kind && !closed ? ' aria-current="true"' : ''}>${t}s</a>`).join('')}<a href="/leads?kind=${kind}&closed=1"${closed ? ' aria-current="true"' : ''}>Closed</a></nav>
${list.length ? `<ul class="list">${list.map(row).join('')}</ul>` : '<p class="empty">None here.</p>'}${kind === 'project' && !closed ? `<p class="fine">Scores are a starting guess: size, fit, timing and place. ${RULES.strong} and up is strong.</p>` : ''}`, '/leads');
}
function leadPage(data, l, form, error) {
  const s = score(l), d = l.drafts.find(d => d.status !== 'sent'), why = d ? blockers(data, l, d) : [], c = l.contact, f = (action, inner, cls = '') => form(`/lead/${l.id}/${action}`, inner, cls), done = isClosed(l);
  const input = (name, label, value, type = 'text', hint = '') => `<label>${label}${hint ? `<small>${hint}</small>` : ''}<input name="${name}" type="${type}" value="${esc(value)}" maxlength="200"></label>`;
  return page(nameOf(l), `<p><a href="/leads?kind=${l.kind}">Leads</a></p><div class="head"><h1>${esc(nameOf(l))}</h1><p>${badge(l)} <span class="badge">${STAGES[l.stage]}</span></p></div>${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
<div class="split"><div><section><h2>What we know</h2><p>${esc(l.what)}</p>${l.caution ? `<p class="notice">${esc(l.caution)}</p>` : ''}<dl><dt>Where</dt><dd>${esc([l.address, l.city].filter(Boolean).join(', '))}</dd>${l.kind === 'project' ? `<dt>Size</dt><dd>${size(l)}</dd><dt>News date</dt><dd>${long(l.signalDate)}</dd>` : ''}<dt>Source</dt><dd>${l.sources.map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title || x.url)}</a>`).join('<br>')}</dd></dl>
${l.checked ? `<p class="fine">Checked by ${esc(l.checked.by)}, ${long(l.checked.at)}</p>` : done ? '' : f('check', `${input('by', 'Your name', data.sender.name)}<button>The source says this</button>`, 'inline')}</section>
${done ? '' : `<section><h2>Email</h2>${d ? `${d.status === 'approved' ? `<p class="notice">Approved by ${esc(d.approved.by)}. Send it from your mailbox, then record it here.</p><p class="row"><a class="btn" href="/lead/${l.id}/compose" target="_blank" rel="noopener noreferrer">Open in Gmail</a></p>${f('sent', '<button class="quiet">I sent it</button>')}` : ''}
${f('edit', `${input('subject', 'Subject', d.subject)}<label>Message<textarea name="body" rows="17" maxlength="5000">${esc(d.body)}</textarea></label><p class="fine pre">Added to every email:\n${esc(footer())}</p><button class="quiet">Save changes</button>`)}
${d.status === 'draft' ? why.length ? `<div class="notice"><b>Before this can be approved</b><ul>${why.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : f('approve', `${input('by', 'Approved by', data.sender.name)}<button>Approve this email</button>`, 'inline') : ''}` : ['replied', 'meeting'].includes(l.stage) ? '<p>They have answered, so carry on from your own mailbox.</p>' : f('draft', `<button>${l.drafts.length ? 'Write a follow-up' : 'Write a first email'}</button>`)}</section>`}
<section><h2>History</h2><ul class="log">${[...l.log].reverse().map(e => `<li><small>${long(e.at)}</small> ${esc(e.text)}</li>`).join('')}</ul>${f('note', `${input('text', 'Add a note', '')}<button class="quiet">Add note</button>`, 'inline')}</section></div>
<div><section><h2>Person</h2>${f('contact', `${input('name', 'Name', c.name)}${input('role', 'Role', c.role)}${input('email', 'Work email', c.email, 'email')}${input('source', 'Where the address came from', c.source, 'text', 'Their website, a card, a referral. Never guess one.')}<button class="quiet">Save person</button>`)}</section>
${s ? `<section><h2>Why ${s.total} out of 100</h2><dl>${s.parts.map(p => `<dt>${p.name} ${p.points}</dt><dd>${esc(p.why)}</dd>`).join('')}</dl></section>` : ''}
<section><h2>Move this lead</h2>${f('stage', `<label>Stage<select name="stage">${Object.entries(STAGES).filter(([k]) => k !== 'do-not-contact').map(([k, t]) => `<option value="${k}"${k === l.stage ? ' selected' : ''}>${t}</option>`).join('')}</select></label><button class="quiet">Save stage</button>`)}${c.email && l.stage !== 'do-not-contact' ? f('stop', '<button class="link">They asked us to stop</button>') : ''}</section></div></div>`);
}

export function serve(store, {port = 4830} = {}) {
  const token = randomBytes(24).toString('base64url');
  const form = (action, inner, cls = '') => `<form method="post" action="${action}" class="${cls}"><input type="hidden" name="token" value="${token}">${inner}</form>`;
  const send = (res, code, body, type = 'text/html; charset=utf-8') => res.writeHead(code, {'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}).end(body);
  const go = (res, to) => res.writeHead(303, {location: to, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer'}).end();
  const missing = res => send(res, 404, page('Not found', '<h1>Not found</h1><p><a href="/">Back to today</a></p>'));
  const settings = (data, error) => page('Settings', `<h1>Settings</h1>${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<p class="lede">Used to sign your emails.</p>${form('/settings', ['name', 'email', 'phone'].map(k => `<label>${{name: 'Your name', email: 'Your Cal email', phone: 'Phone'}[k]}<input name="${k}" type="${{name: 'text', email: 'email', phone: 'tel'}[k]}" value="${esc(data.sender[k])}" maxlength="120"></label>`).join('') + '<button>Save</button>', 'narrow')}`, '/settings');
  const blocked = (data, error) => page('Do not contact', `<h1>Do not contact</h1>${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}<p class="lede">Nobody here can be written to again. A web domain covers the whole company.</p>${form('/blocked', '<label>Email or web domain<input name="value" maxlength="200" required></label><button>Add</button>', 'inline')}${data.blocked.length ? `<ul class="log">${data.blocked.map(b => `<li>${esc(b.value)} <small>${long(b.at)}</small></li>`).join('')}</ul>` : '<p class="empty">Nobody yet.</p>'}`, '/blocked');
  const ACTIONS = {
    check(data, l, b) { if (!b.get('by')?.trim()) throw new Refused('Say who checked it.'); l.checked = {by: b.get('by').trim(), at: new Date().toISOString()}; return `Source checked by ${l.checked.by}`; },
    contact(data, l, b) {
      const c = Object.fromEntries(['name', 'role', 'email', 'source'].map(k => [k, String(b.get(k) ?? '').trim().slice(0, 200)])), moved = c.email !== l.contact.email, renamed = c.name !== l.contact.name;
      l.contact = c;
      for (const d of l.drafts) if (d.status !== 'sent' && (moved || renamed)) { d.status = 'draft'; delete d.approved; d.body = d.body.replace(/^Hello[^,\n]*,/, c.name ? `Hello ${c.name.split(' ')[0]},` : 'Hello,'); }
      return 'Person saved';
    },
    draft(data, l) { makeDraft(data, l); return 'Email drafted'; },
    edit(data, l, b) { editDraft(l, b.get('subject') ?? '', b.get('body') ?? ''); return 'Email edited'; },
    approve(data, l, b) { approve(data, l, b.get('by') ?? ''); return `Email approved by ${b.get('by').trim()}`; },
    sent(data, l) { markSent(data, l); return `Email sent to ${l.contact.email}`; },
    note(data, l, b) { const t = String(b.get('text') ?? '').trim(); if (!t) throw new Refused('The note is empty.'); return t; },
    stage(data, l, b) {
      const to = b.get('stage'); if (!STAGES[to] || to === 'do-not-contact') throw new Refused('Choose a stage.');
      if (l.stage === 'do-not-contact') throw new Refused('They asked not to be contacted, so this lead stays closed.');
      l.stage = to; if (to !== 'contacted') { l.followUpOn = ''; l.drafts = l.drafts.filter(d => d.status === 'sent'); } return `Moved to ${STAGES[to]}`;
    },
    stop(data, l) { block(data, l.contact.email, `Asked us to stop, ${nameOf(l)}`); return null; }
  };
  const server = createServer(async (req, res) => {
    try {
      const at = `127.0.0.1:${server.address().port}`;
      if (![at, at.replace('127.0.0.1', 'localhost')].includes(req.headers.host)) return send(res, 421, 'Wrong address', 'text/plain');
      const url = new URL(req.url, `http://${req.headers.host}`), path = url.pathname, m = path.match(/^\/lead\/([0-9a-f]{10})(?:\/([a-z]+))?$/);
      if (req.method === 'GET') {
        if (FONTS[path]) return send(res, 200, FONTS[path], 'font/woff2');
        const data = store.read(), l = m && data.leads.find(l => l.id === m[1]);
        if (path === '/') return send(res, 200, home(data));
        if (path === '/leads') return send(res, 200, leadsPage(data, url.searchParams));
        if (path === '/settings') return send(res, 200, settings(data));
        if (path === '/blocked') return send(res, 200, blocked(data));
        if (l && !m[2]) return send(res, 200, leadPage(data, l, form));
        if (l && m[2] === 'compose') { try { return go(res, composeLink(data, l)); } catch (e) { if (!(e instanceof Refused)) throw e; return send(res, 409, leadPage(data, l, form, e.message)); } }
        return missing(res);
      }
      if (req.method !== 'POST') return send(res, 405, 'Not allowed', 'text/plain');
      let raw = ''; for await (const chunk of req) { raw += chunk; if (raw.length > 60000) return send(res, 413, 'Too long', 'text/plain'); }
      const body = new URLSearchParams(raw), given = Buffer.from(body.get('token') ?? ''), want = Buffer.from(token);
      if (given.length !== want.length || !timingSafeEqual(given, want)) return send(res, 403, page('Reload', '<h1>This page is out of date</h1><p>Go <a href="/">back to today</a> and try again.</p>'));
      try {
        if (path === '/settings') { store.change(d => { d.sender = Object.fromEntries(['name', 'email', 'phone'].map(k => [k, String(body.get(k) ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)])); }); return go(res, '/'); }
        if (path === '/blocked') { store.change(d => block(d, body.get('value') ?? '', 'Added by hand')); return go(res, '/blocked'); }
        if (!m || !Object.hasOwn(ACTIONS, m[2] ?? '')) return missing(res);
        const found = store.change(d => { const l = d.leads.find(l => l.id === m[1]); if (!l) return false; const text = ACTIONS[m[2]](d, l, body); if (text) l.log.push({at: new Date().toISOString(), text: text.slice(0, 500)}); return true; });
        return found ? go(res, `/lead/${m[1]}`) : missing(res);
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        const data = store.read(), l = m && data.leads.find(l => l.id === m[1]);
        return send(res, 409, l ? leadPage(data, l, form, e.message) : path === '/blocked' ? blocked(data, e.message) : settings(data, e.message));
      }
    } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, page('Something went wrong', '<h1>Something went wrong</h1><p>Nothing was changed. <a href="/">Back to today</a></p>')); }
  });
  return new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', () => ok(server)));
}
