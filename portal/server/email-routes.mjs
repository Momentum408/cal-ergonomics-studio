// Routes for the email log. Who may read or change what is decided by the database (migration 0019).
import {suggest} from './email.mjs';
import {emailPage, newEmail, oneEmail, teamEmail} from './email-views.mjs';

export function emailRoutes({api, cat, go, text, uuidOf, dayOf, needStaff, one, UUID, names}) {
  const T = '/portal/team/email', makers = [...new Set(cat.list.map(p => p.maker))].sort((a, b) => a.localeCompare(b)), get = (ctx, path) => api.get(ctx.token, path);
  const typed = form => ({sender: text(form, 'sender', 160), company: text(form, 'company', 160), project: text(form, 'project', 160), maker: makers.includes(form.maker) ? form.maker : '', kind: text(form, 'kind', 20), need: text(form, 'need', 1000), next_step: text(form, 'next_step', 300), received_on: dayOf(form.received_on), due_on: dayOf(form.due_on),
    priority: text(form, 'priority', 10), handling: text(form, 'handling', 10), status: text(form, 'status', 10) || 'open', answer: text(form, 'answer', 1000)});
  const args = f => ({p_received: f.received_on, p_sender: f.sender, p_company: f.company, p_project: f.project, p_maker: f.maker, p_kind: f.kind, p_need: f.need, p_next_step: f.next_step, p_due: f.due_on, p_priority: f.priority, p_handling: f.handling, p_status: f.status, p_answer: f.answer});
  const attempt = async (run, again) => { try { return await run(); } catch (e) { if (![400, 409, 422].includes(e.status)) throw e; return {...await again(e.message), status: e.status}; } };
  const add = more => ({title: 'Log an email', narrow: true, body: newEmail({makers, ...more})});
  const mine = async (ctx, id) => one(await get(ctx, `email_log?id=eq.${id}&owner_id=eq.${ctx.user.id}`));
  async function list(ctx, show, error) {
    const [rows, days] = await Promise.all([get(ctx, `email_log?owner_id=eq.${ctx.user.id}&order=updated_at.desc&limit=1000`), get(ctx, `email_days?owner_id=eq.${ctx.user.id}&order=day.desc&limit=60`)]);
    return {title: 'Email log', body: emailPage({rows, days, error, show: ['done', 'days'].includes(show) ? show : 'todo'})};
  }
  return [
    [`GET ${T}`, ({ctx, url}) => { needStaff(ctx, 'rep'); return list(ctx, url.searchParams.get('show')); }],
    [`GET ${T}/new`, ({ctx}) => { needStaff(ctx, 'rep'); return add({}); }],
    // the pasted text is read here, shown back as a form, and forgotten
    [`POST ${T}/read`, ({ctx, form}) => { needStaff(ctx, 'rep'); const raw = text(form, 'raw', 20000); return raw ? add(suggest(raw, {makers})) : {...add({error: 'Paste the email first.'}), status: 422}; }],
    [`POST ${T}/new`, ({ctx, form}) => { needStaff(ctx, 'rep'); const f = typed(form); return attempt(async () => { await api.rpc(ctx.token, 'save_email', {p_id: null, p_version: null, p_key: uuidOf(form.key), ...args(f)}); return go(T); }, error => add({f: {...f, key: form.key}, error, why: undefined})); }],
    [`POST ${T}/day`, ({ctx, form}) => { needStaff(ctx, 'rep'); return attempt(async () => { const n = text(form, 'reviewed', 6); await api.rpc(ctx.token, 'save_email_day', {p_reviewed: /^\d+$/.test(n) ? +n : null, p_summary: text(form, 'summary', 1000), p_attention: text(form, 'attention', 1000)}); return go(T + '?show=days'); }, error => list(ctx, 'todo', error)); }],
    [`GET ${T}/(${UUID})`, async ({ctx, m}) => { needStaff(ctx, 'rep'); const r = await mine(ctx, m[1]); return {title: r.sender, body: oneEmail({r, makers})}; }],
    [`POST ${T}/(${UUID})`, async ({ctx, m, form}) => { needStaff(ctx, 'rep'); const r = await mine(ctx, m[1]), f = typed(form);
      return attempt(async () => { await api.rpc(ctx.token, 'save_email', {p_id: r.id, p_version: +form.version || 0, p_key: null, ...args(f)}); return go(f.status === 'done' ? T : `${T}/${r.id}`); }, error => ({title: r.sender, body: oneEmail({r, f: {...f, version: r.version}, makers, error})})); }],
    ['GET /portal/executive/email', async ({ctx}) => {
      needStaff(ctx, 'executive');
      const [team, rows, days, staff] = await Promise.all([api.rpc(ctx.token, 'email_counts'), get(ctx, 'email_log?handling=neq.private&status=neq.done&limit=1000'), get(ctx, 'email_days?order=day.desc,owner_id&limit=100'), get(ctx, 'staff_roles?role=eq.rep&select=user_id')]);
      const found = await names(ctx, staff.map(s => s.user_id));
      return {title: 'Email log', body: teamEmail({team, rows, days, names: new Map(staff.map(s => [s.user_id, found.get(s.user_id) || 'Name not set']))})};
    }],
  ];
}
