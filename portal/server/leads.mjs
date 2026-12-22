// Routes for the Leads section. Read only: the weekly search fills it.
import * as v from './lead-views.mjs';

export const leadRows = async (api, ctx) => (await api.get(ctx.token, 'leads?select=lead')).map(r => r.lead);
export function leadRoutes({api, needStaff, one, UUID}) {
  return [
    ['GET /portal/team/leads', async ({ctx}) => { needStaff(ctx, 'rep'); return {title: 'Leads', scripts: ['leads.js'], body: v.list({rows: await leadRows(api, ctx)})}; }],
    [`GET /portal/team/leads/(${UUID})`, async ({ctx, m}) => { needStaff(ctx, 'rep'); const {lead} = one(await api.get(ctx.token, `leads?id=eq.${m[1]}&select=lead`)); return {title: v.nameOf(lead), body: v.lead({l: lead})}; }],
  ];
}
