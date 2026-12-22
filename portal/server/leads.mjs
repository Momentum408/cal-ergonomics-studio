// Routes for the Leads section. Read only: the weekly search fills it.
import * as v from './lead-views.mjs';
import {reach} from './outreach.mjs';

export const leadRows = async (api, ctx) => (await api.get(ctx.token, 'leads?select=lead')).map(r => r.lead);
export function leadRoutes({api, cat, needStaff, one, UUID}) {
  const leadOf = async (ctx, id) => { needStaff(ctx, 'rep'); return one(await api.get(ctx.token, `leads?id=eq.${id}&select=lead`)).lead; };
  // a draft for one contact on one lead; ?c= is its place in the lead's own list
  const draft = async ({ctx, m, url}) => { const l = await leadOf(ctx, m[1]), n = url.searchParams.get('c') || '0', c = /^\d{1,3}$/.test(n) ? reach(l, +n) : null; return {l, c: one(c ? [c] : []), cat, sender: ctx.user.named ? ctx.user.name : '[your name]'}; };
  return [
    ['GET /portal/team/leads', async ({ctx}) => { needStaff(ctx, 'rep'); return {title: 'Leads', scripts: ['leads.js'], body: v.list({rows: await leadRows(api, ctx)})}; }],
    [`GET /portal/team/leads/(${UUID})`, async ({ctx, m}) => { const lead = await leadOf(ctx, m[1]); return {title: v.nameOf(lead), body: v.lead({l: lead})}; }],
    [`GET /portal/team/leads/(${UUID})/call`, async r => { const d = await draft(r); one(d.c.phone ? [1] : []); return {title: 'Phone call', body: v.phone(d)}; }],
    [`GET /portal/team/leads/(${UUID})/email`, async r => ({title: 'Email draft', scripts: ['leads.js'], body: v.write(await draft(r))})],
  ];
}
