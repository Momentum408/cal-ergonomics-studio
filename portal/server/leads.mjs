// Routes for the Leads section. The weekly search and the "Find new leads" button fill it; nothing is edited by hand.
import * as v from './lead-views.mjs';
import {findLeads} from './lead-search.mjs';
import {reach} from './outreach.mjs';
import {profile, roleAt, searches} from './linkedin.mjs';
import {mayRepeat, searchKey} from './people.mjs';
import {HttpError} from './backend.mjs';

export const leadRows = async (api, ctx) => (await api.get(ctx.token, 'leads?select=lead')).map(r => r.lead);
let running = null; // two people pressing the button share one search of the cities
export function leadRoutes({api, mail, cat, needStaff, one, go, UUID, limit, finder, note = () => {}}) {
  const leadOf = async (ctx, id) => { needStaff(ctx, 'rep'); return one(await api.get(ctx.token, `leads?id=eq.${id}&select=lead`)).lead; };
  // a draft for one contact on one lead; ?c= is its place in the lead's own list
  const draft = async ({ctx, m, url}) => { const l = await leadOf(ctx, m[1]), n = url.searchParams.get('c') || '0', c = /^\d{1,3}$/.test(n) ? reach(l, +n) : null; return {l, c: one(c ? [c] : []), cat, sender: ctx.user.named ? ctx.user.name : '[your name]'}; };
  const dealOf = async (ctx, id) => { needStaff(ctx, 'rep'); return api.get(ctx.token, `deals?lead_id=eq.${id}&stage=not.in.(lost,moved)&select=id,number`); };
  const latest = async ctx => (await api.get(ctx.token, 'lead_searches?select=ran_at,added,updated,failed&order=ran_at.desc&limit=1'))[0];
  const saved = async (ctx, id) => { needStaff(ctx, 'rep'); return api.get(ctx.token, `lead_people?lead_id=eq.${id}&select=id,name,title,firm,url&order=added_at`); };
  // ?c= is the company's place in the lead's LinkedIn tools; without it, the first: a page that answers a press is re-checked by its path alone
  const firmOf = async (ctx, id, c) => { const n = c || '0', l = await leadOf(ctx, id), g = /^\d{1,2}$/.test(n) ? searches(l)[+n] : null; return {l, g: one(g ? [g] : []), n: +n}; };
  const stored = async (ctx, groups) => { needStaff(ctx, 'rep'); return groups.length ? api.get(ctx.token, `people_searches?key=in.(${groups.map(searchKey).join()})&select=key,people,ran_at`) : []; };
  const credits = async ctx => { needStaff(ctx, 'rep'); return (await api.get(ctx.token, 'people_searches?credits_left=not.is.null&select=credits_left&order=ran_at.desc&limit=1'))[0]?.credits_left ?? null; };
  const findPage = async (ctx, id, n, {problem, fresh} = {}) => {
    const at = await firmOf(ctx, id, n), [people, [kept], left] = await Promise.all([saved(ctx, id), stored(ctx, [at.g]), credits(ctx)]), found = fresh || kept;
    return {title: 'Find people', scripts: ['leads.js'], body: v.findPeople({...at, on: finder.on, found, again: !!found && mayRepeat(found), left: fresh?.left ?? left, people, problem})};
  };
  return [
    ['GET /portal/team/leads', async ({ctx}) => { needStaff(ctx, 'rep'); const [rows, search, deals] = await Promise.all([leadRows(api, ctx), latest(ctx), api.get(ctx.token, 'deals?lead_id=not.is.null&select=lead_id')]); return {title: 'Leads', scripts: ['leads.js'], body: v.list({rows, cat, search, taken: new Set(deals.map(d => d.lead_id))})}; }],
    ['POST /portal/team/leads/search', async ({ctx}) => {
      needStaff(ctx, 'rep');
      const last = await latest(ctx); if (last && Date.now() - Date.parse(last.ran_at) < 60000) return go('/portal/team/leads#summary'); // the summary already shows that search
      running ||= (async () => { const {changed, failed} = await findLeads(await leadRows(api, ctx)); await api.rpc(ctx.token, 'save_found_leads', {p_leads: changed, p_failed: failed}); note('Find new leads', failed.length ? `no answer from ${failed.join(' and ')}` : ''); })().catch(e => { note('Find new leads', 'stopped'); throw e; }).finally(() => { running = null; });
      await running; return go('/portal/team/leads#summary');
    }],
    ['GET /portal/team/leads/firms', async ({ctx}) => { needStaff(ctx, 'rep'); const [rows, kept, usage] = await Promise.all([leadRows(api, ctx), api.get(ctx.token, 'people_searches?select=key,people'), api.rpc(ctx.token, 'lookup_usage')]); return {title: 'Design firms', scripts: ['leads.js'], body: v.firmList({rows, usage: finder.on ? usage : null, find: finder.on, looked: new Map(kept.map(s => [s.key, s.people.length]))})}; }],
    [`GET /portal/team/leads/(${UUID})`, async ({ctx, m}) => { const [lead, people, [deal]] = await Promise.all([leadOf(ctx, m[1]), saved(ctx, m[1]), dealOf(ctx, m[1])]); return {title: v.nameOf(lead), scripts: ['leads.js'], body: await mail.under(ctx, 'lead_id', lead.id, v.lead({l: lead, cat, people, deal, find: finder.on, looked: new Map((await stored(ctx, searches(lead))).map(s => [s.key, s.people.length]))}))}; }],
    [`GET /portal/team/leads/(${UUID})/call`, async r => { const d = await draft(r); one(d.c.phone ? [1] : []); return {title: 'Phone call', body: v.phone(d)}; }],
    [`GET /portal/team/leads/(${UUID})/email`, async r => ({title: 'Email draft', scripts: ['leads.js'], body: v.write(await draft(r))})],
    // ?p= is a person a rep saved, ?c= a published contact
    [`GET /portal/team/leads/(${UUID})/linkedin`, async r => {
      const {ctx, m, url} = r, p = url.searchParams.get('p'), d = p ? {l: await leadOf(ctx, m[1]), c: one((await saved(ctx, m[1])).filter(x => x.id === p)), cat, sender: ctx.user.named ? ctx.user.name : '[your name]'} : await draft(r);
      one(d.c.name ? [1] : []); return {title: 'LinkedIn message', scripts: ['leads.js'], body: v.linkedIn({...d, c: {...d.c, role: d.c.role || roleAt(d.l, d.c.firm)}})};
    }],
    // opening or refreshing the page never spends a credit; only the button does
    [`GET /portal/team/leads/(${UUID})/find`, ({ctx, m, url}) => findPage(ctx, m[1], url.searchParams.get('c'))],
    [`POST /portal/team/leads/(${UUID})/find`, async ({ctx, m, form}) => {
      const {g, n} = await firmOf(ctx, m[1], form.c); if (!finder.on) return go(`/portal/team/leads/${m[1]}/find?c=${n}`);
      const [kept] = await stored(ctx, [g]);
      if (!kept || form.again && mayRepeat(kept)) {
        limit('people:' + ctx.user.id, 20, 60); let found;
        try { found = await finder.find(g); } catch (e) { if (e.status !== 502) throw e; return {...await findPage(ctx, m[1], form.c, {problem: e.message}), status: 502}; }
        // the credits are spent: if saving fails, still show what they bought
        try { await api.rpc(ctx.token, 'save_people_search', {p_key: searchKey(g), p_firm: g.firm, p_people: found.people, p_left: found.left}); }
        catch (e) { console.error('people search not saved', e.message); return findPage(ctx, m[1], form.c, {problem: 'This list could not be kept. Save the people you want now.', fresh: {...found, ran_at: new Date().toISOString()}}); }
      }
      return go(`/portal/team/leads/${m[1]}/find?c=${n}`);
    }],
    [`POST /portal/team/leads/(${UUID})/people`, async ({ctx, m, form}) => {
      needStaff(ctx, 'rep'); const f = (k, max) => String(form[k] || '').trim().slice(0, max), url = profile(form.url);
      if (!f('name', 120)) throw new HttpError(422, 'Add the person’s name.');
      if (!url) throw new HttpError(422, 'That is not a LinkedIn profile link. It looks like linkedin.com/in/their-name.');
      await api.rpc(ctx.token, 'save_lead_person', {p_lead: m[1], p_name: f('name', 120), p_title: f('title', 160), p_firm: f('firm', 160), p_url: url}); return go(/^\d{1,2}$/.test(form.c || '') ? `/portal/team/leads/${m[1]}/find?c=${form.c}` : `/portal/team/leads/${m[1]}#linkedin`);
    }],
    [`POST /portal/team/leads/(${UUID})/people/(${UUID})/remove`, async ({ctx, m}) => { needStaff(ctx, 'rep'); await api.rpc(ctx.token, 'remove_lead_person', {p_id: m[2]}); return go(`/portal/team/leads/${m[1]}#linkedin`); }],
  ];
}
