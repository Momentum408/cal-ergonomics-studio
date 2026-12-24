// Routes for the sales tools. Who may read or change what is decided by the database (migration 0015).
import {HttpError} from './backend.mjs';
import {SOURCES, commission, dayAfter, forecast, inbox, pipeline, scoreboard, weekOf} from './sales.mjs';
import {today} from './home.mjs';
import * as v from './sales-views.mjs';

export const rulesOf = async (api, ctx) => (await api.get(ctx.token, 'sales_rules?select=*'))[0];
export function salesRoutes({api, mail, cat, go, text, uuidOf, dayOf, needStaff, one, UUID, names, requests, DESIGN, SERVICE}) {
  const T = '/portal/team', bad = e => [400, 403, 409, 422].includes(e.status), file = (name, body) => ({file: body, name, type: 'text/csv; charset=utf-8'});
  const get = (ctx, path) => api.get(ctx.token, path), rules = ctx => rulesOf(api, ctx), colleagues = ctx => api.rpc(ctx.token, 'rep_colleagues');
  const num = (form, k, what) => { const t = String(form[k] ?? '').replace(/[$,\s]/g, ''); if (!t) return null; const n = Number(t); if (!Number.isFinite(n)) throw new HttpError(422, `${what} must be a number.`); return n; };
  const whole = (form, k, what) => { const n = num(form, k, what); if (n != null && !Number.isInteger(n)) throw new HttpError(422, `${what} must be a whole number.`); return n; };
  const myAccounts = (ctx) => get(ctx, `accounts?owner_id=eq.${ctx.user.id}&archived_at=is.null&select=id,name&order=name`);
  // a form that failed shows its page again with the message and what was typed
  const attempt = async (run, again) => { try { return await run(); } catch (e) { if (!bad(e)) throw e; return {...await again(e.message), status: e.status}; } };

  async function dealPage(ctx, id, {error, readOnly} = {}) {
    needStaff(ctx, readOnly ? 'executive' : 'rep');
    const [rows, log, r, own, others] = await Promise.all([get(ctx, `deals?id=eq.${id}`), get(ctx, `contact_log?deal_id=eq.${id}&select=author_name,how,body,created_at&order=created_at.desc`), rules(ctx), readOnly ? [] : myAccounts(ctx), readOnly ? [] : colleagues(ctx)]), d = one(rows);
    if (d.source === 'board' && d.stage === 'moved' && d.project_id) d.request_id = (await get(ctx, `quote_requests?project_id=eq.${d.project_id}&select=id&order=submitted_at&limit=1`))[0]?.id || null;
    const board = d.source === 'board' && d.project_id ? await api.rpc(ctx.token, 'saved_board', {p_deal: id}) : null;
    const [account] = d.account_id ? await get(ctx, `accounts?id=eq.${d.account_id}&select=id,name`) : [];
    return {title: `Project ${d.number}`, body: await mail.under(ctx, 'deal_id', d.id, v.dealPage({d, board, cat, item: pipeline({deals: [d.stage === 'moved' ? {...d, stage: 'lost'} : d], rules: r})[0], log, rules: r, account, accounts: account && !own.some(a => a.id === account.id) ? [...own, account] : own, colleagues: others, mine: !readOnly && d.owner_id === ctx.user.id, readOnly, error, base: readOnly ? '/portal/executive' : T}))};
  }
  async function pipelineList(ctx, show, error) {
    needStaff(ctx, 'rep');
    const [rows, deals, r] = await Promise.all([requests(ctx), get(ctx, 'deals?select=*'), rules(ctx)]), items = pipeline({requests: rows, deals, rules: r});
    return {title: 'Pipeline', body: v.pipelinePage({items, rules: r, error, show: ['fix', 'done'].includes(show) ? show : 'all', f: forecast(items.filter(i => i.owner))})};
  }
  async function newDealPage(ctx, f, error) { needStaff(ctx, 'rep'); return {title: 'Add a project', narrow: true, body: v.newDeal({f, error, accounts: await myAccounts(ctx)})}; }
  async function accountPage(ctx, id, error) {
    needStaff(ctx, 'rep');
    const [rows, log, deals, r, others] = await Promise.all([get(ctx, `accounts?id=eq.${id}`), get(ctx, `contact_log?account_id=eq.${id}&select=author_name,how,body,created_at&order=created_at.desc`), get(ctx, `deals?account_id=eq.${id}`), rules(ctx), colleagues(ctx)]), a = one(rows);
    return {title: a.name, body: await mail.under(ctx, 'account_id', a.id, v.accountPage({a, log, rules: r, colleagues: others, error, mine: a.owner_id === ctx.user.id, items: pipeline({deals, rules: r})}))};
  }
  async function newAccountPage(ctx, f, error) { needStaff(ctx, 'rep'); return {title: 'Add a firm', narrow: true, body: v.newAccount({f, error, rules: await rules(ctx)})}; }
  const accountArgs = form => ({p_name: text(form, 'name', 121), p_kind: text(form, 'kind', 10), p_contact: text(form, 'contact', 120), p_email: text(form, 'email', 254), p_phone: text(form, 'phone', 40), p_city: text(form, 'city', 80), p_about: text(form, 'about', 2000), p_every: whole(form, 'every', 'The gap between check-ins'), p_next_on: dayOf(form.next_on)});
  async function sales(ctx) {
    needStaff(ctx, 'executive');
    const [rows, deals, r, staff] = await Promise.all([requests(ctx), get(ctx, 'deals?select=*'), rules(ctx), get(ctx, 'staff_roles?role=eq.rep&select=user_id')]);
    const reps = await names(ctx, staff.map(s => s.user_id)), all = await names(ctx, [...new Set([...staff.map(s => s.user_id), ...rows.map(x => x.opportunities.assigned_to), ...deals.map(d => d.owner_id)].filter(Boolean))]);
    return {requests: rows, deals, rules: r, reps: new Map(staff.map(s => [s.user_id, reps.get(s.user_id) || 'Name not set'])), names: all};
  }
  async function commissions(ctx, role) {
    needStaff(ctx, role);
    const [lines, rates, payments] = await Promise.all([api.rpc(ctx.token, 'commission_orders'), get(ctx, 'commission_rates?order=maker,effective_from.desc'), get(ctx, 'commission_payments?order=paid_on')]);
    return {rates, c: commission({lines, rates, payments, cat})};
  }
  const makers = [...new Set(cat.list.map(p => p.maker))].sort((a, b) => a.localeCompare(b));
  async function commissionPage(ctx, role, more = {}) { const {c, rates} = await commissions(ctx, role); return {title: 'Commission', body: v.commissionPage({c, rates, makers, admin: role === 'admin', ...more})}; }
  const adminForm = (ctx, form, fn, args, anchor) => attempt(async () => { needStaff(ctx, 'admin'); await api.rpc(ctx.token, fn, await args()); return go('/portal/admin/commission' + anchor); }, error => commissionPage(ctx, 'admin', {error, f: form}));
  async function rulesPage(ctx, error) { needStaff(ctx, 'admin'); return {title: 'Sales rules', narrow: true, body: v.rulesPage({r: await rules(ctx), error})}; }

  return [
    [`GET ${T}/inbox`, async ({ctx}) => {
      needStaff(ctx, 'rep');
      const [rows, deals, design, service, dealerQuotes, dealers, r] = await Promise.all([requests(ctx), get(ctx, 'deals?replied_at=is.null'), get(ctx, `${DESIGN},design_request_work!inner(assigned_to)&status=in.(requested,in_progress)`), get(ctx, SERVICE.replace('service_events(', 'service_work!inner(assigned_to),service_events(')), api.rpc(ctx.token, 'rep_dealer_quotes'), get(ctx, `dealer_accounts?rep_id=eq.${ctx.user.id}&select=companies(id,name)`), rules(ctx)]);
      return {title: 'Inbox', body: v.inboxPage({me: ctx.user.id, rules: r, rows: inbox({requests: rows, deals, design, dealerQuotes, rules: r, companies: new Map(dealers.map(a => [a.companies.id, a.companies.name])), service: service.map(s => ({...s, product_name: cat.product(s.product_id).name}))})})};
    }],
    [`GET ${T}/inbox/new`, async ({ctx}) => { needStaff(ctx, 'rep'); return {title: 'Log a call or email', narrow: true, body: v.logPage({})}; }],
    [`POST ${T}/inbox/new`, async ({ctx, form}) => { needStaff(ctx, 'rep'); return attempt(async () => {
      const mine = form.mine !== 'no', id = await api.rpc(ctx.token, 'add_deal', {p_name: text(form, 'name', 160), p_company_name: text(form, 'company_name', 160), p_contact: text(form, 'contact', 300), p_source: text(form, 'source', 20), p_details: text(form, 'details', 4000), p_value: null, p_close: null, p_next_step: '', p_next_on: null, p_account: null, p_lead: null, p_mine: mine, p_key: uuidOf(form.key)});
      return go(mine ? `${T}/pipeline/${id}` : `${T}/inbox`);
    }, async error => ({title: 'Log a call or email', narrow: true, body: v.logPage({f: form, error})})); }],
    [`GET ${T}/pipeline`, ({ctx, url}) => pipelineList(ctx, url.searchParams.get('show'))],
    [`GET ${T}/pipeline/new`, async ({ctx, url}) => {
      needStaff(ctx, 'rep');
      const id = url.searchParams.get('lead'), [found] = new RegExp(`^${UUID}$`).test(id || '') ? await get(ctx, `leads?id=eq.${id}&select=lead`) : [], l = found?.lead;
      const from = url.searchParams.get('mail'), start = new RegExp(`^${UUID}$`).test(from || '') && await mail.asDeal(ctx, from); if (start) return newDealPage(ctx, start);
      return newDealPage(ctx, l ? {lead: id, source: 'lead', name: String(l.org || l.address || '').slice(0, 160), company_name: String(l.org || '').slice(0, 160), details: [l.what, [l.address, l.city].filter(Boolean).join(', ')].filter(Boolean).join('\n').slice(0, 4000)} : {});
    }],
    [`POST ${T}/pipeline/new`, async ({ctx, form}) => { needStaff(ctx, 'rep'); return attempt(async () => {
      if (!text(form, 'next_step', 300) || !dayOf(form.next_on)) throw new HttpError(422, 'Every project starts with a next step and a date.');
      return go(`${T}/pipeline/` + await api.rpc(ctx.token, 'add_deal', {p_name: text(form, 'name', 160), p_company_name: text(form, 'company_name', 160), p_contact: text(form, 'contact', 300), p_source: form.source in SOURCES ? form.source : null, p_details: text(form, 'details', 4000), p_value: num(form, 'value', 'The value'), p_close: dayOf(form.close), p_next_step: text(form, 'next_step', 300), p_next_on: dayOf(form.next_on), p_account: form.account ? uuidOf(form.account) : null, p_lead: form.lead ? uuidOf(form.lead) : null, p_mine: true, p_key: uuidOf(form.key)}));
    }, error => newDealPage(ctx, form, error)); }],
    [`GET ${T}/pipeline/(${UUID})`, ({ctx, m}) => dealPage(ctx, m[1])],
    [`POST ${T}/pipeline/(${UUID})/(take|save|log|give|move)`, async ({ctx, m, form}) => {
      const id = m[1]; await dealPage(ctx, id);
      return attempt(async () => {
        if (m[2] === 'move') return go(`${T}/r/` + await api.rpc(ctx.token, 'move_deal_to_request', {p_deal: id, p_number: whole(form, 'number', 'The request number')}));
        const [fn, args] = {
          take: () => ['claim_deal', {}], log: () => ['log_deal', {p_how: text(form, 'how', 10), p_body: text(form, 'body', 4000), p_next_step: text(form, 'next_step', 300), p_next_on: dayOf(form.next_on)}], give: () => ['hand_over_deal', {p_to: form.to === 'queue' ? null : uuidOf(form.to), p_note: text(form, 'note', 2000)}],
          save: () => ['save_deal', {p_name: text(form, 'name', 160), p_company_name: text(form, 'company_name', 160), p_contact: text(form, 'contact', 300), p_stage: text(form, 'stage', 20), p_value: num(form, 'value', 'The value'), p_close: dayOf(form.close), p_chance: whole(form, 'chance', 'The chance'), p_next_step: text(form, 'next_step', 300), p_next_on: dayOf(form.next_on), p_account: form.account ? uuidOf(form.account) : null, p_note: text(form, 'note', 1000), p_expected_version: +form.version || 0}],
        }[m[2]]();
        await api.rpc(ctx.token, fn, {p_deal: id, ...args}); return go(m[2] === 'give' ? `${T}/pipeline` : `${T}/pipeline/${id}`);
      }, error => dealPage(ctx, id, {error}));
    }],
    // what a project lacks, from the list: only what was filled in changes
    [`POST ${T}/pipeline/fill/(request|deal)/(${UUID})`, async ({ctx, m, form}) => {
      needStaff(ctx, 'rep');
      return attempt(async () => {
        const value = num(form, 'value', 'The value'), close = dayOf(form.close), step = text(form, 'next_step', 300), on = dayOf(form.next_on), id = m[2];
        if (value == null && !close && !on) throw new HttpError(422, 'Fill in at least one of them. A next step needs its date.');
        if (m[1] === 'deal') {
          const d = one(await get(ctx, `deals?id=eq.${id}`));
          await api.rpc(ctx.token, 'save_deal', {p_deal: id, p_name: d.name, p_company_name: d.company_name, p_contact: d.contact, p_stage: d.stage, p_value: value ?? d.value, p_close: close || d.expected_close, p_chance: d.chance, p_next_step: on ? step : d.next_step, p_next_on: on || d.next_on, p_account: d.account_id, p_note: '', p_expected_version: d.version});
        } else {
          const o = one(await get(ctx, `opportunities?request_id=eq.${id}`));
          if (value != null || close) await api.rpc(ctx.token, 'set_forecast', {p_request: id, p_value: value ?? o.value_estimate, p_close: close || o.expected_close, p_chance: o.chance});
          if (on) await api.rpc(ctx.token, 'set_follow_up', {p_request: id, p_on: on, p_note: step});
        }
        return go(`${T}/pipeline?show=fix`);
      }, error => pipelineList(ctx, 'fix', error));
    }],
    [`GET ${T}/checkins`, async ({ctx}) => {
      needStaff(ctx, 'rep');
      const start = weekOf(today()), [rows, log, r] = await Promise.all([get(ctx, 'accounts?order=name'), get(ctx, 'contact_log?account_id=not.is.null&how=in.(call,email,visit,meeting)&select=account_id,author_id,created_at&order=created_at'), rules(ctx)]);
      return {title: 'Check-ins', body: v.checkinsPage({rows, me: ctx.user.id, last: new Map(log.map(l => [l.account_id, l.created_at])), goal: r.week_checkins, week: log.filter(l => l.author_id === ctx.user.id && today(Date.parse(l.created_at)) >= start).length})};
    }],
    [`GET ${T}/checkins/new`, ({ctx}) => newAccountPage(ctx, {})],
    [`POST ${T}/checkins/new`, async ({ctx, form}) => { needStaff(ctx, 'rep'); return attempt(async () => go(`${T}/checkins/` + await api.rpc(ctx.token, 'save_account', {p_account: null, ...accountArgs(form), p_expected_version: null, p_key: uuidOf(form.key)})), error => newAccountPage(ctx, {...form, every_days: form.every}, error)); }],
    [`GET ${T}/checkins/(${UUID})`, ({ctx, m}) => accountPage(ctx, m[1])],
    [`POST ${T}/checkins/(${UUID})/(save|log|take|give|archive|restore)`, async ({ctx, m, form}) => {
      const id = m[1]; await accountPage(ctx, id);
      return attempt(async () => {
        if (m[2] === 'save') await api.rpc(ctx.token, 'save_account', {p_account: id, ...accountArgs(form), p_expected_version: +form.version || 0, p_key: null});
        else if (m[2] === 'log') await api.rpc(ctx.token, 'log_check_in', {p_account: id, p_how: text(form, 'how', 10), p_body: text(form, 'body', 4000), p_next_on: dayOf(form.next_on)});
        else await api.rpc(ctx.token, 'move_account', {p_account: id, p_action: m[2], p_to: m[2] === 'give' && form.to !== 'queue' ? uuidOf(form.to) : null});
        return go(['give', 'archive'].includes(m[2]) ? `${T}/checkins` : `${T}/checkins/${id}`);
      }, error => accountPage(ctx, id, error));
    }],

    ['GET /portal/executive/week', async ({ctx, url}) => {
      needStaff(ctx, 'executive');
      const asked = dayOf(url.searchParams.get('week')), week = weekOf(asked && !Number.isNaN(Date.parse(asked)) && asked <= today() ? asked : today()), before = dayAfter(week, -7);
      const [s, log, accounts] = await Promise.all([sales(ctx), get(ctx, `contact_log?created_at=gte.${dayAfter(before, -1)}&created_at=lt.${dayAfter(week, 9)}&select=deal_id,account_id,author_id,how,created_at`), get(ctx, 'accounts?archived_at=is.null&select=id,owner_id,next_on,archived_at')]), all = {...s, log, accounts, names: s.reps};
      return {title: 'This week', body: v.weekPage({now: scoreboard({...all, week}), before: scoreboard({...all, week: before}), rules: s.rules, names: s.names})};
    }],
    ['GET /portal/executive/forecast', async ({ctx}) => { const s = await sales(ctx), items = pipeline(s); return {title: 'Forecast', body: v.forecastPage({items, f: forecast(items), rules: s.rules, names: s.names})}; }],
    ['GET /portal/executive/forecast.csv', async ({ctx}) => { const s = await sales(ctx); return file(`cal-forecast-${today()}.csv`, v.forecastCsv(pipeline(s), s.names)); }],
    [`GET /portal/executive/pipeline/(${UUID})`, ({ctx, m}) => dealPage(ctx, m[1], {readOnly: true})],
    ...['executive', 'admin'].flatMap(role => [[`GET /portal/${role}/commission`, ({ctx, url}) => commissionPage(ctx, role, {f: {order: url.searchParams.get('order')}})], [`GET /portal/${role}/commission.csv`, async ({ctx}) => file(`cal-commission-${today()}.csv`, v.commissionCsv((await commissions(ctx, role)).c))]]),
    ['POST /portal/admin/commission/rate', ({ctx, form}) => adminForm(ctx, form, 'save_commission_rate', () => { if (!makers.includes(form.maker)) throw new HttpError(422, 'Choose a manufacturer.'); return {p_maker: form.maker, p_from: dayOf(form.from), p_percent: num(form, 'percent', 'The rate'), p_pays_after: whole(form, 'pays_after', 'The number of days')}; }, '#rates')],
    ['POST /portal/admin/commission/pay', ({ctx, form}) => adminForm(ctx, form, 'record_commission', async () => {
      const row = (await commissions(ctx, 'admin')).c.rows.find(r => r.key === form.order); if (!row) throw new HttpError(422, 'Choose an order and a manufacturer.');
      return {p_request: row.request_id, p_maker: row.maker, p_amount: num(form, 'amount', 'The amount'), p_paid_on: dayOf(form.paid_on), p_statement: text(form, 'statement', 120), p_note: text(form, 'note', 1000), p_key: uuidOf(form.key)};
    }, '')],
    ['POST /portal/admin/commission/void', ({ctx, form}) => adminForm(ctx, {}, 'void_commission', () => ({p_payment: uuidOf(form.payment), p_reason: text(form, 'reason', 1000)}), '')],
    ['GET /portal/admin/rules', ({ctx}) => rulesPage(ctx)],
    ['POST /portal/admin/rules', async ({ctx, form}) => { needStaff(ctx, 'admin'); return attempt(async () => {
      const n = (k, what) => whole(form, k, what);
      await api.rpc(ctx.token, 'save_sales_rules', {p_reply: n('reply', 'The reply time'), p_checkin: n('checkin', 'The gap'), p_new: n('chance_new', 'Each chance'), p_talking: n('chance_talking', 'Each chance'), p_specified: n('chance_specified', 'Each chance'), p_quoted: n('chance_quoted', 'Each chance'), p_approved: n('chance_approved', 'Each chance'), p_quotes: n('quotes', 'The goal'), p_checkins: n('checkins', 'The goal'), p_expected_version: +form.version || 0});
      return go('/portal/admin/rules');
    }, error => rulesPage(ctx, error)); }],
  ];
}
