// Routes for the Leads section. The weekly search and the "Find new leads" button fill it; nothing is edited by hand.
import * as v from './lead-views.mjs';
import {findLeads} from './lead-search.mjs';
import {reach} from './outreach.mjs';

export const leadRows = async (api, ctx) => (await api.get(ctx.token, 'leads?select=lead')).map(r => r.lead);
let running = null; // two people pressing the button share one search of the cities
export function leadRoutes({api, cat, needStaff, one, go, UUID}) {
  const leadOf = async (ctx, id) => { needStaff(ctx, 'rep'); return one(await api.get(ctx.token, `leads?id=eq.${id}&select=lead`)).lead; };
  // a draft for one contact on one lead; ?c= is its place in the lead's own list
  const draft = async ({ctx, m, url}) => { const l = await leadOf(ctx, m[1]), n = url.searchParams.get('c') || '0', c = /^\d{1,3}$/.test(n) ? reach(l, +n) : null; return {l, c: one(c ? [c] : []), cat, sender: ctx.user.named ? ctx.user.name : '[your name]'}; };
  const latest = async ctx => (await api.get(ctx.token, 'lead_searches?select=ran_at,added,updated,failed&order=ran_at.desc&limit=1'))[0];
  return [
    ['GET /portal/team/leads', async ({ctx}) => { needStaff(ctx, 'rep'); const [rows, search] = await Promise.all([leadRows(api, ctx), latest(ctx)]); return {title: 'Leads', scripts: ['leads.js'], body: v.list({rows, cat, search})}; }],
    ['POST /portal/team/leads/search', async ({ctx}) => {
      needStaff(ctx, 'rep');
      const last = await latest(ctx); if (last && Date.now() - Date.parse(last.ran_at) < 60000) return go('/portal/team/leads'); // the list already shows that search
      running ||= (async () => { const {changed, failed} = await findLeads(await leadRows(api, ctx)); await api.rpc(ctx.token, 'save_found_leads', {p_leads: changed, p_failed: failed}); })().finally(() => { running = null; });
      await running; return go('/portal/team/leads');
    }],
    [`GET /portal/team/leads/(${UUID})`, async ({ctx, m}) => { const lead = await leadOf(ctx, m[1]); return {title: v.nameOf(lead), body: v.lead({l: lead, cat})}; }],
    [`GET /portal/team/leads/(${UUID})/call`, async r => { const d = await draft(r); one(d.c.phone ? [1] : []); return {title: 'Phone call', body: v.phone(d)}; }],
    [`GET /portal/team/leads/(${UUID})/email`, async r => ({title: 'Email draft', scripts: ['leads.js'], body: v.write(await draft(r))})],
  ];
}
