// Routes for connected mailboxes. The database decides who may read or change what (migration 0040).
import {createHash, randomBytes} from 'node:crypto';
import {HttpError} from './backend.mjs';
import {html} from './html.mjs';
import {providers} from './mailbox-providers.mjs';
import {allowed, mailReader, match, sealer} from './mailbox.mjs';
import * as v from './mailbox-views.mjs';

const {M, A} = v, SHOW = {filed: 'filed', private: 'private'}, KINDS = ['request', 'deal', 'account', 'lead'], TEN = 10 * 60000;
const token = () => randomBytes(32).toString('base64url');

export function mailbox({api, cfg}) {
  const sources = cfg.mail.allowed.length ? providers(cfg.mail) : {}, seal = sealer(cfg.cookieKey), reader = mailReader({api, sources, seal}), address = `${cfg.origin}${M}/back`;
  const pending = new Map(); // a sign-in on its way: in memory, for ten minutes, for the one person who started it
  const get = (ctx, path) => api.get(ctx.token, path);
  // the emails on one record, as a section for its page
  const on = async (ctx, column, id) => v.mailOn(await get(ctx, `emails?${column}=eq.${id}&state=eq.filed&select=id,owner_id,message_id,sent,name,address,subject,at,link&order=at.desc&limit=100`), ctx.user.id);
  const under = async (ctx, column, id, body) => html`${body}${await on(ctx, column, id)}`;
  const next = async ctx => { const [[box], waiting] = await Promise.all([get(ctx, `mailboxes?user_id=eq.${ctx.user.id}&select=problem`), get(ctx, `emails?owner_id=eq.${ctx.user.id}&state=eq.unfiled&select=id&limit=500`)]); return v.mailNext({box, waiting: waiting.length}); };
  // what a new project starts with when it comes from an email
  const asDeal = async (ctx, id) => { const [e] = await get(ctx, `emails?id=eq.${id}&owner_id=eq.${ctx.user.id}`); return e ? {source: 'email', name: e.subject.replace(/^((re|fwd?):\s*)+/i, '').slice(0, 160), contact: [e.name, e.address].filter(Boolean).join(', '), next_step: 'Answer the email'} : null; };

  const routes = ({go, needStaff, one, uuidOf, UUID, limit, names}) => {
    const rep = ctx => needStaff(ctx, 'rep'), mine = async (ctx, id) => one(await get(ctx, `emails?id=eq.${id}&owner_id=eq.${ctx.user.id}`)), labels = list => new Map(list.map(p => [`${p.kind}:${p.id}`, p.label]));
    async function page(ctx, {show, problem} = {}) {
      rep(ctx); const own = `owner_id=eq.${ctx.user.id}`, [box] = await get(ctx, `mailboxes?user_id=eq.${ctx.user.id}`), configured = Object.keys(sources);
      if (!box) return {title: 'My email', body: v.connectPage({on: configured, problem, admin: ctx.staff.includes('admin')})};
      show = SHOW[show] || (show === 'settings' ? show : 'todo'); const state = SHOW[show] || 'unfiled';
      const [states, rows, ignored, places] = await Promise.all([get(ctx, `emails?${own}&select=state&limit=20000`), show === 'settings' ? [] : get(ctx, `emails?${own}&state=eq.${state}&order=at.desc&limit=${state === 'filed' ? 200 : 100}`), get(ctx, `mail_ignored?user_id=eq.${ctx.user.id}&order=address`), reader.places(ctx)]);
      return {title: 'My email', body: v.mailPage({box, ignored, problem, show, on: configured, busy: reader.busy(ctx.user.id), label: labels(places), rows: state === 'filed' ? rows : rows.map(e => ({e, maybe: ((m => m.to ? [m.to] : m.maybe))(match(e, places))})), counts: Object.fromEntries(['unfiled', 'filed', 'private'].map(k => [k, states.filter(s => s.state === k).length]))})};
    }
    async function mailPage(ctx, id, error) { rep(ctx); const [e, places] = await Promise.all([mine(ctx, id), reader.places(ctx)]), m = match(e, places), p = v.placeOf(e)?.join(':'); return {title: e.subject || 'Email', body: v.oneMail({e, places: places.filter(x => `${x.kind}:${x.id}` !== p), maybe: (m.to ? [m.to] : m.maybe).filter(x => `${x.kind}:${x.id}` !== p), label: labels(places), error})}; }
    async function admin(ctx, error) { needStaff(ctx, 'admin'); const boxes = await get(ctx, 'mailboxes?order=connected_at'); return {title: 'Staff email', body: v.adminMail({cfg: cfg.mail, back: address, boxes, error, names: await names(ctx, boxes.map(b => b.user_id))})}; }

    return [
      [`GET ${M}`, ({ctx, url}) => page(ctx, {show: url.searchParams.get('show'), problem: url.searchParams.get('problem')})],
      // off to Google's or Microsoft's own sign-in page
      [`GET ${M}/connect/(google|microsoft)`, ({ctx, m}) => {
        rep(ctx); const source = sources[m[1]]; if (!source) throw new HttpError(404, 'This is not set up yet.');
        limit('mail:' + ctx.user.id, 20, 10); for (const [k, p] of pending) if (Date.now() - p.at > TEN) pending.delete(k);
        const state = token(), verifier = token(), domains = cfg.mail.allowed.filter(a => !a.includes('@')); pending.set(state, {user: ctx.user.id, provider: m[1], verifier, at: Date.now()});
        return go(source.signIn({state, back: address, challenge: createHash('sha256').update(verifier).digest('base64url'), hint: domains.length === 1 && cfg.mail.allowed.length === 1 ? domains[0] : ''}));
      }],
      [`GET ${M}/back`, async ({ctx, url}) => {
        rep(ctx); const q = k => url.searchParams.get(k) || '', p = pending.get(q('state')), stop = problem => go(`${M}?problem=${problem}`);
        if (!p || p.user !== ctx.user.id || Date.now() - p.at > TEN) return stop('expired');
        pending.delete(q('state')); // each works once
        if (q('error') || !q('code')) return stop(/AADSTS(65001|90094|90095|900941|900971)|admin_policy_enforced|org_internal/.test(q('error') + ' ' + q('error_description')) ? 'admin' : /access_denied|consent_required/.test(q('error')) ? 'declined' : 'failed');
        const source = sources[p.provider]; let got;
        try { got = await source.open({code: q('code'), verifier: p.verifier, back: address}); } catch (e) { console.error('mailbox not connected:', e.kind || '', e.detail || e.message); return stop({declined: 'declined', blocked: 'admin'}[e.kind] || 'failed'); }
        if (!allowed(cfg.mail.allowed, got.address)) { await source.revoke?.(got.refresh).catch(() => {}); return stop('other'); }
        await api.rpc(ctx.token, 'connect_mailbox', {p_provider: p.provider, p_address: got.address, p_sealed: seal.seal(got.refresh, ctx.user.id, p.provider)});
        reader.now(ctx); return go(M); // the first look goes on behind the page
      }],
      [`POST ${M}/check`, async ({ctx}) => { rep(ctx); await Promise.race([reader.now(ctx), new Promise(done => setTimeout(done, 8000).unref())]); return go(M); }],
      [`POST ${M}/disconnect`, async ({ctx}) => {
        rep(ctx); const [box] = await get(ctx, `mailboxes?user_id=eq.${ctx.user.id}&select=provider`), sealed = await api.rpc(ctx.token, 'disconnect_mailbox');
        // the key is gone here whatever Google answers
        if (sealed && box && sources[box.provider]?.revoke) try { await sources[box.provider].revoke(seal.open(sealed, ctx.user.id, box.provider)); } catch (e) { console.error('key not handed back:', e.kind || '', e.detail || ''); }
        return go(M);
      }],
      [`POST ${M}/unskip`, async ({ctx, form}) => { rep(ctx); await api.rpc(ctx.token, 'stop_ignoring', {p_address: String(form.address || '').slice(0, 254)}); return go(`${M}?show=settings`); }],
      [`GET ${M}/(${UUID})`, ({ctx, m}) => mailPage(ctx, m[1])],
      [`POST ${M}/(${UUID})`, async ({ctx, m, form}) => {
        rep(ctx); const e = await mine(ctx, m[1]), [kind, to] = String(form.to || '').split(':');
        try {
          if (form.do === 'file' && !KINDS.includes(kind)) throw new HttpError(422, 'Choose where this email belongs.');
          await api.rpc(ctx.token, 'settle_email', {p_id: e.id, p_do: form.do === 'file' ? kind : ['private', 'ignore', 'unfile'].includes(form.do) ? form.do : null, p_to: form.do === 'file' ? uuidOf(to) : null});
        } catch (x) { if (![400, 409, 422].includes(x.status)) throw x; return {...await mailPage(ctx, e.id, x.message), status: x.status}; }
        return go(M);
      }],
      [`GET ${A}`, ({ctx}) => admin(ctx)],
      [`POST ${A}/disconnect`, async ({ctx, form}) => { needStaff(ctx, 'admin'); await api.rpc(ctx.token, 'admin_disconnect_mailbox', {p_user: uuidOf(form.user)}); return go(A); }],
    ];
  };
  return {routes, under, next, asDeal, behind: reader.behind};
}
