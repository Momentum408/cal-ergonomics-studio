// Routes for the approved dealer, the dealer's rep, and the admin who approves prices.
import {HttpError} from './backend.mjs';
import * as f from './files.mjs';
import {adminNext} from './home.mjs';
import * as v from './dealer-views.mjs';

export function dealerRoutes({api, cat, go, text, uuidOf, companyOf, needStaff, one, UUID, origin, seen}) {
  const C = `/portal/c/(${UUID})`, retry = e => [400, 403, 409, 422].includes(e.status), day = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? s : null;
  const shop = (ctx, id) => { const c = companyOf(ctx, id); if (c.kind !== 'dealer') throw new HttpError(404, 'Not found, or you do not have access.'); return c; };
  const amount = s => { const t = String(s ?? '').replace(/[$,\s]/g, ''); if (!t) return null; const n = Number(t); if (!Number.isFinite(n) || n < 0 || n > 9999999) throw new HttpError(422, 'Prices must be zero or more. Leave a price empty when it is not known.'); return Math.round(n * 100) / 100; };
  const count = s => { const n = Number(s); if (!Number.isInteger(n) || n < 1 || n > 99999) throw new HttpError(422, 'Quantities must be whole numbers from 1 to 99,999.'); return n; };
  const known = id => { if (!cat.has(id)) throw new HttpError(422, 'Choose a product.'); return id; };
  const brandOf = async (ctx, c) => (await api.get(ctx.token, `company_brands?company_id=eq.${c}`))[0];
  const schedulesOf = (ctx, c) => api.get(ctx.token, `price_schedules?company_id=eq.${c}&select=id,company_id,quote_id,name,effective_from,effective_to,status,version,review_note,created_at,approved_at,price_rates(*)&order=effective_from.desc,created_at.desc&price_rates.order=position`);
  const QUOTE = 'dealer_quotes?select=*,dealer_quote_revisions(*,dealer_quote_lines(*)),dealer_quote_messages(*)', order = '&dealer_quote_revisions.order=revision.desc&dealer_quote_revisions.dealer_quote_lines.order=position&dealer_quote_messages.order=created_at';
  const getQuote = async (ctx, c, id) => { const q = one(await api.get(ctx.token, `${QUOTE}&id=eq.${id}&company_id=eq.${c}${order}`)); return {...q, revisions: q.dealer_quote_revisions}; };
  const projectsOf = (ctx, c) => api.get(ctx.token, `projects?company_id=eq.${c}&select=id,name,project_items(product_id,space,zone,qty,note,cfg)&order=updated_at.desc&project_items.order=line_no`);
  const line = l => ({id: l.product_id, cfg: l.cfg?.link ? {...l.cfg, link: origin + l.cfg.link} : l.cfg, qty: +l.qty, room: l.room || '', note: l.note || '', memo: l.memo || '', sell: l.unit_sell ?? null});
  const save = (ctx, c, q, project, doc, version, key) => api.rpc(ctx.token, 'save_dealer_quote', {p_company: c, p_quote: q, p_project: project, p_doc: doc, p_expected_version: version, p_key: key}).then(r => r[0]);

  const codesOf = async (ctx, c) => (await api.get(ctx.token, `dealer_settings?company_id=eq.${c}`))[0]?.maker_codes || {};
  const revisionOf = async (ctx, m) => { shop(ctx, m[1]); const q = await getQuote(ctx, m[1], m[2]), r = q.revisions.find(r => r.revision === +m[3]); if (!r) throw new HttpError(404, 'Not found, or you do not have access.'); return {q, r}; };
  const quotesPage = async (ctx, id, error) => { const company = shop(ctx, id), [rows, projects] = await Promise.all([api.get(ctx.token, `${QUOTE}&company_id=eq.${id}&order=updated_at.desc${order}`), projectsOf(ctx, id)]);
    const drafts = rows.filter(q => q.outcome === 'open' && q.dealer_quote_revisions[0]?.status === 'draft'), stale = new Map(await Promise.all(drafts.map(async q => [q.id, await api.rpc(ctx.token, 'dealer_draft_check', {p_quote: q.id})])));
    return {title: 'Customer quotes', body: v.quotes({company, rows, projects, stale, error})}; };
  async function quotePage(ctx, cid, id, {error, saved, typed} = {}) {
    const company = shop(ctx, cid), [q, all, stale, codes] = await Promise.all([getQuote(ctx, cid, id), schedulesOf(ctx, cid), api.rpc(ctx.token, 'dealer_draft_check', {p_quote: id}), codesOf(ctx, cid)]);
    const rates = [...new Map(all.filter(s => !s.quote_id || s.quote_id === id).flatMap(s => s.price_rates).filter(r => cat.has(r.product_id)).map(r => [r.product_id + '|' + (r.spec || ''), r])).values()].sort((a, b) => cat.product(a.product_id).name.localeCompare(cat.product(b.product_id).name));
    // after a mistake, what was typed is shown again, with the version it was typed on
    if (typed) { const d = q.revisions.find(r => r.status === 'draft'); if (d) { Object.assign(q, {name: typed.name, customer_name: typed.customer, customer_contact: typed.contact}); Object.assign(d, {intro: typed.intro, terms: typed.terms, valid_until: typed.valid_until, dealer_quote_lines: typed.lines}); } }
    return {title: q.name, body: v.quote({company, q, cat, schedules: new Map(all.map(s => [s.id, s])), rates, stale, error, saved, codes})};
  }
  const conflict = 'A colleague changed this quote since you opened it. Your changes were not saved. Review the latest version, then make them again.';
  async function change(ctx, m, form) {
    const [, cid, id] = m; shop(ctx, cid);
    const q = await getQuote(ctx, cid, id), draft = q.revisions.find(r => r.status === 'draft'), [what, target] = String(form.do || 'save').split(':');
    const doc = {name: text(form, 'name', 121), customer: text(form, 'customer', 161), contact: text(form, 'contact', 401), intro: text(form, 'intro', 3001), terms: text(form, 'terms', 3001), valid_until: day(form.valid_until)};
    let lines = (draft?.dealer_quote_lines || []).map(l => ({...l, room: text(form, 'room_' + l.id, 121), note: text(form, 'note_' + l.id, 2001), memo: text(form, 'memo_' + l.id, 2001), qty: form['qty_' + l.id], unit_sell: form['sell_' + l.id]})), done = 'saved';
    try {
      if (!draft || +form.version !== draft.version) throw new HttpError(409, conflict);
      if (!doc.name) throw new HttpError(422, 'Name the quote.');
      lines = lines.map(l => ({...l, qty: count(l.qty), unit_sell: amount(l.unit_sell)}));
      const i = lines.findIndex(l => l.id === target);
      if (what === 'until' && day(target)) doc.valid_until = target;
      if (what === 'drop' && i >= 0) lines.splice(i, 1);
      if (what === 'up' && i > 0) lines.splice(i - 1, 2, lines[i], lines[i - 1]);
      if (what === 'add') {
        const [kind, ref] = String(form.add || '').split(/:(.*)/s), rate = kind === 'rate' && (await schedulesOf(ctx, cid)).flatMap(s => s.price_rates).find(r => r.id === ref);
        const pid = known(rate ? rate.product_id : kind === 'product' ? ref : '');
        lines.push({product_id: pid, cfg: rate?.spec ? {spec: rate.spec, title: cat.product(pid).name} : null, qty: count(form.add_qty || 1)});
      }
      if (what === 'markup') {
        const pct = form.markup === '' || form.markup == null ? NaN : Number(form.markup); if (!(pct >= 0 && pct <= 1000)) throw new HttpError(422, 'Enter a markup between 0 and 1000 percent.');
        // from the authorized price as it was saved; saving looks it up again, and the page says so if it moved
        let n = 0; for (const l of lines) if (l.unit_net != null && (form.markup_for === 'all' || l.unit_sell == null)) { l.unit_sell = Math.round(Math.round(l.unit_net * 100) * (1 + pct / 100)) / 100; n++; }
        if (!n) throw new HttpError(422, 'No line to price: they already have a selling price, or no authorized price.'); done = 'markup';
      }
      await save(ctx, cid, id, null, {...doc, lines: lines.map(line)}, draft.version, null);
      return go(`/portal/c/${cid}/quotes/${id}?done=${done}`);
    } catch (e) { if (!retry(e)) throw e; return {...await quotePage(ctx, cid, id, {error: e.message, typed: e.status === 422 ? {...doc, lines} : null}), status: e.status}; }
  }
  const act = async (ctx, m, fn, args, done) => {
    shop(ctx, m[1]); await getQuote(ctx, m[1], m[2]);
    try { await api.rpc(ctx.token, fn, {p_quote: m[2], ...args}); return go(`/portal/c/${m[1]}/quotes/${m[2]}?done=${done}`); }
    catch (e) { if (!retry(e)) throw e; return {...await quotePage(ctx, m[1], m[2], {error: e.message}), status: e.status}; }
  };
  const DONE = {saved: 'Saved with today’s authorized prices.', markup: 'Selling prices set.', issued: 'Issued. Open the customer copy to print it or save it as a PDF.', sent: 'Sent to your rep.', result: 'Result saved.', codes: 'Manufacturer codes saved.'};

  // ---------- rep ----------
  const companyFor = async (ctx, id) => { needStaff(ctx, 'rep'); return one(await api.get(ctx.token, `dealer_accounts?company_id=eq.${id}&rep_id=eq.${ctx.user.id}&select=companies(id,name,kind)`)).companies; };
  const scheduleFor = async (ctx, id, admin) => { needStaff(ctx, admin ? 'admin' : 'rep'); const s = one(await api.get(ctx.token, `price_schedules?id=eq.${id}&select=id,company_id,quote_id,name,effective_from,effective_to,status,version,review_note,price_rates(*)&price_rates.order=position`)); return {s, company: admin ? one(await api.get(ctx.token, `companies?id=eq.${s.company_id}&select=id,name`)) : await companyFor(ctx, s.company_id)}; };
  const schedulePage = async (ctx, id, {admin, typed, ...more} = {}) => { const {s, company} = await scheduleFor(ctx, id, admin); return {title: s.name, body: v.schedule({company, s: typed ? {...s, ...typed} : s, cat, admin, ...more})}; };
  const dealerPage = async (ctx, id, error) => { const company = await companyFor(ctx, id), [quotes, schedules] = await Promise.all([api.rpc(ctx.token, 'rep_dealer_quotes'), schedulesOf(ctx, id)]); return {title: company.name, body: v.dealer({company, quotes: quotes.filter(q => q.company_id === id), schedules, error})}; };
  const repQuotePage = async (ctx, id, error) => { needStaff(ctx, 'rep'); const q = await api.rpc(ctx.token, 'rep_dealer_quote', {p_quote: id}), [company, messages] = await Promise.all([companyFor(ctx, q.company), api.get(ctx.token, `dealer_quote_messages?quote_id=eq.${id}&order=created_at`)]); return {title: `Quote ${q.number}`, body: v.repQuote({company, q, messages, cat, error})}; };
  const saveSchedule = (ctx, c, s, quote, f, rates, version) => api.rpc(ctx.token, 'save_price_schedule', {p_company: c, p_schedule: s, p_quote: quote, p_name: f.name, p_from: f.effective_from, p_to: f.effective_to, p_rates: rates.map(r => ({product: r.product_id, spec: r.spec, unit: r.unit_net})), p_expected_version: version});
  const byName = () => new Map(cat.list.flatMap(p => [[p.id, p.id], [p.name.toLowerCase().replace(/[®™.]/g, '').trim(), p.id]]));
  async function changeSchedule(ctx, id, form) {
    const {s, company} = await scheduleFor(ctx, id), f = {name: text(form, 'name', 121), effective_from: day(form.from), effective_to: day(form.to)}, [what, target] = String(form.do || 'save').split(':');
    let rates = s.price_rates.map(r => ({...r, spec: text(form, 'spec_' + r.id, 600) || null, unit_net: form['unit_' + r.id]}));
    try {
      if (s.status !== 'draft' || +form.version !== s.version) throw new HttpError(409, 'This draft changed in another window. Your changes were not saved. Review it, then make them again.');
      rates = rates.map(r => ({...r, unit_net: amount(r.unit_net)}));
      if (what === 'drop') rates = rates.filter(r => r.id !== target);
      if (what === 'add') rates.push({product_id: known(String(form.add || '').replace(/^product:/, '')), spec: text(form, 'add_spec', 600) || null, unit_net: amount(form.add_unit)});
      if (what === 'paste') {
        const rows = String(form.paste || '').split(/\r?\n/).filter(x => x.trim()).slice(0, 500); if (!rows.length) throw new HttpError(422, 'Paste at least one row.');
        const names = byName(); for (const [n, row] of rows.entries()) { const [product = '', spec = '', unit = ''] = row.split('\t').map(x => x.trim()), pid = names.get(product.toLowerCase().replace(/[®™.]/g, '').trim()); if (!pid) throw new HttpError(422, `Row ${n + 1}: “${product.slice(0, 60)}” is not a product in the catalogue.`); if (!unit) throw new HttpError(422, `Row ${n + 1} has no price in the third column.`); rates.push({product_id: pid, spec: spec || null, unit_net: amount(unit)}); }
      }
      await saveSchedule(ctx, company.id, id, null, f, rates, s.version); return go(`/portal/team/prices/${id}?saved=1`);
    } catch (e) { if (!retry(e)) throw e; return {...await schedulePage(ctx, id, {error: e.message, typed: e.status === 422 ? {name: f.name, effective_from: f.effective_from || s.effective_from, effective_to: f.effective_to, price_rates: rates.filter(r => r.id)} : null}), status: e.status}; }
  }
  const onSchedule = async (ctx, id, admin, fn, args) => {
    await scheduleFor(ctx, id, admin);
    try { await api.rpc(ctx.token, fn, {p_schedule: id, ...args}); return go(`/portal/${admin ? 'admin' : 'team'}/prices/${id}`); }
    catch (e) { if (!retry(e)) throw e; return {...await schedulePage(ctx, id, {admin, error: e.message}), status: e.status}; }
  };

  return [
    [`GET ${C}/quotes`, ({ctx, m}) => quotesPage(ctx, m[1])],
    [`POST ${C}/quotes`, async ({ctx, m, form}) => {
      shop(ctx, m[1]);
      try {
        const project = form.project ? (await projectsOf(ctx, m[1])).find(p => p.id === form.project) : null; if (form.project && !project) throw new HttpError(404, 'Not found, or you do not have access.');
        // the notes on a project board were written for the dealer, not for a customer: they start private
        const lines = (project?.project_items || []).map(i => line({...i, room: [cat.space(i.space), i.zone].filter(Boolean).join(' · ').slice(0, 120), note: '', memo: i.note}));
        const r = await save(ctx, m[1], null, project?.id || null, {name: text(form, 'name', 121), customer: text(form, 'customer', 161), lines}, null, uuidOf(form.key)); return go(`/portal/c/${m[1]}/quotes/${r.quote_id}`);
      } catch (e) { if (!retry(e)) throw e; return {...await quotesPage(ctx, m[1], e.message), status: e.status}; }
    }],
    [`GET ${C}/quotes/(${UUID})`, async ({ctx, m, url, visit}) => { if (visit) { shop(ctx, m[1]); await getQuote(ctx, m[1], m[2]); await seen(ctx, m[2]); } return quotePage(ctx, m[1], m[2], {saved: DONE[url.searchParams.get('done')]}); }],
    [`POST ${C}/quotes/(${UUID})`, ({ctx, m, form}) => change(ctx, m, form)],
    [`POST ${C}/quotes/(${UUID})/issue`, ({ctx, m, form}) => act(ctx, m, 'issue_dealer_quote', {p_expected_version: +form.version || 0}, 'issued')],
    [`POST ${C}/quotes/(${UUID})/message`, ({ctx, m, form}) => act(ctx, m, 'post_dealer_message', {p_body: text(form, 'body', 4000)}, 'sent')],
    [`POST ${C}/quotes/(${UUID})/close`, ({ctx, m, form}) => act(ctx, m, 'close_dealer_quote', {p_outcome: text(form, 'outcome', 10)}, 'result')],
    [`POST ${C}/quotes/(${UUID})/revise`, async ({ctx, m}) => {
      shop(ctx, m[1]); const q = await getQuote(ctx, m[1], m[2]), r = q.revisions[0];
      try { if (r.status !== 'draft') await save(ctx, m[1], q.id, null, {name: q.name, customer: q.customer_name, contact: q.customer_contact, intro: r.intro, terms: r.terms, valid_until: null, lines: r.dealer_quote_lines.map(line)}, null, null); return go(`/portal/c/${m[1]}/quotes/${q.id}`); }
      catch (e) { if (!retry(e)) throw e; return {...await quotePage(ctx, m[1], m[2], {error: e.message}), status: e.status}; }
    }],
    [`GET ${C}/quotes/(${UUID})/r/(\\d{1,4})`, async ({ctx, m}) => { const company = shop(ctx, m[1]), [p, brand] = await Promise.all([api.rpc(ctx.token, 'customer_proposal', {p_quote: m[2], p_revision: +m[3]}), brandOf(ctx, m[1])]); return {title: `Proposal ${p.number}`, from: brand?.display_name || company.name, wide: true, body: v.customerCopy({company, brand, p, cat, back: `/portal/c/${m[1]}/quotes/${m[2]}`})}; }],
    [`POST ${C}/quotes/(${UUID})/codes`, async ({ctx, m, form}) => {
      shop(ctx, m[1]); await getQuote(ctx, m[1], m[2]); const makers = new Set(cat.list.map(p => p.maker)), codes = {};
      for (let i = 0; i < 40 && form['maker_' + i]; i++) { const code = text(form, 'code_' + i, 10).toUpperCase(); if (code && makers.has(form['maker_' + i])) codes[form['maker_' + i]] = code; }
      try { await api.rpc(ctx.token, 'save_maker_codes', {p_company: m[1], p_codes: codes}); return go(`/portal/c/${m[1]}/quotes/${m[2]}?done=codes`); }
      catch (e) { if (!retry(e)) throw e; return {...await quotePage(ctx, m[1], m[2], {error: e.message}), status: e.status}; }
    }],
    [`GET ${C}/quotes/(${UUID})/r/(\\d{1,4})/worksheet\\.csv`, async ({ctx, m}) => { const {q, r} = await revisionOf(ctx, m); return {file: f.quoteCsv({q, r, cat}), name: f.fileName('private-costs', String(q.number), 'r' + r.revision) + '.csv', type: 'text/csv; charset=utf-8'}; }],
    [`GET ${C}/quotes/(${UUID})/r/(\\d{1,4})/order\\.sif`, async ({ctx, m}) => {
      const [{q, r}, codes] = await Promise.all([revisionOf(ctx, m), codesOf(ctx, m[1])]), lines = r.dealer_quote_lines, c = f.sifCheck(lines, cat, codes);
      if (c.empty || c.uncoded.length || c.unmodelled.length) throw new HttpError(409, 'This order file is not ready. Every line needs an exact model, and every maker needs your code.');
      const name = f.fileName('order', String(q.number), 'r' + r.revision); return {file: f.sif({name, title: `Quote ${q.number} revision ${r.revision}`, lines, cat, codes}), name: name + '.sif', type: 'text/plain; charset=us-ascii'};
    }],
    [`GET ${C}/prices`, async ({ctx, m}) => { const company = shop(ctx, m[1]), [schedules, quotes] = await Promise.all([schedulesOf(ctx, m[1]), api.get(ctx.token, `dealer_quotes?company_id=eq.${m[1]}&select=id,number`)]); return {title: 'Authorized prices', body: v.prices({company, schedules, cat, quotes: new Map(quotes.map(q => [q.id, q.number]))})}; }],

    ['GET /portal/team/dealers', async ({ctx}) => { needStaff(ctx, 'rep'); const [accounts, quotes, schedules] = await Promise.all([api.get(ctx.token, `dealer_accounts?rep_id=eq.${ctx.user.id}&select=companies(id,name)`), api.rpc(ctx.token, 'rep_dealer_quotes'), api.get(ctx.token, 'price_schedules?select=id,company_id,status,effective_from,effective_to')]); return {title: 'Dealers', body: v.dealers({companies: accounts.map(a => a.companies), quotes, schedules})}; }],
    [`GET /portal/team/dealers/(${UUID})`, ({ctx, m}) => dealerPage(ctx, m[1])],
    [`POST /portal/team/dealers/(${UUID})/prices`, async ({ctx, m, form}) => {
      const company = await companyFor(ctx, m[1]);
      try {
        const copy = form.copy ? (await scheduleFor(ctx, uuidOf(form.copy))).s : null, q = form.quote ? await api.rpc(ctx.token, 'rep_dealer_quote', {p_quote: uuidOf(form.quote)}) : null;
        const rates = copy ? copy.price_rates : [...new Map((q?.lines || []).filter(l => l.unit_net == null).map(l => [l.product_id + '|' + (l.spec || ''), {product_id: l.product_id, spec: l.spec, unit_net: null}])).values()];
        return go('/portal/team/prices/' + await saveSchedule(ctx, company.id, null, q?.id || copy?.quote_id || null, {name: text(form, 'name', 121), effective_from: day(form.from), effective_to: day(form.to)}, rates, null));
      } catch (e) { if (!retry(e)) throw e; return {...await dealerPage(ctx, m[1], e.message), status: e.status}; }
    }],
    [`GET /portal/team/prices/(${UUID})`, ({ctx, m, url}) => schedulePage(ctx, m[1], {saved: url.searchParams.get('saved') ? 'Draft saved.' : ''})],
    [`POST /portal/team/prices/(${UUID})`, ({ctx, m, form}) => changeSchedule(ctx, m[1], form)],
    [`POST /portal/team/prices/(${UUID})/submit`, ({ctx, m, form}) => onSchedule(ctx, m[1], false, 'submit_price_schedule', {p_expected_version: +form.version || 0})],
    [`POST /portal/team/prices/(${UUID})/withdraw`, ({ctx, m, form}) => onSchedule(ctx, m[1], false, 'withdraw_price_schedule', {p_note: text(form, 'note', 1000)})],
    [`GET /portal/team/dealer-quotes/(${UUID})`, ({ctx, m}) => repQuotePage(ctx, m[1])],
    [`POST /portal/team/dealer-quotes/(${UUID})/message`, async ({ctx, m, form}) => { await repQuotePage(ctx, m[1]); try { await api.rpc(ctx.token, 'post_dealer_message', {p_quote: m[1], p_body: text(form, 'body', 4000)}); return go(`/portal/team/dealer-quotes/${m[1]}`); } catch (e) { if (!retry(e)) throw e; return {...await repQuotePage(ctx, m[1], e.message), status: e.status}; } }],

    [`GET /portal/admin/prices/(${UUID})`, ({ctx, m}) => schedulePage(ctx, m[1], {admin: true})],
    [`POST /portal/admin/prices/(${UUID})/review`, ({ctx, m, form}) => onSchedule(ctx, m[1], true, 'review_price_schedule', {p_approve: {approve: true, return: false}[form.decision] ?? null, p_note: text(form, 'note', 1000)})],
    [`POST /portal/admin/prices/(${UUID})/withdraw`, ({ctx, m, form}) => onSchedule(ctx, m[1], true, 'withdraw_price_schedule', {p_note: text(form, 'note', 1000)})],
  ];
}
// the dealer part of the admin's first page
export async function adminDealers({api, token, people, trade, names, apps, unrated = []}) {
  const [accounts, schedules] = await Promise.all([api.get(token, 'dealer_accounts'), api.get(token, 'price_schedules?status=neq.draft&select=id,company_id,quote_id,name,effective_from,effective_to,status,price_rates(id)&order=created_at.desc&limit=100')]);
  const dealers = trade.filter(c => c.kind === 'dealer'), byDealer = new Map(accounts.map(a => [a.company_id, a.rep_id]));
  return {next: adminNext({apps, companies: names, schedules, dealers, accounts: byDealer, unrated}), html: v.adminDealers({dealers, accounts: byDealer, reps: people.filter(p => p.roles.includes('rep')), schedules: schedules.sort((a, b) => (b.status === 'submitted') - (a.status === 'submitted')), names})};
}
