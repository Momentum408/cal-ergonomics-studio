import {readdirSync} from 'node:fs';
import {createCipheriv, createDecipheriv, createHash, createHmac, randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {loadConfig} from './config.mjs';
import {HttpError, backend} from './backend.mjs';
import {claims, hinted, sessions} from './session.mjs';
import {page, workspaces} from './layout.mjs';
import {serveSite, typeOf} from './site.mjs';
import * as v from './views.mjs';
import * as h from './home.mjs';
import {how} from './how.mjs';
import {designRoutes} from './design.mjs';
import {adminDealers, dealerRoutes} from './dealer.mjs';
import {csv, fileName, orderCsv} from './files.mjs';
import {serviceRoutes} from './service.mjs';
import {leadRoutes, leadRows} from './leads.mjs';
import {peopleFinder} from './people.mjs';
import {firmLookup} from './firm-lookup.mjs';
import {homeLeads} from './lead-views.mjs';
import {rulesOf, salesRoutes} from './sales-routes.mjs';
import {websiteRoutes} from './website.mjs';
import {colorRoutes} from './site-colors.mjs';
import {siteRecord} from './site-record.mjs';
import {mailbox} from './mailbox-routes.mjs';
import {siteData} from './catalogue.mjs';
import {goneNext, loopRoutes} from './loop.mjs';
import {checkState, commission, inbox, salesNext} from './sales.mjs';
import {readStart, startPage, startedPage} from './start.mjs';
import {ordersPage} from './order-views.mjs';
import {health} from './health.mjs';
import {PAGE_SIZE, accessLog, accessRows, visited} from './access.mjs';
import {DAYS, systemPage} from './system.mjs';
import {agentRoutes} from './agents.mjs';
import {saidCookie, saidFor, saidIn, saidText} from './said.mjs';
import {memoryRoutes, pricesFor} from './memory.mjs';

const siteRoot = fileURLToPath(new URL('../../', import.meta.url)), assets = fileURLToPath(new URL('../public/', import.meta.url));
const cfg = loadConfig(), watch = health((pages, events) => api.rpc(null, 'report_system', {p_instance: cfg.instanceId, p_pages: pages, p_events: events})), api = backend(cfg, (place, what) => { if (!place.endsWith('/report_system')) watch.error(place, what); }), jar = sessions(cfg), record = siteRecord({api, siteRoot, note: watch.job}), mail = mailbox({api, cfg}), cat = record.cat, finder = peopleFinder(cfg.peopleKey), weeklyLookup = firmLookup({api, finder, rowsOf: ctx => leadRows(api, ctx), note: watch.job});
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const ASSETS = new Set(['portal.css', 'gate.js', 'portal.js', 'store.js', 'save.js', 'signed-out.js', 'board-bridge.js', 'leads.js', 'start.js', 'website.js', 'past.js', 'sliders.js', 'room-photo.js', 'room-photo.css']);
const SECURITY = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin', 'cross-origin-opener-policy': 'same-origin',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

// dark is the dashboard's own look; light is kept for a year in the browser that chose it
const themeOf = req => /(?:^|;\s*)cal_portal_theme=light/.test(req.headers.cookie || '') ? 'light' : 'dark';
const themeCookie = theme => `cal_portal_theme=${theme === 'light' ? 'light' : 'dark'}; Path=/portal; Max-Age=31536000; SameSite=Lax${cfg.hosted ? '; Secure' : ''}`;
// Someone who creates an account to save a board confirms their email first; this brings them back to it, for a day.
const boardWaits = req => /(?:^|;\s*)cal_portal_board=1/.test(req.headers.cookie || '');
const boardCookie = on => `cal_portal_board=${on ? 1 : ''}; Path=/portal; Max-Age=${on ? 86400 : 0}; HttpOnly; SameSite=Lax${cfg.hosted ? '; Secure' : ''}`;
// ---------- small tools ----------
class Redirect { constructor(to, cookie, headers) { this.to = to; this.cookie = cookie; this.headers = headers; } }
const go = (to, cookie, headers) => new Redirect(to, cookie, headers);
const dayOf = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : null;
const text = (form, k, max = 5000) => String(form[k] ?? '').slice(0, max).trim();
const uuidOf = value => { if (!new RegExp(`^${UUID}$`).test(value || '')) throw new HttpError(404, 'Not found.'); return value; };
// only paths inside the portal, so a login link can never bounce someone to another site
// Where to go after signing in: a page of this site and nothing else. Work in progress on a public page keeps its address.
const PUBLIC_WORK = /^\/(products\/[\w-]+|catalogue|spaces)\/([\w-]+\.html)?$/;
export function safeNext(n) {
  if (typeof n !== 'string' || n.length > 1500 || !/^\/[^/\\]/.test(n) || /[\s\\\x00-\x1f]/.test(n)) return '';
  if (/^\/portal\/[\w\-/]*$/.test(n)) return n;
  const u = new URL(n, 'http://site.invalid');
  return u.origin === 'http://site.invalid' && PUBLIC_WORK.test(u.pathname) && !u.searchParams.has('board') ? u.pathname + u.search + u.hash : '';
}

// Slows password and code guessing. In memory: enough for one local process.
const attempts = new Map();
function limit(key, max, minutes) {
  const now = Date.now(), list = (attempts.get(key) || []).filter(t => now - t < minutes * 60000);
  if (attempts.size > 5000) attempts.clear();
  if (list.length >= max) throw new HttpError(429, `Too many attempts. Wait ${minutes} minutes and try again.`);
  attempts.set(key, [...list, now]);
}
async function readBody(req, most = 4e6) {
  const type = (req.headers['content-type'] || '').split(';')[0], max = type === 'application/json' ? most : 5e5, chunks = [];
  let size = 0;
  for await (const c of req) { if ((size += c.length) > max) throw new HttpError(413, 'That is too large to save.'); chunks.push(c); }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (type === 'application/json') { try { return JSON.parse(raw) || {}; } catch { throw new HttpError(400, 'Unreadable request.'); } }
  if (type !== 'application/x-www-form-urlencoded') throw new HttpError(415, 'Unsupported request.');
  return Object.fromEntries(new URLSearchParams(raw));
}

// What a person's browser needs to lock their board at rest: a name for the entry that isn't their account id,
// and a key only their own live session can fetch. The same every time, so unsaved edits open again after signing in.
const boardOwner = id => createHmac('sha256', cfg.cookieKey).update('cal-board-owner:' + id).digest('hex').slice(0, 24);
const boardKey = id => createHmac('sha256', cfg.cookieKey).update('cal-board-key:' + id).digest('base64url');
// Work an earlier revision left readable in a browser is locked for its owner even when their session is over: anyone
// may lock (it is only ever text the browser already holds), only the owner's live session can unlock.
const heldKey = owner => createHash('sha256').update(`cal-held-work:${cfg.cookieKey}:${owner}`).digest();
function sealHeld(owner, value) {
  if (!/^[0-9a-f]{24}$/.test(owner || '') || typeof value !== 'string') throw new HttpError(422, 'Unreadable request.');
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', heldKey(owner), iv), body = Buffer.concat([c.update(value, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}
function openHeld(owner, sealed) {
  try { const b = Buffer.from(String(sealed), 'base64url'), d = createDecipheriv('aes-256-gcm', heldKey(owner), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); }
  catch { throw new HttpError(422, 'That saved work cannot be opened.'); }
}

// ---------- session ----------
const fromAuth = (s, extra) => ({at: s.access_token, rt: s.refresh_token, exp: Date.now() + s.expires_in * 1000, ...extra});
async function hasMfa(token) { return ((await api.auth('/user', {token, method: 'GET'})).factors || []).some(f => f.status === 'verified'); }
// a code is asked for only while the database's switch is on (migration 0012)
async function asksCode(token) { const [has, on] = await Promise.all([hasMfa(token), api.rpc(token, 'two_step_on')]); return has && on; }
async function endSession(session) { if (session) await api.auth('/logout?scope=local', {token: session.at}).catch(() => {}); }

// Refreshing rotates the refresh token, so simultaneous requests from one browser share a single refresh.
const refreshing = new Map();
async function current(req, reply) {
  let s = jar.read(req);
  if (!s) return null;
  if (s.exp - Date.now() < 30000) {
    if (!refreshing.has(s.rt)) {
      const job = api.auth('/token?grant_type=refresh_token', {body: {refresh_token: s.rt}}).then(r => fromAuth(r, {mfa: s.mfa, recovery: s.recovery}));
      refreshing.set(s.rt, job); job.catch(() => {}).finally(() => setTimeout(() => refreshing.delete(s.rt), 5000).unref());
    }
    try { s = await refreshing.get(s.rt); reply.cookie = jar.set(s); }
    catch (e) { if (e.status === 503) throw e; reply.cookie = jar.clear(); return null; }
  }
  const c = claims(s.at);
  return {...s, sub: c.sub, email: c.email, aal: c.aal};
}
async function context(session) {
  const [live, profiles, companies, roles, editor, twoStep] = await Promise.all([api.rpc(session.at, 'session_live'), api.get(session.at, `profiles?id=eq.${session.sub}`), api.get(session.at, `memberships?user_id=eq.${session.sub}&select=role,companies(id,name,kind)&order=created_at`),
    api.get(session.at, `staff_roles?user_id=eq.${session.sub}&select=role`), api.get(session.at, `site_editors?user_id=eq.${session.sub}&select=user_id`), api.rpc(session.at, 'two_step_on')]);
  if (!live) throw new HttpError(401, 'Sign in to continue.');
  return {token: session.at, mfa: session.mfa, twoStep, user: {id: session.sub, owner: boardOwner(session.sub), email: session.email, name: profiles[0]?.full_name || session.email, named: !!profiles[0]},
    companies: companies.map(m => ({...m.companies, role: m.role})), staff: session.aal === 'aal2' || !twoStep ? [...roles.map(r => r.role), ...(roles.some(r => r.role !== 'developer') && editor.length ? ['editor'] : [])] : []}; // editing the website comes on top of a staff role
}
const companyOf = (ctx, id) => ctx.companies.find(c => c.id === id) || (() => { throw new HttpError(404, 'Not found, or you do not have access.'); })();
const needStaff = (ctx, role) => { if (!ctx.staff.includes(role)) throw new HttpError(404, 'Not found, or you do not have access.'); };

// ---------- reads ----------
const ITEMS = 'request_items(*),request_changes(id,author_name,lines,created_at)', PROPOSALS = 'proposals(id,revision,status,intro,valid_until,version,sent_at,proposal_items(request_item_id,unit_net,note),proposal_decisions(decision,po_number,note,decided_name,decided_at)),orders(reference,placed_on,expected_on,delivered_on,confirmed_on,shipped_on,tracking,note,recorded_name,version,updated_at),order_events(step,on_date,was_date,author_name,created_at)', UPDATES = 'request_updates(id,author_name,from_staff,body,created_at)';
// just enough to say how far a request is, for lists
const STATE = 'select=*,proposals(status,proposal_decisions(decision,decided_at)),orders(delivered_on,confirmed_on,shipped_on)&proposals.proposal_decisions.order=decided_at';
const order = '&request_items.order=line_no&proposals.order=revision.desc&proposals.proposal_decisions.order=decided_at&request_updates.order=created_at&request_changes.order=revision&order_events.order=created_at';
const one = rows => { if (!rows.length) throw new HttpError(404, 'Not found, or you do not have access.'); return rows[0]; };
const projectOf = async (ctx, cid, pid) => one(await api.get(ctx.token, `projects?id=eq.${pid}&company_id=eq.${cid}&select=*,project_items(*)&project_items.order=line_no`));
const SENT = 'emails(sent,at)'; // filed emails: one that Cal sent is a reply
const staffRequest = async (ctx, id) => one(await api.get(ctx.token, `quote_requests?id=eq.${id}&select=*,${ITEMS},${PROPOSALS},${UPDATES},${SENT},opportunities!inner(*),internal_notes(*)${order}&internal_notes.order=created_at`));

// "Already looked at" is set when a person opens a record, not when an open page checks its own access.
const seen = (ctx, record) => api.rpc(ctx.token, 'mark_seen', {p_record: record});
const seenBy = async ctx => new Map((await api.get(ctx.token, `record_seen?user_id=eq.${ctx.user.id}&select=record_id,seen_at`)).map(s => [s.record_id, s.seen_at]));
const SERVICE = 'service_requests?select=*,service_events(author_name,from_staff,status,body,created_at)&status=in.(requested,in_progress,out)';
const DESIGN = 'design_requests?select=*,design_request_events(author_name,from_staff,status,body,created_at)';

// ---------- signed out ----------
const guest = {
  'GET /portal/login': ({url, session}) => ({title: 'Sign in', narrow: true, body: v.login({open: !!session, closed: cfg.hosted, next: safeNext(url.searchParams.get('next'))})}),
  'POST /portal/login': async ({form, session}) => {
    const email = text(form, 'email', 254).toLowerCase(), next = safeNext(form.next);
    let s;
    try { limit('login:' + email, 10, 15); s = await api.auth('/token?grant_type=password', {body: {email, password: String(form.password || '')}}); }
    catch (e) {
      if (e.status >= 500) throw e;
      const error = e.status === 429 ? e.message : e.code === 'email_not_confirmed' ? 'Confirm your email first. The link is in the message we sent you.' : 'That email and password do not match.';
      return {status: e.status === 429 ? 429 : 401, title: 'Sign in', narrow: true, body: v.login({closed: cfg.hosted, error, email, next})};
    }
    attempts.delete('login:' + email);
    await endSession(session);
    const mfa = await asksCode(s.access_token);
    if (!mfa) opened(s.access_token, {p_page: 'sign-in', p_record: null});
    return go(mfa ? '/portal/mfa' + (next ? `?next=${encodeURIComponent(next)}` : '') : next || '/portal/', jar.set(fromAuth(s, {mfa})));
  },
  'GET /portal/signup': ({url}) => { const saving = url.searchParams.get('next') === '/portal/save'; return {title: 'Create your account', narrow: true, cookie: saving ? boardCookie(true) : undefined, body: v.signup({saving})}; },
  'POST /portal/signup': async ({req, form}) => {
    const email = text(form, 'email', 254).toLowerCase(), password = String(form.password || '');
    limit('mail:' + email, 5, 15);
    const again = error => ({status: 422, title: 'Create your account', narrow: true, body: v.signup({error, email, saving: boardWaits(req)})});
    if (password.length < 12) return again('Use at least 12 characters for your password.');
    if (Buffer.byteLength(password) > 72) return again('That password is too long. Use up to 72 characters.');
    // the answer is the same whether or not the address already has an account
    try { await api.auth('/signup', {body: {email, password}}); }
    catch (e) { if (e.code === 'validation_failed' || e.code === 'email_address_invalid') return again('Check the email address.'); if (e.code === 'weak_password') return again('Choose a stronger password.'); if (e.status >= 500) throw e; }
    return {title: 'Check your email', narrow: true, body: v.checkMail({kind: 'signup'})};
  },
  'GET /portal/recover': () => ({title: 'Reset your password', narrow: true, body: v.recover({})}),
  'POST /portal/recover': async ({form}) => {
    const email = text(form, 'email', 254).toLowerCase();
    limit('mail:' + email, 5, 15);
    await api.auth('/recover', {body: {email}}).catch(e => { if (e.status >= 500) throw e; });
    return {title: 'Check your email', narrow: true, body: v.checkMail({kind: 'recovery'})};
  },
  'GET /portal/confirm': ({url}) => {
    const type = url.searchParams.get('type'), hash = url.searchParams.get('token_hash') || '', ok = ['signup', 'recovery'].includes(type) && /^[\w-]{20,200}$/.test(hash);
    return {status: ok ? 200 : 400, title: 'Confirm', narrow: true, body: v.confirm({closed: cfg.hosted, type, hash: ok && hash, error: ok ? '' : 'This link is not complete.'})};
  },
  'POST /portal/confirm': async ({form, session}) => {
    const type = form.type === 'recovery' ? 'recovery' : 'signup';
    let s;
    try { s = await api.auth('/verify', {body: {type, token_hash: text(form, 'token_hash', 200)}}); }
    catch (e) { if (e.status >= 500) throw e; return {status: 400, title: 'Link expired', narrow: true, body: v.confirm({closed: cfg.hosted, type, error: 'This link has expired or was already used.'})}; }
    await endSession(session);
    const mfa = await asksCode(s.access_token), recovery = type === 'recovery';
    return go(mfa ? '/portal/mfa' : recovery ? '/portal/password' : '/portal/', jar.set(fromAuth(s, {mfa, recovery})));
  },
  // the public website's "Start a Project" button
  'GET /portal/start': () => ({title: 'Start a project', scripts: ['start.js'], body: startPage({test: cfg.hosted})}),
  'POST /portal/start': async ({req, form}) => {
    const {f, error, send} = readStart(form), again = (status, message) => ({status, title: 'Start a project', scripts: ['start.js'], body: startPage({f, error: message, test: cfg.hosted})});
    if (error) return again(422, error);
    if (form.website) return again(422, 'We could not send this. Please leave the hidden field empty, or call us.'); // only a script fills it in
    try {
      limit('start:' + (cfg.hosted && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress), 10, 60);
      return go('/portal/start/sent?n=' + Number(await api.rpc(null, 'start_project', send)));
    } catch (e) { if (![422, 429].includes(e.status)) throw e; return again(e.status, e.message); }
  },
  'GET /portal/start/sent': ({url}) => ({title: 'Project sent', narrow: true, body: startedPage({number: /^\d{4,9}$/.exec(url.searchParams.get('n') || '')?.[0], test: cfg.hosted})}),
  'POST /portal/api/seal': async ({form}) => { limit('seal:' + form.owner, 30, 5); return {json: {sealed: sealHeld(form.owner, form.text)}}; },
  'POST /portal/theme': ({form, req}) => { const from = URL.canParse(req.headers.referer || '') ? new URL(req.headers.referer) : null; return go(from && safeNext(from.pathname) || '/portal/', themeCookie(form.theme)); },
  'POST /portal/logout': async ({session}) => { await endSession(session); return go('/portal/signed-out', jar.clear(), {'clear-site-data': '"cache"'}); },
  'GET /portal/signed-out': () => ({title: 'Signed out', narrow: true, scripts: ['signed-out.js'], body: v.signedOut()}),
};

// The online test sends no mail and takes no sign-ups: people come in by a one-time link (scripts/hosted.mjs).
if (cfg.hosted) for (const page of ['signup', 'recover']) for (const method of ['GET', 'POST']) delete guest[`${method} /portal/${page}`];
if (cfg.hosted) guest['GET /portal/signup'] = ({url}) => go('/portal/login' + (url.searchParams.get('next') === '/portal/save' ? '?next=/portal/save' : ''));

// ---------- signed in, second step still open ----------
const secondStep = {
  'GET /portal/mfa': ({url}) => ({title: 'Two-step sign-in', narrow: true, body: v.mfa({next: safeNext(url.searchParams.get('next'))})}),
  'POST /portal/mfa': async ({form, session}) => {
    const next = safeNext(form.next);
    try {
      limit('code:' + session.sub, 6, 5);
      const s = await checkCode(session, (await api.auth('/user', {token: session.at, method: 'GET'})).factors.filter(f => f.status === 'verified'), form.code);
      attempts.delete('code:' + session.sub); opened(s.access_token, {p_page: 'sign-in', p_record: null});
      return go(session.recovery ? '/portal/password' : next || '/portal/', jar.set(fromAuth(s, {mfa: true, recovery: session.recovery})));
    } catch (e) {
      if (e.status >= 500) throw e;
      return {status: e.status === 429 ? 429 : 401, title: 'Two-step sign-in', narrow: true, body: v.mfa({next, error: e.status === 429 ? e.message : 'That code is not right. Enter the newest code from your app.'})};
    }
  },
};
async function checkCode(session, factors, code) {
  if (!/^\d{6}$/.test(String(code || '').trim())) throw new HttpError(422, 'Enter the 6-digit code.');
  let last;
  for (const f of factors) {
    try {
      const ch = await api.auth(`/factors/${f.id}/challenge`, {token: session.at});
      return await api.auth(`/factors/${f.id}/verify`, {token: session.at, body: {challenge_id: ch.id, code: code.trim()}});
    } catch (e) { last = e; }
  }
  throw last || new HttpError(422, 'No authenticator is set up.');
}

// ---------- signed in ----------
const securityPage = (ctx, extra = {}) => ({title: 'Account security', path: '/portal/security', narrow: true, body: v.security({ctx, ...extra})});
const welcomePage = async (ctx, extra = {}) => ({title: 'Welcome', narrow: true, body: v.welcome({ctx, invites: await api.rpc(ctx.token, 'my_invites'), ...extra})});
const boardItems = rows => rows.map(r => {
  const item = {id: r.product_id, space: r.space, zone: r.zone, qty: r.qty, note: r.note};
  if (r.cfg) item.cfg = {...r.cfg, ...(r.cfg.link && {link: cfg.origin + r.cfg.link})};
  return item;
});
const C = `/portal/c/(${UUID})`;
const member = [
  ['GET /portal/', ({ctx}) => go(workspaces(ctx).find(w => ['CE Team', 'Executive', 'Admin', 'System'].includes(w.label))?.href || (ctx.companies[0] ? `/portal/c/${ctx.companies[0].id}` : '/portal/welcome'))],
  ['GET /portal/how', ({ctx}) => ({title: 'How it works', path: '/portal/how', body: how({ctx})})],
  ['GET /portal/security', ({ctx}) => securityPage(ctx)],
  ['POST /portal/security/enrol', async ({ctx, session}) => {
    if (ctx.mfa || !ctx.twoStep) return go('/portal/security');
    const user = await api.auth('/user', {token: session.at, method: 'GET'});
    for (const f of user.factors || []) if (f.status !== 'verified') await api.auth(`/factors/${f.id}`, {token: session.at, method: 'DELETE'});
    const f = await api.auth('/factors', {token: session.at, body: {factor_type: 'totp', friendly_name: 'Authenticator', issuer: cfg.issuer}});
    const svg = f.totp.qr_code.replace(/^data:image\/svg\+xml;utf-?8,/, '');
    return securityPage(ctx, {enrol: {id: f.id, secret: f.totp.secret, qr: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64')}});
  }],
  ['POST /portal/security/verify', async ({ctx, session, form}) => {
    limit('code:' + session.sub, 6, 5);
    let s;
    try { s = await checkCode(session, [{id: uuidOf(form.factor)}], form.code); }
    catch (e) { if (e.status >= 500) throw e; return {...securityPage(ctx, {error: 'That code was not right. Set it up again and enter the newest code.'}), status: 422}; }
    await api.auth('/logout?scope=others', {token: s.access_token}).catch(() => {});
    return go('/portal/security', jar.set(fromAuth(s, {mfa: true})));
  }],
  ['GET /portal/password', ({session}) => ({title: 'Password', narrow: true, body: v.password({recovery: session.recovery})})],
  ['POST /portal/password', async ({session, form}) => {
    const again = (error, status = 422) => ({status, title: 'Password', narrow: true, body: v.password({error, recovery: session.recovery})}), next = String(form.password || '');
    if (next.length < 12 || Buffer.byteLength(next) > 72) return again('Use between 12 and 72 characters.');
    if (!session.recovery) {
      limit('login:' + session.email, 10, 15);
      try { const probe = await api.auth('/token?grant_type=password', {body: {email: session.email, password: String(form.current || '')}}); await api.auth('/logout?scope=local', {token: probe.access_token}); }
      catch (e) { if (e.status >= 500) throw e; return again('Your current password is not right.', 401); }
    }
    try { await api.auth('/user', {token: session.at, method: 'PUT', body: {password: next}}); }
    catch (e) {
      if (e.status >= 500) throw e;
      // someone with an authenticator needs it to change a password, even while sign-in doesn't ask for it
      if (e.code === 'insufficient_aal') { const {sub, email, aal, ...rest} = session; return go('/portal/mfa?next=/portal/password', jar.set({...rest, mfa: true})); }
      return again(e.code === 'same_password' ? 'Choose a password you have not used here.' : 'That password was not accepted. Choose a stronger one.');
    }
    await api.auth('/logout?scope=others', {token: session.at});
    const {sub, email, aal, ...rest} = session;
    return go('/portal/security', jar.set({...rest, recovery: false}));
  }],
  ['GET /portal/welcome', ({ctx}) => welcomePage(ctx)],
  ['POST /portal/welcome', async ({ctx, form, req}) => {
    const name = text(form, 'name', 120), company = text(form, 'company', 120);
    if (!name) return {...await welcomePage(ctx, {error: 'Enter your name.'}), status: 422};
    await api.rpc(ctx.token, 'complete_profile', {p_full_name: name});
    if (!company) return go('/portal/');
    const made = await api.rpc(ctx.token, 'create_company', {p_name: company});
    return go(boardWaits(req) ? '/portal/save' : '/portal/c/' + made);
  }],
  ['POST /portal/invites/accept', async ({ctx, form}) => {
    if (!ctx.user.named) await api.rpc(ctx.token, 'complete_profile', {p_full_name: ctx.user.email.split('@')[0]});
    return go('/portal/c/' + await api.rpc(ctx.token, 'accept_invite', {p_invite: uuidOf(form.invite)}));
  }],
  ['GET /portal/save', ({ctx}) => ctx.companies.length ? {title: 'Save your board', narrow: true, scripts: ['save.js'], cookie: boardCookie(false), body: v.save({ctx})} : go('/portal/welcome')],

  [`GET ${C}`, async ({ctx, m}) => {
    const company = companyOf(ctx, m[1]), mine = `company_id=eq.${m[1]}`, none = Promise.resolve([]), design = company.kind === 'design', dealer = company.kind === 'dealer';
    const [service, projects, requests, looked, reps, asked, boards, specs, quotes, schedules] = await Promise.all([api.get(ctx.token, `${SERVICE}&${mine}&service_events.order=created_at`), api.get(ctx.token, `projects?${mine}&select=*,project_items(*)&order=updated_at.desc&project_items.order=line_no`),
      api.get(ctx.token, `quote_requests?${mine}&select=*,${ITEMS},${PROPOSALS},${UPDATES}${order}&order=submitted_at.desc`), seenBy(ctx), api.rpc(ctx.token, 'my_reps'),
      design ? api.get(ctx.token, `${DESIGN},design_request_items(label,what)&${mine}&order=created_at.desc&design_request_events.order=created_at`) : none, design ? api.get(ctx.token, `spec_boards?${mine}&archived_at=is.null&select=id,name,updated_at,spec_lines(id,spec)&order=updated_at.desc`) : none, design ? api.get(ctx.token, `saved_specs?${mine}&archived_at=is.null&select=id`) : none,
      dealer ? api.get(ctx.token, `dealer_quotes?${mine}&select=*,dealer_quote_revisions(*,dealer_quote_lines(qty,unit_net,unit_sell)),dealer_quote_messages(author_name,from_staff,body,created_at)&order=updated_at.desc&dealer_quote_revisions.order=revision.desc&dealer_quote_messages.order=created_at`) : none, dealer ? api.get(ctx.token, `price_schedules?${mine}&status=eq.active&select=id,quote_id,name,effective_from,effective_to`) : none]);
    const stale = new Map(await Promise.all(quotes.filter(q => q.outcome === 'open' && q.dealer_quote_revisions[0].status === 'draft').map(async q => [q.id, await api.rpc(ctx.token, 'dealer_draft_check', {p_quote: q.id})])));
    const shown = requests.map(r => ({...r, proposals: r.proposals.filter(p => p.status !== 'draft')})), names = new Map(reps.map(r => [r.request_id, r.rep_name]));
    const next = [...h.clientNext({company, projects, requests: shown, seen: looked, reps: names}), ...h.serviceNext({base: `/portal/c/${company.id}`, rows: service, seen: looked}), ...design ? h.designNext({company, asked, boards, seen: looked}) : [], ...dealer ? h.dealerNext({company, quotes, stale, schedules, seen: looked}) : []];
    return {title: company.name, body: h.company({company, projects, requests: shown, reps: names, next, cat, extra: design ? h.designPart({company, asked, boards, specs: specs.length}) : dealer ? h.dealerPart({company, quotes}) : ''})};
  }],
  [`GET ${C}/projects`, async ({ctx, m}) => {
    const company = companyOf(ctx, m[1]), [projects, requests] = await Promise.all([api.get(ctx.token, `projects?company_id=eq.${m[1]}&select=*,project_items(qty,unit_list)&order=updated_at.desc`), api.get(ctx.token, `quote_requests?company_id=eq.${m[1]}&select=*,request_items(id,qty,revision),proposals(id,revision,status,valid_until,proposal_items(request_item_id,unit_net),proposal_decisions(decision,decided_at)),orders(delivered_on,confirmed_on,shipped_on)&proposals.proposal_decisions.order=decided_at&order=submitted_at.desc`)]);
    return {title: 'Projects', body: v.studio({ctx, company, projects, requests: requests.map(r => ({...r, proposals: r.proposals.filter(p => p.status !== 'draft')}))})};
  }],
  [`GET ${C}/p/(${UUID})`, ({ctx, m}) => projectPage(ctx, m)],
  [`POST ${C}/p/(${UUID})/submit`, async ({ctx, m, form}) => {
    companyOf(ctx, m[1]); await projectOf(ctx, m[1], m[2]);
    try {
      const r = await api.rpc(ctx.token, 'submit_quote_request', {p_project: m[2], p_expected_version: +form.version || 0, p_message: text(form, 'message', 4000), p_key: uuidOf(form.key), p_needed_by: dayOf(form.needed_by), p_deliver_to: text(form, 'deliver_to', 400), p_delivery: ['dock', 'inside', 'installed'].includes(form.delivery) ? form.delivery : ''});
      return go(`/portal/c/${m[1]}/r/${r.request_id}`);
    } catch (e) { if (![409, 422].includes(e.status)) throw e; return {...await projectPage(ctx, m, e.message, form), status: e.status}; }
  }],
  [`GET ${C}/r/(${UUID})`, async ({ctx, m, visit}) => { const page = await requestPage(ctx, m); if (visit) await seen(ctx, m[2]); return page; }],
  [`POST ${C}/r/(${UUID})/answer`, async ({ctx, m, form}) => {
    await requestPage(ctx, m);
    try { await api.rpc(ctx.token, 'decide_proposal', {p_proposal: uuidOf(form.proposal), p_decision: text(form, 'decision', 20), p_po: text(form, 'po', 60), p_note: text(form, 'note', 2000)}); return go(`/portal/c/${m[1]}/r/${m[2]}`); }
    catch (e) { if (![400, 403, 409, 422].includes(e.status)) throw e; return {...await requestPage(ctx, m, e.message), status: e.status}; }
  }],
  [`POST ${C}/r/(${UUID})/message`, async ({ctx, m, form}) => { companyOf(ctx, m[1]); await api.rpc(ctx.token, 'post_update', {p_request: m[2], p_body: text(form, 'body', 4000)}); return go(`/portal/c/${m[1]}/r/${m[2]}`); }],
  [`GET ${C}/orders`, async ({ctx, m}) => {
    const company = companyOf(ctx, m[1]), [rows, reps] = await Promise.all([api.get(ctx.token, `quote_requests?company_id=eq.${m[1]}&select=*,${ITEMS},${PROPOSALS}${order.replace('&request_updates.order=created_at', '')}&order=submitted_at.desc`), api.rpc(ctx.token, 'my_reps')]);
    return {title: 'Orders', body: ordersPage({company, rows: rows.map(r => ({...r, proposals: r.proposals.filter(p => p.status !== 'draft')})), reps: new Map(reps.map(r => [r.request_id, r.rep_name])), cat})};
  }],
  [`GET ${C}/people`, ({ctx, m}) => peoplePage(ctx, m[1])],
  [`POST ${C}/people/invite`, ({ctx, m, form}) => peopleAction(ctx, m[1], 'invite_member', {p_company: m[1], p_email: text(form, 'email', 254), p_role: form.role === 'owner' ? 'owner' : 'member'})],
  [`POST ${C}/people/revoke`, ({ctx, m, form}) => peopleAction(ctx, m[1], 'revoke_invite', {p_invite: uuidOf(form.invite)})],
  [`POST ${C}/people/remove`, async ({ctx, m, form}) => { const r = await peopleAction(ctx, m[1], 'remove_member', {p_company: m[1], p_user: uuidOf(form.user)}); return r instanceof Redirect && form.user === ctx.user.id ? go('/portal/') : r; }],
  [`POST ${C}/trade`, ({ctx, m, form}) => peopleAction(ctx, m[1], 'apply_for_trade', {p_company: m[1], p_kind: form.kind === 'dealer' ? 'dealer' : 'design', p_details: text(form, 'details', 2000)})],

  ['GET /portal/team', async ({ctx}) => {
    needStaff(ctx, 'rep');
    const [service, rows, design, dealerQuotes, schedules, accounts, looked, leads, deals, firms, rules] = await Promise.all([api.get(ctx.token, `${SERVICE.replace('service_events(', 'service_work!inner(assigned_to),service_events(')}&service_events.order=created_at`), pipeline(ctx), api.get(ctx.token, `${DESIGN},design_request_work!inner(assigned_to)&status=in.(requested,in_progress)&order=created_at.desc&design_request_events.order=created_at`), api.rpc(ctx.token, 'rep_dealer_quotes'),
      api.get(ctx.token, 'price_schedules?select=id,company_id,quote_id,name,status,review_note,created_at&order=created_at.desc'), api.get(ctx.token, `dealer_accounts?rep_id=eq.${ctx.user.id}&select=companies(id,name)`), seenBy(ctx), leadRows(api, ctx), api.get(ctx.token, 'deals?stage=in.(new,talking,specified,quoted)'), api.get(ctx.token, `accounts?owner_id=eq.${ctx.user.id}&archived_at=is.null`), rulesOf(api, ctx)]);
    const me = ctx.user.id, waiting = inbox({requests: rows, deals, design, service, dealerQuotes, rules}), late = waiting.filter(x => x.state === 'late').length, next = [...await mail.next(ctx), ...goneNext({rows, me, cat}), ...salesNext({me, deals, accounts: firms, rules}), ...h.serviceNext({base: '/portal/team', rows: service, seen: looked, staff: true, me}), ...h.repNext({me, rows, productName: id => cat.product(id).name, design, dealerQuotes, returned: h.stillReturned(schedules), seen: looked, companies: new Map(accounts.map(a => [a.companies.id, a.companies.name]))})];
    const lateAt = new Set(waiting.filter(x => x.state === 'late').map(x => x.href)); // the inbox and this page call the same reply late
    for (const x of next) if (lateAt.has(x.href)) Object.assign(x, {tone: 0, late: true, why: /\blate\b/.test(x.why) ? x.why : `The first reply is late. ${x.why}`, ...(/^Prepare a proposal/.test(x.title) && {title: x.title.replace('Prepare a proposal for', 'Send a first reply for'), do: 'Reply', href: `${x.href}#client`})});
    return {title: 'Your day', body: h.team({ctx, rows, next, leads: homeLeads(leads), counts: [[waiting.length, `Waiting for a first reply${late ? `, ${late} late` : ''}`, '/portal/team/inbox'], [waiting.filter(x => !x.owner).length, 'Without a rep', '/portal/team/inbox'], [rows.filter(r => r.opportunities.assigned_to === me && !['won', 'lost'].includes(r.opportunities.stage)).length + deals.filter(d => d.owner_id === me).length, 'Your open projects', '/portal/team/pipeline'], [firms.filter(a => ['late', 'today'].includes(checkState(a))).length, 'Check-ins due', '/portal/team/checkins'],
      [design.length, 'Samples and files open', '/portal/team/samples'], [service.length, 'Loans and claims open', '/portal/team/service'], [dealerQuotes.filter(q => q.waiting && q.outcome === 'open').length, 'Dealer quotes waiting', '/portal/team/dealers']]})};
  }],
  ['GET /portal/team/requests', async ({ctx}) => { needStaff(ctx, 'rep'); return {title: 'Requests', body: v.team({ctx, rows: await pipeline(ctx)})}; }],
  [`GET /portal/team/r/(${UUID})`, async ({ctx, m, visit}) => { const page = await teamPage(ctx, m[1]); if (visit) await seen(ctx, m[1]); return page; }],
  [`POST /portal/team/r/(${UUID})/(claim|update|note|proposal|send|close|follow|forecast|hand-over|order)`, async ({ctx, m, form}) => {
    needStaff(ctx, 'rep');
    const id = m[1], r = await staffRequest(ctx, id);
    const act = {
      claim: () => ['claim_request', {}], update: () => ['post_update', {p_body: text(form, 'body', 4000)}], note: () => ['add_internal_note', {p_body: text(form, 'body', 4000)}],
      proposal: () => ['save_proposal', {p_intro: text(form, 'intro', 4000), p_valid_until: dayOf(form.valid_until), p_expected_version: form.version ? +form.version : null,
        p_lines: priced(r, form).map(l => ({item: l.id, unit_net: price(form['net_' + l.id]), note: text(form, 'note_' + l.id, 2000)}))}],
      send: () => ['send_proposal', {p_proposal: uuidOf(form.proposal), p_expected_version: +form.version || 0}],
      order: () => ['record_order', {p_reference: text(form, 'reference', 120), p_placed_on: dayOf(form.placed_on), p_expected_on: dayOf(form.expected_on), p_delivered_on: dayOf(form.delivered_on), p_note: text(form, 'note', 1000), p_expected_version: form.version ? +form.version : null, p_confirmed_on: dayOf(form.confirmed_on), p_shipped_on: dayOf(form.shipped_on), p_tracking: text(form, 'tracking', 200)}],
      forecast: () => ['set_forecast', {p_value: price(form.value), p_close: dayOf(form.close), p_chance: form.chance === '' || form.chance == null ? null : Math.round(price(form.chance))}],
      follow: () => ['set_follow_up', {p_on: form.clear ? null : dayOf(form.on), p_note: text(form, 'note', 300)}],
      'hand-over': () => ['hand_over_request', {p_to: form.to === 'queue' ? null : uuidOf(form.to), p_note: text(form, 'note', 2000)}],
      close: () => ['close_opportunity', {p_won: form.won === 'yes' ? true : form.won === 'no' ? false : null, p_note: text(form, 'note', 1000)}],
    }[m[2]];
    try { const [fn, args] = act(); await api.rpc(ctx.token, fn, fn === 'send_proposal' ? args : {p_request: id, ...args}); return go(m[2] === 'hand-over' ? '/portal/team' : `/portal/team/r/${id}`); }
    catch (e) {
      if (![400, 403, 409, 422].includes(e.status)) throw e;
      const page = await teamPage(ctx, id, e.message, m[2] === 'proposal' ? form : null).catch(() => { throw e; }); // another rep took it: it is no longer visible here
      return {...page, status: e.status};
    }
  }],
  [`GET /portal/team/r/(${UUID})/order\\.csv`, async ({ctx, m}) => {
    needStaff(ctx, 'rep'); const r = await staffRequest(ctx, m[1]), p = r.proposals.find(x => x.status === 'sent'), d = h.decisionOf(r); if (r.opportunities.assigned_to !== ctx.user.id || d?.decision !== 'approved') throw new HttpError(404, 'Not found, or you do not have access.');
    return {file: orderCsv({r, p, d, cat: cat.on(p.sent_at), delivery: v.DELIVERY[r.delivery]}), name: fileName('order', String(r.number), 'r' + p.revision) + '.csv', type: 'text/csv; charset=utf-8'};
  }],
  ['GET /portal/executive', async ({ctx}) => {
    needStaff(ctx, 'executive');
    const rows = await pipeline(ctx), reps = await names(ctx, [...new Set(rows.map(r => r.opportunities.assigned_to).filter(Boolean))]);
    return {title: 'Pipeline', body: v.executive({rows, rep: v.report(rows, cat, reps)})};
  }],
  ['GET /portal/executive/pipeline.csv', async ({ctx}) => {
    needStaff(ctx, 'executive'); const rows = await pipeline(ctx), reps = await names(ctx, [...new Set(rows.map(r => r.opportunities.assigned_to).filter(Boolean))]);
    return {file: v.pipelineCsv(rows, reps), name: `cal-pipeline-${h.today()}.csv`, type: 'text/csv; charset=utf-8'};
  }],
  [`GET /portal/executive/r/(${UUID})`, async ({ctx, m}) => {
    needStaff(ctx, 'executive'); const r = await staffRequest(ctx, m[1]), rep = r.opportunities.assigned_to;
    return {title: `Request ${r.number}`, body: await mail.under(ctx, 'request_id', r.id, v.staffRequest({ctx, r, cat, readOnly: true, base: '/portal/executive', repName: rep && (await names(ctx, [rep])).get(rep)}))};
  }],
  ['GET /portal/admin', ({ctx}) => adminPage(ctx)],
  ['GET /portal/admin/audit', async ({ctx, url}) => { const l = await logged(ctx, url, PAGE_SIZE + 1); return {title: 'Access log', body: accessLog({...l, rows: l.rows.slice(0, PAGE_SIZE), more: l.rows.length > PAGE_SIZE})}; }],
  ['GET /portal/admin/audit\\.csv', async ({ctx, url}) => { const l = await logged(ctx, url, 10000); return {file: csv(accessRows(l.show, l.rows, l.people)), name: `cal-access-log-${l.show}-${h.today()}.csv`, type: 'text/csv; charset=utf-8'}; }],
  ['GET /portal/system', async ({ctx, visit}) => {
    needStaff(ctx, 'developer'); if (visit) { await watch.flush(); await watch.flush(); } // the second one sends what came in while an earlier one was on its way
    const since = new Date(Date.now() - DAYS * 864e5).toISOString().slice(0, 10), asked = performance.now(), checks = await api.rpc(ctx.token, 'system_checks'), answered = performance.now() - asked;
    const [pages, events] = await Promise.all([api.get(ctx.token, `system_pages?day=gte.${since}&limit=5000`), api.get(ctx.token, `system_events?day=gte.${since}&limit=5000`)]);
    return {title: 'System health', body: systemPage({pages, events, checks, answered, version: (process.env.RENDER_GIT_COMMIT || '').slice(0, 7), expected: newest, hosted: cfg.hosted})};
  }],
  ['POST /portal/admin/(grant|revoke)', ({ctx, m, form}) => adminAction(ctx, m[1] + '_staff_role', {p_user: uuidOf(form.user), p_role: ['rep', 'executive', 'admin', 'developer'].includes(form.role) ? form.role : null})],
  ['POST /portal/admin/trade', ({ctx, form}) => adminAction(ctx, 'review_trade_application', {p_application: uuidOf(form.application), p_approve: {approve: true, decline: false}[form.decision] ?? null, p_note: text(form, 'note', 1000)})],
  ['POST /portal/admin/trade/end', ({ctx, form}) => adminAction(ctx, 'end_trade_access', {p_company: uuidOf(form.company), p_note: text(form, 'note', 1000)})],

  ['POST /portal/api/unseal', ({ctx, form}) => ({json: {text: openHeld(ctx.user.owner, form.sealed)}})],
  // used by the project board on the public pages of this same local origin
  ['POST /portal/api/save', async ({ctx, form}) => {
    const items = Array.isArray(form.items) ? form.items : [];
    const unknown = items.find(i => !cat.has(String(i?.id)));
    if (unknown) throw new HttpError(422, 'One product on this board is no longer in the catalogue. Remove it and save again.');
    const r = await api.rpc(ctx.token, 'save_board', {p_company: uuidOf(form.company), p_project: form.project ? uuidOf(form.project) : null, p_name: text(form, 'name', 121), p_items: items, p_expected_version: Number.isInteger(form.version) ? form.version : null, p_save_key: form.key ? uuidOf(form.key) : null});
    const [sent] = r.changed && r.version > 1 ? await api.get(ctx.token, `quote_requests?project_id=eq.${r.project_id}&status=neq.closed&select=number`) : [];
    return {json: {...r, request: sent?.number, company: form.company, url: `/portal/c/${form.company}/p/${r.project_id}`}};
  }],
  [`GET /portal/api/projects/(${UUID})`, async ({ctx, m}) => {
    const p = one(await api.get(ctx.token, `projects?id=eq.${m[1]}&select=*,project_items(*)&project_items.order=line_no`));
    return {json: {project: p.id, company: p.company_id, name: p.name, version: p.version, items: boardItems(p.project_items)}};
  }],
  ['POST /portal/admin/dealer-rep', ({ctx, form}) => adminAction(ctx, 'set_dealer_rep', {p_company: uuidOf(form.company), p_user: form.user ? uuidOf(form.user) : null})],
  ['POST /portal/admin/editor', ({ctx, form}) => adminAction(ctx, 'set_site_editor', {p_user: uuidOf(form.user), p_on: form.on === 'yes'})],
  ...agentRoutes({api, go, text, needStaff, one}),
  ...memoryRoutes({api, cat, go, text, uuidOf, dayOf, needStaff, one, UUID, limit}),
  ...colorRoutes({api, go, needStaff, one, record}),
  ...loopRoutes({api, cat, needStaff, pipeline: ctx => pipeline(ctx), site: siteData(siteRoot)}),
  ...websiteRoutes({api, go, text, uuidOf, needStaff, one, UUID, names: (...a) => names(...a), limit, record, siteRoot}),
  ...mail.routes({go, needStaff, one, uuidOf, UUID, limit, names: (...a) => names(...a)}),
  ...salesRoutes({api, mail, cat, go, text, uuidOf, dayOf, needStaff, one, UUID, names: (...a) => names(...a), requests: ctx => pipeline(ctx), DESIGN, SERVICE}),
  ...leadRoutes({api, mail, cat, needStaff, one, go, UUID, limit, finder, note: watch.job}),
  ...serviceRoutes({api, cat, go, text, uuidOf, companyOf, needStaff, one, UUID, seen}),
  ...dealerRoutes({api, cat, go, text, uuidOf, companyOf, needStaff, one, UUID, origin: cfg.origin, seen}),
  ...designRoutes({api, cat, go, text, uuidOf, companyOf, needStaff, one, UUID, origin: cfg.origin, seen}),
].map(([key, run]) => { const [method, path] = key.split(' '); return {method, re: new RegExp(`^${path}$`), run}; });

const price = s => { const t = String(s ?? '').trim(); if (!t) return null; const n = Number(t); if (!Number.isFinite(n) || n < 0) throw new HttpError(422, 'Prices must be zero or more. Leave a price empty for price on request.'); return n; };
const names = async (ctx, ids) => new Map(ids.length ? (await api.get(ctx.token, `profiles?id=in.(${ids.join(',')})&select=id,full_name`)).map(p => [p.id, p.full_name]) : []);
// the lines on the rep's screen, unless the client saved a change since it was opened
const priced = (r, form) => { const lines = h.linesNow(r); if (lines.some(l => form['net_' + l.id] === undefined)) throw new HttpError(409, 'The client changed this request while you were pricing it. Your prices are kept below. Check the new lines, then save.'); return lines; };
const pipeline = ctx => api.get(ctx.token, `quote_requests?select=*,${ITEMS},${PROPOSALS},${UPDATES},${SENT},opportunities!inner(*)${order}&order=submitted_at.desc`);
async function requestPage(ctx, m, error) {
  const company = companyOf(ctx, m[1]), [rows, reps] = await Promise.all([api.get(ctx.token, `quote_requests?id=eq.${m[2]}&company_id=eq.${m[1]}&select=*,${ITEMS},${PROPOSALS},${UPDATES}${order}`), api.rpc(ctx.token, 'my_reps')]), r = one(rows);
  // a colleague may also be on the Cal team; the client page still never shows a draft
  return {title: `Request ${r.number}`, body: v.request({company, r: {...r, proposals: r.proposals.filter(p => p.status !== 'draft')}, cat, error, rep: reps.find(x => x.request_id === r.id)?.rep_name})};
}
async function projectPage(ctx, m, error, typed) {
  const company = companyOf(ctx, m[1]), [p, requests] = await Promise.all([projectOf(ctx, m[1], m[2]), api.get(ctx.token, `quote_requests?project_id=eq.${m[2]}&${STATE}&order=submitted_at.desc&limit=1`)]);
  return {title: p.name, body: v.project({company, p, request: requests[0], cat, error, typed})};
}
async function teamPage(ctx, id, error, typed) { needStaff(ctx, 'rep'); const [r, colleagues, rules, prices] = await Promise.all([staffRequest(ctx, id), api.rpc(ctx.token, 'rep_colleagues'), rulesOf(api, ctx), pricesFor(api, ctx, id)]); return {title: `Request ${r.number}`, body: await mail.under(ctx, 'request_id', r.id, v.staffRequest({ctx, r, cat, error, typed, colleagues, rules, prices, base: '/portal/team'}))}; }
async function peoplePage(ctx, cid, error) {
  const company = companyOf(ctx, cid), owner = company.role === 'owner';
  const [members, invites, applications] = await Promise.all([api.get(ctx.token, `memberships?company_id=eq.${cid}&order=created_at`), owner ? api.get(ctx.token, `invites?company_id=eq.${cid}&accepted_at=is.null&revoked_at=is.null&order=created_at`) : [], api.get(ctx.token, `trade_applications?company_id=eq.${cid}&select=id,kind,status,created_at,review_note&order=created_at.desc`)]);
  const n = await names(ctx, members.map(x => x.user_id));
  return {title: 'People and settings', body: v.people({ctx, company, owner, invites, applications, error, members: members.map(x => ({...x, name: n.get(x.user_id) || 'Name not set'}))})};
}
async function peopleAction(ctx, cid, fn, args) {
  companyOf(ctx, cid);
  try { await api.rpc(ctx.token, fn, args); return go(`/portal/c/${cid}/people`); }
  catch (e) { if (![400, 409, 422].includes(e.status)) throw e; return {...await peoplePage(ctx, cid, e.message), status: e.status}; }
}
// manufacturers with recorded orders and no commission rate for them
async function noRates(ctx) { const [lines, rates] = await Promise.all([api.rpc(ctx.token, 'commission_orders'), api.get(ctx.token, 'commission_rates?select=maker,percent,effective_from,pays_after_days')]); return commission({lines, rates, payments: [], cat}).makers.filter(m => m.noRate); }
async function adminPage(ctx, error) {
  needStaff(ctx, 'admin');
  const [people, apps, companies, editors] = await Promise.all([api.rpc(ctx.token, 'admin_people'), api.get(ctx.token, 'trade_applications?status=eq.pending&select=id,company_id,kind,details,created_at&order=created_at'), api.get(ctx.token, 'companies?select=id,name,kind,created_at&order=name'), api.get(ctx.token, 'site_editors?select=user_id')]);
  const byId = new Map(companies.map(c => [c.id, c.name])), trade = companies.filter(c => c.kind !== 'client'), unrated = await noRates(ctx), dealers = await adminDealers({api, token: ctx.token, people, trade, names: byId, apps, unrated});
  return {title: 'People and access', body: v.admin({ctx, editors: new Set(editors.map(e => e.user_id)), people, apps, companies: byId, trade, dealers: dealers.html, next: dealers.next, error})};
}
const newest = readdirSync(new URL('../db/migrations/', import.meta.url)).filter(f => f.endsWith('.sql')).sort(); // the database changes this code was written for
async function logged(ctx, url, limit) {
  needStaff(ctx, 'admin');
  const show = url.searchParams.get('show') === 'changed' ? 'changed' : 'opened', people = await api.rpc(ctx.token, 'admin_people'), who = people.find(p => p.user_id === url.searchParams.get('who'))?.user_id || '', before = /^\d{1,15}$/.exec(url.searchParams.get('before') || '')?.[0] || '';
  return {show, people, who, before, rows: await api.get(ctx.token, `${show === 'opened' ? 'access_log' : 'audit_log'}?order=id.desc&limit=${limit}${who ? `&actor_id=eq.${who}` : ''}${before ? `&id=lt.${before}` : ''}`)};
}
async function adminAction(ctx, fn, args) {
  needStaff(ctx, 'admin');
  try { await api.rpc(ctx.token, fn, args); return go('/portal/admin'); }
  catch (e) { if (![400, 403, 409, 422].includes(e.status)) throw e; return {...await adminPage(ctx, e.message), status: e.status}; }
}

// An open page asks whether it may stay on screen. The answer comes from building that page again with today's rights,
// so it follows every rule the page itself follows: membership, role, assignment, and the database's own row rules.
const find = (method, path) => { for (const r of member) { const m = r.method === method && path.match(r.re); if (m) return {...r, m}; } };
const markOf = (session, view) => api.rpc(session.at, 'access_mark', {p_record: view.startsWith('/portal/team/') && view.match(new RegExp(UUID))?.[0] || null});
async function mayView(ctx, session, view) {
  let url; try { url = new URL(view, cfg.origin); } catch { return false; }
  const route = url.origin === cfg.origin && !url.pathname.startsWith('/portal/api/') && find('GET', url.pathname);
  if (!route) return true; // an error page: nothing private on it
  try { await route.run({ctx, session, url, m: route.m, form: null}); return true; }
  catch (e) { if (e instanceof HttpError && [403, 404].includes(e.status)) return false; throw e; }
}
// the page a form's answer stands for, when the answer is shown at the form's own address
function viewOf(url, method) {
  if (method === 'GET') return url.pathname + url.search;
  let path = url.pathname;
  while (path.length > 8 && !find('GET', path)) path = path.slice(0, path.lastIndexOf('/'));
  return path;
}

// ---------- request handling ----------
async function portal(req, url, reply) {
  const key = `${req.method} ${url.pathname}`, isApi = url.pathname.startsWith('/portal/api/');
  if (!['GET', 'POST'].includes(req.method)) throw new HttpError(405, 'Not supported.');
  // every change must come from a page on this exact origin
  if (req.method === 'POST' && (req.headers.origin !== cfg.origin || !['same-origin', undefined].includes(req.headers['sec-fetch-site']))) throw new HttpError(403, 'This request did not come from the Cal Ergonomics portal.');
  // Asked every few seconds by an open private page. It never renews the session, sets a cookie or builds the page.
  if (key === 'GET /portal/api/mark') {
    const s = jar.read(req), c = s && claims(s.at);
    if (!s || s.mfa && c.aal !== 'aal2') return {json: {mark: null}};
    try { return {json: {mark: await markOf(s, url.searchParams.get('page') || '')}}; } catch (e) { if (e.status !== 401) throw e; return {json: {mark: null}}; }
  }
  const session = await current(req, reply);
  if (key === 'GET /portal/api/me') {
    if (!session || session.mfa && session.aal !== 'aal2') return {json: {signedIn: false}};
    if (!hinted(req)) reply.cookie ||= jar.hint;
    try {
      const view = url.searchParams.get('page'), mark = view && await markOf(session, view); // first, so a change during the checks below still shows
      const ctx = await context(session);
      return {json: {signedIn: true, ...(view && {mark}), owner: ctx.user.owner, key: boardKey(ctx.user.id), name: ctx.user.name, ...(view && {page: await mayView(ctx, session, view)})}};
    }
    catch (e) { if (e.status !== 401) throw e; reply.cookie = jar.clear(); return {json: {signedIn: false}}; }
  }
  // a catalog file is bigger than any other form, and only someone signed in may send one
  const form = req.method === 'POST' ? await readBody(req, session && url.pathname === '/portal/api/website/upload' ? 1.5e7 : undefined) : null;
  if (guest[key]) return guest[key]({req, url, form, session});
  if (!session) { if (isApi) throw new HttpError(401, 'Sign in to continue.'); const next = safeNext(url.pathname); return go('/portal/login' + (req.method === 'GET' && next && next !== '/portal/' ? `?next=${encodeURIComponent(next)}` : '')); }
  const waiting = session.mfa && session.aal !== 'aal2';
  if (secondStep[key]) return waiting ? secondStep[key]({url, form, session}) : go('/portal/');
  if (waiting) { if (isApi) throw new HttpError(401, 'Finish signing in to continue.'); return go('/portal/mfa'); }
  if (session.recovery && url.pathname !== '/portal/password') return go('/portal/password');
  // a page left open by one person must not act for the next one who signs in
  if (form?.as !== undefined && form.as !== boardOwner(session.sub)) throw new HttpError(409, 'This page was opened by a different account. Nothing was changed. Open it again to continue.');
  const route = find(req.method, url.pathname);
  const ctx = await context(session);
  reply.ctx = ctx;
  if (!route) throw new HttpError(404, 'This page does not exist.');
  if (!ctx.companies.length && !ctx.staff.length && ['/portal/'].includes(url.pathname)) return go('/portal/welcome');
  if (req.method === 'GET' && /^\/portal\/team(\/|$)/.test(url.pathname)) { weeklyLookup(ctx); mail.behind(ctx); } // both run behind the page
  if (key === 'GET /portal/' && boardWaits(req) && ctx.companies.length && !ctx.staff.length) return go('/portal/save');
  const out = await route.run({ctx, session, form, url, req, m: route.m, visit: true});
  // the access log: written behind the page, and a failure there is on the System health page
  if (req.method === 'GET' && ctx.staff.length && !(out instanceof Redirect) && /^\/portal\/(team|executive|admin|website|system)(\/|$)/.test(url.pathname)) opened(ctx.token, visited(url.pathname));
  return out;
}

const opened = (token, what) => api.rpc(token, 'log_access', what).catch(e => { if (e.status !== 401) watch.error('access log', e); });
// every form carries whose page it was on
const stamp = (text, ctx) => ctx ? text.replace(/<form\b[^>]*method="post"[^>]*>/g, m => `${m}<input type="hidden" name="as" value="${ctx.user.owner}">`) : text;

const server = createServer(async (req, res) => {
  const reply = {}, began = performance.now();
  try {
    if (req.headers.host !== cfg.host) { res.writeHead(421, {'content-type': 'text/plain'}).end(`Open ${cfg.origin}`); return; } // stops DNS rebinding and other local names
    const url = new URL(req.url, cfg.origin);
    if (url.pathname === '/portal') { res.writeHead(302, {location: '/portal/'}).end(); return; }
    if (!url.pathname.startsWith('/portal/')) {
      if (!['GET', 'HEAD'].includes(req.method) || !await serveSite(req, res, siteRoot, url.pathname, record)) res.writeHead(404, {'content-type': 'text/plain'}).end('Not found');
      return;
    }
    const asset = url.pathname.match(/^\/portal\/assets\/([\w.-]+)$/)?.[1];
    if (asset) {
      if (!ASSETS.has(asset)) throw new HttpError(404, 'Not found.');
      res.writeHead(200, {'content-type': typeOf(asset), 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff'}).end(await readFile(assets + asset)); return;
    }
    let out;
    try { out = await portal(req, url, reply); }
    catch (e) {
      if (!(e instanceof HttpError)) { console.error(new Date().toISOString(), req.method, url.pathname, e.stack); watch.error(url.pathname, e); e = new HttpError(500, 'Something went wrong on our side. Please try again.'); }
      // the session ended elsewhere (signed out, password changed, access removed)
      if (e.status === 401) { reply.cookie = jar.clear(); if (!url.pathname.startsWith('/portal/api/')) out = go('/portal/login'); }
      out ||= url.pathname.startsWith('/portal/api/') ? {status: e.status, json: {error: e.message}} : {status: e.status, view: '', title: 'Problem', narrow: true, body: v.message({title: {404: 'We could not find that', 403: 'Not allowed', 429: 'Please wait', 409: 'Something changed'}[e.status] || 'That did not work', text: e.message})};
    }
    if (url.pathname !== '/portal/api/mark' && out.status !== 404) watch.page(url.pathname, performance.now() - began, out.status >= 500); // the open page's own check would drown the rest
    const headers = {...SECURITY}, cookie = [out.cookie || reply.cookie, ['/portal/theme', '/portal/save'].includes(url.pathname) && reply.cookie].flat().filter(Boolean);
    // what was just saved is said once, on the next page the person sees
    const done = req.method === 'POST' && out instanceof Redirect && reply.ctx && !/^\/portal\/(login|mfa)|[?&](done|saved)\b/.test(out.to) && saidFor(url.pathname), was = req.method === 'GET' && !(out instanceof Redirect) && !out.json && !out.file && !out.preview && saidIn(req);
    if (done) cookie.push(saidCookie(done, cfg.hosted)); else if (was) { cookie.push(saidCookie('', cfg.hosted)); if (!out.status && reply.ctx && saidText(was)) out.notice ||= {text: saidText(was)}; }
    if (cookie.length) headers['set-cookie'] = [...new Set(cookie)];
    if (out instanceof Redirect) { res.writeHead(303, {...headers, ...out.headers, location: out.to}).end(); return; }
    if (out.json) { res.writeHead(out.status || 200, {...headers, 'content-type': 'application/json'}).end(JSON.stringify(out.json)); return; }
    // an editor's look at a page before it is published: the public page itself, with the public page's rules, never kept
    if (out.preview) { res.writeHead(200, {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin'}).end(out.preview); return; }
    if (out.file) { res.writeHead(200, {...headers, 'content-type': out.type, 'content-disposition': `attachment; filename="${out.name}"`}).end(out.file); return; }
    res.writeHead(out.status || 200, {...headers, 'content-type': 'text/html; charset=utf-8'}).end(stamp(String(page({theme: url.pathname.startsWith('/portal/start') ? 'light' : themeOf(req), banner: cfg.banner, ctx: reply.ctx, path: url.pathname, view: viewOf(url, req.method), ...out})), reply.ctx));
  } catch (e) {
    console.error(new Date().toISOString(), e.stack); watch.error('server', e);
    if (!res.headersSent) res.writeHead(500, {'content-type': 'text/plain'}); res.end();
  }
});

// Only start against this instance's own database.
if (await api.rpc(null, 'is_instance', {p_id: cfg.instanceId}).catch(() => null) !== true) {
  console.error('Cal portal refused to start: its database is not running or belongs to another instance.' + (cfg.hosted ? '' : ' Run: node portal/scripts/stack.mjs up'));
  process.exit(1);
}
watch.start(); watch.every(); process.once('SIGTERM', () => watch.flush().finally(() => process.exit(0)));
await record.refresh(); // what the editors have published, before the first visitor
server.listen(cfg.port, cfg.listen, () => console.log(`Cal portal: ${cfg.origin}/portal/`));
