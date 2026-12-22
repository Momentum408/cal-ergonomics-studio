// Routes for demo loans and service claims.
import {HttpError} from './backend.mjs';
import {savedConfigs} from './home.mjs';
import * as v from './service-views.mjs';

export function serviceRoutes({api, cat, go, text, uuidOf, companyOf, needStaff, one, UUID, seen}) {
  const C = `/portal/c/(${UUID})`, retry = e => [400, 409, 422].includes(e.status), day = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : null;
  const Q = 'service_requests?select=*,service_events(*)', order = '&service_events.order=created_at';
  // the company's own configurations, newest first, then any product
  const picksFor = async (ctx, c) => savedConfigs(await api.get(ctx.token, `projects?company_id=eq.${c}&select=id,name,project_items(id,product_id,qty,spec,cfg)&order=updated_at.desc`)).map(i => ({id: i.id, product_id: i.product_id, label: i.cfg.title || cat.product(i.product_id).name, spec: i.spec || ''}));
  async function newPage(ctx, id, kind, more = {}) { const company = companyOf(ctx, id); return {title: kind === 'claim' ? 'Start a service claim' : 'Request a demo loan', narrow: true, body: v.create({company, kind, picks: more.picks || await picksFor(ctx, id), cat, ...more})}; }
  const mineAct = (c, id) => `/portal/c/${c}/service/${id}`;
  async function onePage(ctx, cid, id, error) { const company = companyOf(ctx, cid), s = one(await api.get(ctx.token, `${Q}&id=eq.${id}&company_id=eq.${cid}${order}`)); return {title: `${v.KINDS[s.kind]} ${s.number}`, body: v.one({company, s, cat, error, act: mineAct(cid, id), back: `/portal/c/${cid}/service`})}; }
  async function staffPage(ctx, id, error) { needStaff(ctx, 'rep'); const s = one(await api.get(ctx.token, `${Q},service_work!inner(assigned_to)&id=eq.${id}${order}`)); return {title: `${v.KINDS[s.kind]} ${s.number}`, body: v.one({s, cat, error, staff: true, mine: s.service_work.assigned_to === ctx.user.id, act: `/portal/team/service/${id}`, back: '/portal/team/service'})}; }
  async function answer(ctx, id, form, page, to) {
    await page();
    try { await api.rpc(ctx.token, 'answer_service', {p_request: id, p_status: text(form, 'status', 20) || null, p_due_on: day(form.due_on), p_body: text(form, 'body', 4000), p_expected_version: +form.version || 0}); return go(to); }
    catch (e) { if (!retry(e)) throw e; return {...await page(e.message), status: e.status}; }
  }
  return [
    [`GET ${C}/service`, async ({ctx, m}) => { const company = companyOf(ctx, m[1]); return {title: 'Loans and service', body: v.list({company, cat, rows: await api.get(ctx.token, `service_requests?company_id=eq.${m[1]}&order=created_at.desc`)})}; }],
    [`GET ${C}/service/new`, ({ctx, m, url}) => newPage(ctx, m[1], url.searchParams.get('kind') === 'claim' ? 'claim' : 'loan')],
    [`POST ${C}/service/new`, async ({ctx, m, form}) => {
      const kind = form.kind === 'claim' ? 'claim' : 'loan'; companyOf(ctx, m[1]); const picks = await picksFor(ctx, m[1]);
      try {
        const [from, id] = String(form.product || '').split(/:(.*)/s), saved = from === 'spec' && picks.find(p => p.id === id), product = saved ? saved.product_id : from === 'product' && cat.has(id) ? id : null;
        if (!product) throw new HttpError(422, 'Choose a product.');
        const made = await api.rpc(ctx.token, 'ask_service', {p_company: m[1], p_kind: kind, p_product: product, p_label: saved ? saved.label : '', p_spec: saved ? saved.spec : null, p_qty: Number.isInteger(+form.qty) ? +form.qty : null, p_details: text(form, 'details', 4000), p_location: text(form, 'location', 600), p_needed_by: day(form.needed_by), p_order_ref: text(form, 'order_ref', 120), p_unsafe: !!form.unsafe, p_key: uuidOf(form.key)});
        return go(mineAct(m[1], made));
      } catch (e) { if (!retry(e)) throw e; return {...await newPage(ctx, m[1], kind, {picks, form, error: e.message}), status: e.status}; }
    }],
    [`GET ${C}/service/(${UUID})`, async ({ctx, m, visit}) => { const page = await onePage(ctx, m[1], m[2]); if (visit) await seen(ctx, m[2]); return page; }],
    [`POST ${C}/service/(${UUID})`, ({ctx, m, form}) => answer(ctx, m[2], form, e => onePage(ctx, m[1], m[2], e), mineAct(m[1], m[2]))],
    ['GET /portal/team/service', async ({ctx}) => { needStaff(ctx, 'rep'); return {title: 'Loans and service', body: v.queue({cat, mine: s => s.service_work.assigned_to === ctx.user.id, rows: await api.get(ctx.token, 'service_requests?select=*,service_work!inner(assigned_to)&order=created_at')})}; }],
    [`GET /portal/team/service/(${UUID})`, async ({ctx, m, visit}) => { const page = await staffPage(ctx, m[1]); if (visit) await seen(ctx, m[1]); return page; }],
    [`POST /portal/team/service/(${UUID})`, ({ctx, m, form}) => answer(ctx, m[1], form, e => staffPage(ctx, m[1], e), `/portal/team/service/${m[1]}`)],
  ];
}
