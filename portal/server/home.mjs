// The first page after signing in, for each kind of account: what to do next, what is in progress, and the latest work.
// Every line is worked out from records the signed-in person may already read. Nothing is estimated or made up, and an
// empty account says how to start instead of showing zeros.
import {date, html, money, plural, totals, when} from './html.mjs';
import {KIND, badge, companyTabs, empty, lineTitle, stageBadge, staffTabs, statusBadge} from './layout.mjs';

const DAY = 864e5, HOUR = 36e5;
export const today = (now = Date.now()) => new Date(now).toLocaleDateString('en-CA', {timeZone: 'America/Los_Angeles'});
const daysTo = (day, now) => Math.round((Date.parse(day) - Date.parse(today(now))) / DAY);
export const age = (at, now = Date.now()) => { const h = Math.max(0, now - Date.parse(at)) / HOUR; return h < 1 ? 'less than an hour' : h < 48 ? plural(Math.floor(h), 'hour') : plural(Math.floor(h / 24), 'day'); };
const dueIn = n => n < 0 ? `${plural(-n, 'day')} ago` : n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
const last = list => list?.at(-1), current = r => r.proposals.find(p => p.status === 'sent');
export const decisionOf = (r, p = current(r)) => p && last(p.proposal_decisions);
export const orderOf = r => Array.isArray(r.orders) ? r.orders[0] : r.orders; // one per request
// an approval is not an order: say which of the two there is
// how far an order is: the furthest step the rep has recorded
export const orderStage = o => o.delivered_on ? ['Delivered', 'won'] : o.shipped_on ? ['On its way', 'ready'] : o.confirmed_on ? ['Confirmed by the maker', 'ready'] : ['Order placed', 'ready'];
export const isLate = (o, now = Date.now()) => !o.delivered_on && !!o.expected_on && o.expected_on < today(now);
export const answerOf = (r, p) => { const d = decisionOf(r, p), o = orderOf(r); return o && d?.decision === 'approved' ? orderStage(o) : d?.decision === 'approved' ? ['Approved, order not placed yet', 'wait'] : d ? DECISION[d.decision] : null; };
// the client saved a change after this proposal was sent, and nobody has approved it
export const awaitsNew = r => r.status !== 'closed' && r.proposal_outdated && decisionOf(r)?.decision !== 'approved';
// the one status a company sees for a request, the same on every page: once it is approved, that and the order say more than "Proposal ready"
export const requestState = r => { const o = orderOf(r), d = r.proposals && decisionOf(r); return o ? {step: 3, badge: orderStage(o)} : r.status !== 'closed' && d?.decision === 'approved' ? {step: 2, badge: answerOf(r)} : awaitsNew(r) ? {step: 1, badge: ['Changed, new proposal coming', 'wait']} : null; };
// a client who asked for changes waits for Cal: the badge says so
export const requestBadge = r => { const s = requestState(r), a = !s && r.status !== 'closed' && r.proposals && answerOf(r); return s ? badge(...s.badge) : a ? decisionOf(r).decision === 'changes' ? badge('Changes asked, Cal is revising it', 'wait') : badge(...a) : statusBadge(r.status); };
export const DECISION = {approved: ['Approved', 'won'], changes: ['Changes asked', 'wait'], declined: ['Declined', '']};
// A request follows its project, so it can hold more than one set of lines: the newest, and the ones each proposal priced.
export const linesNow = r => r.request_items.filter(l => l.revision === r.items_revision);
export const linesOf = (r, p) => p ? r.request_items.filter(l => p.proposal_items.some(x => x.request_item_id === l.id)) : [];
const changes = lines => lines.length ? lines.map(l => `${l.title || l.name} ${l.was == null ? `added, ${l.now}` : l.now == null ? 'removed' : `${l.was} to ${l.now}`}`).join('; ') : 'Notes, areas or order only';
const short = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
const netTotal = (r, p) => totals(linesOf(r, p), l => p.proposal_items.find(x => x.request_item_id === l.id)?.unit_net);
const NOW = 0, SOON = 1, LATER = 2;
const act = (tone, title, why, href, at) => ({tone, title, why, href, at});
const free = (...a) => ({...act(...a), free: true}); // nobody has it yet: listed apart, so a long queue never buries a rep's own work
// within one group: what has no time of its own first (it waits on nothing), then by deadline, then the oldest; news last
// safety first, then what is already late, then what belongs to now
const urgent = (a, day) => a.tone === NOW && /unsafe product/.test(a.title) ? 0 : a.late || a.due && a.due < day ? 1 : a.tone === NOW ? a.due && a.due > day ? 3 : 2 : a.tone + 3;
const rank = (list, day = today()) => list.sort((a, b) => !!a.news - !!b.news || urgent(a, day) - urgent(b, day) || !!a.at - !!b.at || (a.due || '9').localeCompare(b.due || '9') || String(a.at || '').localeCompare(String(b.at || '')));
const by = (due, a) => ({...a, due});
const quoted = r => `“${r.project_name}”`;

// ---------- what a company should do next ----------
export function clientNext({company, projects, requests, seen, reps = new Map(), now = Date.now()}) {
  const out = [], base = `/portal/c/${company.id}`, isNew = (id, at) => !seen.get(id) || seen.get(id) < at;
  for (const r of requests) { // an order moves on after the request is closed as won
    const e = last((r.order_events || []).filter(e => e.step !== 'corrected'));
    if (e && isNew(r.id, e.created_at)) out.push({...act(SOON, `${{placed: 'Order placed', confirmed: 'The maker confirmed the order', moved: 'New delivery date', shipped: 'On its way', delivered: 'Delivered'}[e.step]} for ${quoted(r)}`, e.step === 'moved' ? `Now expected ${date(e.on_date)}${e.was_date ? `, before ${date(e.was_date)}` : ''}.` : `${date(e.on_date)}.${orderOf(r)?.expected_on && e.step !== 'delivered' ? ` Expected ${date(orderOf(r).expected_on)}.` : ''}`, `${base}/r/${r.id}`, e.created_at), news: true});
  }
  for (const r of requests.filter(r => r.status !== 'closed')) {
    const href = `${base}/r/${r.id}`, p = current(r), d = decisionOf(r), left = p?.valid_until ? daysTo(p.valid_until, now) : null, rep = reps.get(r.id) || 'your rep';
    if (p && !d && !r.proposal_outdated) {
      if (left !== null && left < 0) out.push(act(NOW, `The proposal for ${quoted(r)} has expired`, `It was valid until ${date(p.valid_until)}. Ask ${rep} to renew it.`, href, p.sent_at));
      else out.push(by(p.valid_until, act(left !== null && left <= 7 ? NOW : SOON, `Answer the proposal for ${quoted(r)}`, `${netTotal(r, p).priced ? `${money(netTotal(r, p).sum)}. ` : ''}Revision ${p.revision}${left !== null ? `, valid until ${date(p.valid_until)}, ${dueIn(left)}` : `, sent ${age(p.sent_at, now)} ago`}.`, href, p.sent_at)));
    }
    const m = last(r.request_updates);
    if (m?.from_staff && isNew(r.id, m.created_at)) out.push({...act(SOON, `${m.author_name} wrote about ${quoted(r)}`, `“${m.body.slice(0, 110)}${m.body.length > 110 ? '…' : ''}”`, href, m.created_at), news: true});
  }
  for (const p of projects) {
    const r = requests.find(r => r.project_id === p.id), open = p.project_items.filter(i => !i.spec).length, href = `${base}/p/${p.id}`;
    if (r && r.status !== 'closed') continue; // the request follows every save
    else if (r && r.project_version === p.version) continue;
    else if (open) out.push(act(LATER, `Choose ${open === 1 ? 'a model' : 'models'} for “${p.name}”`, `${open} of ${plural(p.project_items.length, 'line')} ${open === 1 ? 'has' : 'have'} no model yet. ${company.kind === 'dealer' ? 'You can also ask Cal for prices without choosing.' : 'You can also ask Cal for a quote as it is.'}`, href, p.updated_at));
    else out.push(act(LATER, `Request a quote for “${p.name}”`, `Every line has a model. Saved ${age(p.updated_at, now)} ago.`, href, p.updated_at));
  }
  return out;
}
export function serviceNext({base, rows, seen, staff, me, now = Date.now()}) {
  const out = [], unsafe = []; // an unsafe product nobody has answered goes on every rep's own list
  for (const s of rows.filter(s => !['done', 'declined', 'cancelled'].includes(s.status))) {
    const m = last(s.service_events), what = `${s.kind === 'loan' ? 'loan' : 'claim'} ${s.number}`, href = `${base}/service/${s.id}`, left = s.due_on ? daysTo(s.due_on, now) : null, who = staff ? `${s.company_name}. ` : '', open = staff && s.service_work.assigned_to !== me;
    if (open) { (s.unsafe ? unsafe : out).push((s.unsafe ? act : free)(s.unsafe || now - Date.parse(s.created_at) > 2 * DAY ? NOW : SOON, s.unsafe ? `Answer an unsafe product, ${what}` : `Take ${what}`, `${who}${s.unsafe ? 'Nobody has taken it yet. ' : ''}Waiting ${age(s.created_at, now)}.`, href, s.unsafe ? '' : s.created_at)); if (s.unsafe) unsafe.at(-1).do = 'Take and answer'; continue; }
    if (m && m.from_staff !== !!staff && m.body && (!seen.get(s.id) || seen.get(s.id) < m.created_at)) out.push({...act(SOON, `${m.author_name} wrote about ${what}`, `“${m.body.slice(0, 110)}${m.body.length > 110 ? '…' : ''}”`, href, m.created_at), news: !staff});
    if (s.status === 'out' && left !== null && left <= (s.kind === 'loan' ? 5 : 0)) out.push(by(s.due_on, act(left <= 2 ? NOW : SOON, s.kind === 'loan' ? staff ? `Collect ${what}` : `Return ${what}` : staff ? `Check how ${what} went` : `A visit or part is due for ${what}`, `${who}${s.kind === 'loan' ? 'Due back' : 'Scheduled'} ${dueIn(left)}, ${date(s.due_on)}.`, href, s.created_at)));
    else if (staff && s.unsafe && s.status !== 'out') out.push(act(NOW, `Settle the unsafe product, ${what}`, `${who}Reported ${age(s.created_at, now)} ago.`, href, ''));
  }
  // more than two become one line, so they stay on top without hiding the rep's other work
  if (unsafe.length > 2) out.push(act(NOW, `Answer ${unsafe.length} unsafe products`, 'Nobody has taken these claims yet.', `${base}/service`, '')); else out.push(...unsafe);
  return out;
}
export function designNext({company, asked, boards, seen, now = Date.now()}) {
  const out = [], base = `/portal/c/${company.id}`;
  for (const r of asked) {
    const e = last(r.design_request_events), href = `${base}/requests/${r.id}`, what = `${r.kind === 'sample' ? 'Samples' : 'File request'} ${r.number}`, open = ['requested', 'in_progress'].includes(r.status);
    if (e?.from_staff && (!seen.get(r.id) || seen.get(r.id) < e.created_at)) out.push({...act(SOON, `Cal answered ${what.toLowerCase()}${r.project_label ? ` for ${quoted({project_name: r.project_label})}` : ''}`, e.body ? `“${e.body.slice(0, 110)}${e.body.length > 110 ? '…' : ''}”` : 'The status changed.', href, e.created_at), news: true});
    if (open && r.needed_by && daysTo(r.needed_by, now) <= 5) out.push(by(r.needed_by, act(NOW, `${what} ${r.kind === 'sample' ? 'have not shipped' : 'is not answered'}`, `${[r.project_label, short((r.design_request_items || []).map(i => `${i.label}: ${i.what}`).join('; '), 90)].filter(Boolean).map(x => x + '. ').join('')}Needed ${dueIn(daysTo(r.needed_by, now))}, ${date(r.needed_by)}. Ask for an update.`, href, r.created_at)));
  }
  for (const b of boards) { const open = b.spec_lines.filter(l => !l.spec).length; if (open) out.push(act(LATER, `Finish the board “${b.name}”`, `${plural(open, 'line')} without a model.`, `${base}/boards/${b.id}`, b.updated_at)); }
  return out;
}
export function dealerNext({company, quotes, stale, schedules, seen, now = Date.now()}) {
  const out = [], base = `/portal/c/${company.id}`;
  for (const q of quotes.filter(q => q.outcome === 'open')) {
    const r = q.dealer_quote_revisions[0], href = `${base}/quotes/${q.id}`, lines = r.dealer_quote_lines, m = last(q.dealer_quote_messages), name = `customer quote “${q.name}”`, Name = `Customer quote “${q.name}”`;
    if (m?.from_staff && (!seen.get(q.id) || seen.get(q.id) < m.created_at)) out.push({...act(SOON, `${m.author_name} replied about ${name}`, `“${m.body.slice(0, 110)}${m.body.length > 110 ? '…' : ''}”`, href, m.created_at), news: true});
    if (r.status === 'draft') {
      const none = lines.filter(l => l.unit_net == null).length, sell = lines.filter(l => l.unit_sell == null).length;
      if (stale.get(q.id)) out.push(act(NOW, `Prices changed under ${name}`, `${plural(+stale.get(q.id), 'line')} in the draft no longer ${+stale.get(q.id) === 1 ? 'matches' : 'match'} your authorized price.`, href, q.updated_at));
      else if (none && !m) out.push(act(SOON, `Ask your rep to price ${name}`, `${plural(none, 'line')} without an authorized price.`, href, q.updated_at));
      else if (!lines.length) out.push(act(LATER, `Add products to ${name}`, 'The quote is empty.', href, q.updated_at));
      else if (sell) out.push(act(LATER, `Set selling prices for ${name}`, `${plural(sell, 'line')} without a selling price.`, href, q.updated_at));
      else out.push(act(LATER, `Issue ${name}`, `Revision ${r.revision} is priced and still a draft.`, href, q.updated_at));
    } else if (r.valid_until) { const left = daysTo(r.valid_until, now); if (left <= 7) out.push(by(r.valid_until, act(left <= 3 ? NOW : SOON, `${Name} ${left < 0 ? 'has expired' : 'expires soon'}`, `Valid until ${date(r.valid_until)}, ${dueIn(left)}. Mark the result or issue a new revision.`, href, r.issued_at))); }
  }
  for (const s of schedules.filter(s => !s.quote_id && s.effective_to)) { const left = daysTo(s.effective_to, now); if (left >= 0 && left <= 30) out.push(by(s.effective_to, act(SOON, `Authorized prices end ${dueIn(left)}`, `${s.name}, last day ${date(s.effective_to)}. Ask your rep about the next schedule.`, `${base}/prices`, s.effective_from))); }
  return out;
}

// ---------- what a rep should do next ----------
// a returned schedule stops asking for attention once a newer one covers the same dealer or quote (newest first)
export const stillReturned = list => list.filter((s, i) => s.status === 'declined' && !list.slice(0, i).some(n => n.company_id === s.company_id && n.quote_id === s.quote_id));
export function repNext({me, rows, productName = id => id, design = [], dealerQuotes = [], returned = [], seen, companies = new Map(), now = Date.now()}) {
  const out = [], day = today(now);
  for (const r of rows) {
    const o = r.opportunities, href = `/portal/team/r/${r.id}`, name = `${r.company_name}, ${quoted(r)}`;
    const order = orderOf(r);
    if (o.assigned_to === me && o.stage !== 'lost' && order && !order.delivered_on && order.expected_on && order.expected_on <= day) out.push(by(order.expected_on, act(SOON, `Confirm the delivery for request ${r.number}`, `Expected ${date(order.expected_on)}. ${name}.`, href, order.expected_on)));
    if (['won', 'lost'].includes(o.stage)) continue;
    if (!o.assigned_to) { out.push(free(now - Date.parse(r.submitted_at) > DAY ? NOW : SOON, `Take request ${r.number}`, `${name}. Waiting ${age(r.submitted_at, now)}${r.needed_by ? `, needed by ${date(r.needed_by)}` : ''}.`, href, r.submitted_at)); continue; }
    if (o.assigned_to !== me) continue;
    const p = current(r), draft = r.proposals.find(x => x.status === 'draft'), d = decisionOf(r), m = last(r.request_updates), left = p?.valid_until ? daysTo(p.valid_until, now) : null, calling = !!o.follow_up_on && o.follow_up_on <= day, expiring = p && !d && !r.proposal_outdated && left !== null && left <= 5;
    const c = last(r.request_changes), fresh = c && (!seen.get(r.id) || seen.get(r.id) < c.created_at), what = c && short(changes(c.lines.map(l => ({...l, name: productName(l.product)}))), 140);
    if (r.proposal_outdated && !draft) out.push(act(NOW, `Send a new proposal for request ${r.number}`, `${c.author_name} changed the project after revision ${p.revision}${d?.decision === 'approved' ? ' was approved' : ''}: ${what}. ${name}.`, href, c.created_at));
    else if (fresh) out.push(act(SOON, `Check what changed in request ${r.number}`, `${c.author_name} saved a change: ${what}. ${name}.`, href, c.created_at));
    if (d?.decision === 'approved') { if (!orderOf(r)) out.push(act(NOW, `Place the order for request ${r.number}`, `${d.decided_name} approved revision ${p.revision}${d.po_number ? `, purchase order ${d.po_number}` : ', no PO number yet'}. ${name}.`, href, '')); }
    else if (d?.decision === 'changes' && !draft && !r.proposal_outdated) out.push(act(NOW, `Revise the proposal for request ${r.number}`, `${d.decided_name} asked for changes: “${d.note.slice(0, 90)}${d.note.length > 90 ? '…' : ''}”`, href, d.decided_at));
    else if (d?.decision === 'declined') out.push(act(SOON, `Close request ${r.number}`, `${d.decided_name} declined revision ${p.revision}. ${name}.`, href, d.decided_at));
    else if (p && !d && !r.proposal_outdated && left !== null && left <= 5 && !calling) out.push(by(p.valid_until, act(left < 0 ? NOW : SOON, `${left < 0 ? 'Renew' : 'Chase'} the proposal for request ${r.number}`, `No answer yet, valid until ${date(p.valid_until)}, ${dueIn(left)}. ${name}.`, href, p.sent_at)));
    if (draft) out.push(act(SOON, `Send the draft for request ${r.number}`, `Revision ${draft.revision} is saved but not sent. ${name}.`, href, draft.updated_at || r.submitted_at));
    else if (!p) out.push(act(now - Date.parse(o.assigned_at || r.submitted_at) > 2 * DAY ? NOW : SOON, `Prepare a proposal for request ${r.number}`, `${name}. Yours for ${age(o.assigned_at || r.submitted_at, now)}${r.needed_by ? `, needed by ${date(r.needed_by)}` : ''}.`, href, r.submitted_at));
    if (m && !m.from_staff && (!seen.get(r.id) || seen.get(r.id) < m.created_at)) out.push(act(SOON, `Reply to ${m.author_name}`, `Request ${r.number}: “${m.body.slice(0, 100)}${m.body.length > 100 ? '…' : ''}”`, href, m.created_at));
    if (calling) out.push(by(o.follow_up_on, act(NOW, `Follow up on request ${r.number}`, `${o.follow_up_note ? `${name}. ${String(o.follow_up_note).replace(/[.\s]+$/, '')}` : name}. Planned for ${date(o.follow_up_on)}.${expiring ? ` Ask about the proposal too: no answer yet, ${left < 0 ? 'expired' : 'valid until'} ${date(p.valid_until)}.` : ''}`, href, o.follow_up_on)));
  }
  for (const r of design) {
    const mine = r.design_request_work.assigned_to === me, m = last(r.design_request_events), href = `/portal/team/samples/${r.id}`, what = `${r.kind === 'sample' ? 'samples' : 'file request'} ${r.number}`, left = r.needed_by ? daysTo(r.needed_by, now) : null;
    if (['done', 'declined', 'cancelled', 'sent'].includes(r.status)) continue;
    if (!mine) out.push(free(left !== null && left <= 5 ? NOW : SOON, `Take ${what}`, `${r.company_name}. Waiting ${age(r.created_at, now)}${r.needed_by ? `, needed by ${date(r.needed_by)}` : ''}.`, href, r.created_at));
    else if (m && !m.from_staff && (!seen.get(r.id) || seen.get(r.id) < m.created_at)) out.push(act(SOON, `Answer ${what}`, `${r.company_name}: “${m.body.slice(0, 100)}”`, href, m.created_at));
    else if (left !== null && left <= 5) out.push(by(r.needed_by, act(NOW, `Finish ${what}`, `${r.company_name} needs it ${dueIn(left)}, ${date(r.needed_by)}.`, href, r.created_at)));
  }
  for (const q of dealerQuotes.filter(q => q.waiting && q.outcome === 'open')) out.push(act(SOON, `Answer dealer quote ${q.number}`, `${companies.get(q.company_id) || 'Dealer'}${+q.unpriced ? `. ${plural(+q.unpriced, 'line')} without an authorized price` : ''}.`, `/portal/team/dealer-quotes/${q.id}`, q.shared_at));
  for (const s of returned) out.push(act(SOON, `Correct the prices in “${s.name}”`, `Returned by an admin${s.review_note ? `: “${s.review_note.slice(0, 100)}”` : ''}. ${companies.get(s.company_id) || ''}`.trim(), `/portal/team/prices/${s.id}`, s.created_at));
  return out;
}

// ---------- what an admin should do next ----------
export function adminNext({apps, companies, schedules, dealers, accounts, unrated = [], now = Date.now()}) {
  return [...unrated.map(m => ({...act(SOON, `Set the commission rate for ${m.maker}`, `${plural(m.noRate, 'order')} with ${money(m.noRateNet)} in net sales ${m.noRate === 1 ? 'has' : 'have'} no expected commission until then.`, '/portal/admin/commission#rates', ''), do: 'Set rate'})),
    ...apps.map(a => act(now - Date.parse(a.created_at) > 2 * DAY ? NOW : SOON, `Review ${companies.get(a.company_id) || 'a company'}`, `Applied for ${KIND[a.kind]} access ${age(a.created_at, now)} ago.`, '#applications', a.created_at)),
    ...schedules.filter(s => s.status === 'submitted').map(s => act(NOW, `Review prices for ${companies.get(s.company_id) || 'a dealer'}`, `“${s.name}”, ${plural(s.price_rates.length, 'price')}, from ${date(s.effective_from)}. The dealer cannot use them until you approve.`, `/portal/admin/prices/${s.id}`, s.created_at)),
    ...dealers.filter(d => !accounts.get(d.id)).map(d => act(SOON, `Give ${d.name} a rep`, 'Without one, nobody can set or answer their prices.', '#dealers', ''))];
}

// ---------- measured, never estimated ----------
const median = list => { const s = [...list].sort((a, b) => a - b), n = s.length; return n ? n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 : null; };
const span = ms => ms == null ? null : ms < HOUR ? plural(Math.max(1, Math.round(ms / 6e4)), 'minute') : ms < 2 * DAY ? `${(ms / HOUR).toFixed(1).replace(/\.0$/, '')} hours` : `${(ms / DAY).toFixed(1).replace(/\.0$/, '')} days`;
export function pace(rows) {
  const claimed = rows.filter(r => r.opportunities.first_claimed_at).map(r => Date.parse(r.opportunities.first_claimed_at) - Date.parse(r.submitted_at));
  const first = rows.map(r => [r, r.proposals.map(p => p.sent_at).filter(Boolean).sort()[0]]).filter(([, at]) => at).map(([r, at]) => Date.parse(at) - Date.parse(r.submitted_at));
  return {claim: {n: claimed.length, text: span(median(claimed))}, proposal: {n: first.length, text: span(median(first))}};
}
export function attention(rows, names, now = Date.now()) {
  const out = [], day = today(now);
  for (const r of rows) {
    const o = r.opportunities, p = current(r), d = decisionOf(r), href = `/portal/executive/r/${r.id}`, who = o.assigned_to ? names.get(o.assigned_to) || 'A rep' : null; if (['won', 'lost'].includes(o.stage)) continue;
    if (!o.assigned_to && now - Date.parse(r.submitted_at) > DAY) out.push(act(NOW, `Request ${r.number} has no rep`, `${r.company_name}. Waiting ${age(r.submitted_at, now)}. Ask a rep to take it from the inbox.`, href, r.submitted_at));
    else if (d?.decision === 'approved' && !orderOf(r)) out.push(act(SOON, `Request ${r.number} is approved and not ordered`, `${r.company_name}, approved ${date(d.decided_at)}. Ask ${who || 'the team'} when the order goes out.`, href, d.decided_at));
    else if (p?.valid_until && !d && p.valid_until < day) out.push(act(SOON, `The proposal for request ${r.number} expired without an answer`, `${r.company_name}. Ask ${who || 'the team'} to renew or close it.`, href, p.sent_at));
    else if (p && (d?.decision === 'changes' || awaitsNew(r))) out.push(act(SOON, `Request ${r.number} needs a new proposal`, `${r.company_name}. The client ${d?.decision === 'changes' ? 'asked for changes' : 'changed the project'}. Ask ${who || 'the team'} when the next revision goes out.`, href, d?.decided_at || p.sent_at));
    if (o.assigned_to && o.follow_up_on && o.follow_up_on < day) out.push(act(SOON, `A follow-up on request ${r.number} is overdue`, `${r.company_name}. ${who} planned it for ${date(o.follow_up_on)}. Ask ${who} where it stands.`, href, o.follow_up_on));
  }
  return rank(out, day);
}

// ---------- drawing ----------
export const howLink = html`<a class="btn quiet small help" href="/portal/how">How it works</a>`;
// what Cal's team sees for a request: once the client has answered, that says more than "Proposal sent"
export const stageOf = r => { const s = r.opportunities.stage, a = answerOf(r); return s === 'proposal' && awaitsNew(r) ? badge('Client changed it', 'wait') : s === 'proposal' && a ? badge(...a) : html`${stageBadge(s)}${s === 'won' && a ? html` ${badge(...a)}` : ''}`; };
const TONE = ['Now', 'Soon', 'When you can'];
// how urgent it is, said as plainly as the record allows
const tag = (a, day = today()) => a.news ? 'Update' : /unsafe product/.test(a.title) ? 'Safety' : a.late ? 'Late' : a.due ? a.due < day ? 'Overdue' : a.due === day ? 'Due today' : `${plural(daysTo(a.due, Date.parse(day + 'T20:00:00Z')), 'day')} left` : TONE[a.tone];
// the button says what happens there, taken from the first word of the task
const DO = {Answer: 'Answer', Request: 'Ask for a quote', Choose: 'Choose', Finish: 'Finish', Ask: 'Ask', Set: 'Set', Issue: 'Issue', Add: 'Add', Take: 'Take', Send: 'Send', Check: 'Check', Place: 'Order steps', Revise: 'Revise', Close: 'Close', Renew: 'Renew', Chase: 'Follow up', Follow: 'Follow up', Prepare: 'Prepare', Reply: 'Reply', Confirm: 'Confirm', Correct: 'Correct', Review: 'Review', Give: 'Assign', Collect: 'Collect', Return: 'Return', Settle: 'Settle', Reach: 'Reach out', Prices: 'Update prices', Samples: 'Ask for update', Authorized: 'See prices'};
const doing = a => / wrote about | replied about /.test(a.title) ? 'Read' : a.do || (/^Request \d/.test(a.title) ? 'See request' : /^Answer the proposal/.test(a.title) ? 'Review and answer' : /^Customer quote /.test(a.title) ? 'See quote' : DO[a.title.split(' ')[0]]) || 'Open';
const row = a => html`<li class="t${a.tone}"><a href="${a.href}" data-do="${doing(a)}"><span class="tone">${tag(a)}</span><b>${a.title}</b><span class="why">${a.why}</span></a></li>`;
export const nextList = (list, {title = 'What to do next', none, max = 5, id = 'next-h'} = {}) => { const all = rank(list); return html`<section class="next" aria-labelledby="${id}"><h2 id="${id}">${title}</h2>${all.length ? html`<ol>${all.slice(0, max).map(row)}</ol>${all.length > max ? html`<details><summary>${all.length - max} more</summary><ol>${all.slice(max).map(row)}</ol></details>` : ''}` : html`<p class="calm">${none}</p>`}</section>`; };

// a request can be closed without an answer: nobody is asked to answer it then
const unanswered = r => r.status !== 'closed' && !r.proposal_outdated && !decisionOf(r);
const proposalCard = (company, r, rep) => { const p = current(r), t = netTotal(r, p), d = decisionOf(r), ask = unanswered(r), base = `/portal/c/${company.id}`; return html`<section class="card latest"><div class="head"><h2>Latest proposal${company.kind === 'dealer' ? ' from Cal' : ''}</h2>${ask ? badge('Waiting for your answer', 'ready') : requestBadge(r)}</div>
<h3><a href="${base}/r/${r.id}">${r.project_name}</a></h3><p class="big">${t.priced ? money(t.sum) : 'Price on request'}</p><p class="muted">Revision ${p.revision}, sent ${date(p.sent_at)}${p.valid_until ? `, valid until ${date(p.valid_until)}` : ''}.${t.open ? ` ${plural(t.open, 'line')} still price on request, not in this total.` : ''}${rep ? ` Your rep is ${rep}.` : ''}</p>
<p class="row"><a class="btn ${ask ? 'go' : 'quiet'}" href="${base}/r/${r.id}">${ask ? 'Review and answer' : 'Open the proposal'}</a> <a class="btn quiet" href="${base}/p/${r.project_id}">Open the project</a></p></section>`; };
const requestLine = (company, r, rep) => html`<li><a href="/portal/c/${company.id}/r/${r.id}"><b>${r.project_name}</b></a> ${requestBadge(r)}<span class="muted">Request ${r.number}, sent ${date(r.submitted_at)}${rep ? `, with ${rep}` : ''}${r.needed_by ? `, needed by ${date(r.needed_by)}` : ''}${orderOf(r)?.expected_on && !orderOf(r).delivered_on ? `, expected ${date(orderOf(r).expected_on)}` : ''}</span></li>`;
// newest first, one card per exact configuration
export function savedConfigs(projects) {
  const seen = new Map();
  for (const p of projects) for (const i of p.project_items) if (i.cfg) { const k = i.product_id + '|' + i.spec, had = seen.get(k); if (had) { had.qty += i.qty; if (!had.projects.some(x => x.id === p.id)) had.projects.push(p); } else seen.set(k, {...i, projects: [p]}); }
  return [...seen.values()];
}
const configCard = (company, i, cat) => { const p = cat.product(i.product_id), src = i.cfg.thumb || i.cfg.img || p.img; return html`<li>${src ? html`<img src="${src}" alt="" width="120" height="120" loading="lazy">` : html`<span class="noimg">No picture</span>`}<div><p class="maker">${p.maker}</p><h3>${lineTitle(cat, i)}</h3><p class="muted">${i.qty} in ${i.projects.length === 1 ? html`<a href="/portal/c/${company.id}/p/${i.projects[0].id}">${i.projects[0].name}</a>` : plural(i.projects.length, 'project')}</p>
<p class="line-acts">${i.cfg.link ? html`<a href="${i.cfg.link}">Open in configurator<span class="vh"> ${lineTitle(cat, i)}</span></a>` : ''}<a href="/products/${i.product_id}/index.html">Product page<span class="vh"> for ${p.name}</span></a></p></div></li>`; };

export const company = ({company, projects, requests, reps = new Map(), next, cat, extra = '', now}) => { const base = `/portal/c/${company.id}`, live = requests.filter(r => r.status !== 'closed'), latest = requests.filter(current).sort((a, b) => current(b).sent_at.localeCompare(current(a).sent_at))[0], configs = savedConfigs(projects).slice(0, 6), idle = projects.filter(p => !requests.some(r => r.project_id === p.id)), // the others are under requests or orders
     fresh = !projects.length && !requests.length;
  return html`<div class="head"><div><p class="eyebrow">${KIND[company.kind]}</p><h1>${company.name}</h1></div><p class="row">${howLink}${projects.length ? html`<a class="btn quiet" href="${base}/projects">${company.kind === 'dealer' ? 'Ask Cal for prices' : 'Request a quote'}</a>` : ''}<a class="btn ${company.kind !== 'client' || latest && unanswered(latest) ? 'quiet' : 'go'}" href="/products/index.html">Browse and configure</a>${company.kind === 'design' ? html`<a class="btn go" href="${base}/boards#new">New spec board</a>` : ''}${company.kind === 'dealer' ? html`<a class="btn go" href="${base}/quotes#new">New customer quote</a>` : ''}</p></div>${companyTabs(company, '')}${company.kind === 'design' ? html`<p class="lede">A spec board is what you present to your client, without prices. A project is what you send to Cal for a quote.</p>` : ''}
<div class="card callout" data-local-board hidden><p><b data-local-text></b> is only in this browser.</p><a class="btn" href="/portal/save">Save it to your dashboard</a></div>
${fresh && !next.length ? html`<section class="card start"><h2>Start your first project</h2><ol class="steps"><li><b>Configure.</b> Pick a product, choose its options and add it to your project board. <a href="/products/index.html">Browse products</a></li><li><b>Save.</b> Open the board and choose “Save to my dashboard”. Your colleagues can then open it too.</li><li><b>Ask once.</b> Send the project to Cal for a quote. The status and the proposal show up here.</li></ol></section>` : html`${nextList(next.filter(x => !x.news), {max: 4, none: live.length ? 'Nothing needs you right now. Your open requests are with Cal.' : 'Nothing needs you right now.'})}${next.some(x => x.news) ? nextList(next.filter(x => x.news), {title: 'Recent updates', id: 'news-h', max: 3}) : ''}`}
${extra}${latest || live.length ? html`<div class="split even">${latest ? proposalCard(company, latest, reps.get(latest.id)) : html`<section class="card"><h2>Latest proposal</h2><p class="muted">No proposal yet. ${live.length ? 'You will see it here as soon as your rep sends one.' : ''}</p></section>`}
<section class="card"><h2>Open requests</h2>${live.length ? html`<ul class="plain brief">${live.slice(0, 5).map(r => requestLine(company, r, reps.get(r.id)))}</ul>` : html`<p class="muted">No open request.</p>`}<p><a class="btn quiet small" href="${base}/projects">All projects and requests</a></p></section></div>` : ''}
${idle.length ? html`<section><h2>Not sent to Cal yet</h2><ul class="cards">${idle.slice(0, 3).map(p => { const r = requests.find(r => r.project_id === p.id); return html`<li class="card"><h3><a href="${base}/p/${p.id}">${p.name}</a></h3><p class="muted">${plural(p.project_items.length, 'line')}, saved ${when(p.updated_at)}</p><p>${r ? requestBadge(r) : badge('Not sent to Cal yet')}</p></li>`; })}</ul></section>` : ''}
${configs.length ? html`<section><h2>Saved configurations</h2><ul class="configs">${configs.map(i => configCard(company, i, cat))}</ul></section>` : ''}`; };

// ---------- the studio's and the dealer's own part ----------
export const designPart = ({company, asked, boards, specs}) => { const base = `/portal/c/${company.id}`, open = asked.filter(r => !['done', 'declined', 'cancelled'].includes(r.status)); return html`<div class="split even"><section class="card"><div class="head"><h2>Spec boards</h2><p class="row"><a class="btn quiet small" href="${base}/boards">All boards</a><a class="btn small" href="${base}/boards#new">New board</a></p></div>${boards.length ? html`<ul class="plain brief">${boards.slice(0, 4).map(b => html`<li><a href="${base}/boards/${b.id}"><b>${b.name}</b></a> <a class="btn quiet small" href="${base}/boards/${b.id}">Edit<span class="vh"> ${b.name}</span></a> <a class="btn quiet small" href="${base}/boards/${b.id}/present">Present<span class="vh"> ${b.name}</span></a><span class="muted">${plural(b.spec_lines.length, 'line')}${b.spec_lines.some(l => !l.spec) ? `, ${b.spec_lines.filter(l => !l.spec).length} without a model` : ''}, saved ${when(b.updated_at)}</span></li>`)}</ul>` : html`<p><a class="btn quiet" href="${base}/boards#new">Start a board</a></p>`}</section>
<section class="card"><div class="head"><h2>Samples and files</h2><a class="btn quiet small" href="${base}/requests">All requests</a></div>${open.length ? html`<ul class="plain brief">${open.slice(0, 4).map(r => html`<li><a href="${base}/requests/${r.id}"><b>${r.project_label || (r.kind === 'sample' ? 'Samples' : 'File request')}</b></a> ${badge({requested: 'Requested', in_progress: 'In progress', sent: 'On its way'}[r.status], {requested: 'wait', in_progress: 'go', sent: 'ready'}[r.status])}<span class="muted">${r.kind === 'sample' ? 'Samples' : 'File'} ${r.number}${r.needed_by ? `, needed by ${date(r.needed_by)}` : ''}${(r.design_request_items || []).length ? html`<br>${short(r.design_request_items.map(i => `${i.label}: ${i.what}`).join('; '), 90)}` : ''}</span></li>`)}</ul>` : html`<p class="muted">Nothing on order. ${plural(specs, 'configuration')} in your library.</p>`}<p><a class="btn quiet" href="${base}/requests/new">Request samples</a></p></section></div>`; };
export const dealerPart = ({company, quotes, rep}) => { const base = `/portal/c/${company.id}`, open = quotes.filter(q => q.outcome === 'open'); return html`<section class="card"><div class="head"><h2>Customer quotes</h2><a class="btn quiet small" href="${base}/quotes">All quotes</a></div>${open.length ? html`<div class="scroll" tabindex="0" role="region" aria-label="Open customer quotes"><table class="stacks"><thead><tr><th>Quote</th><th>Customer</th><th>Latest</th><th class="num">Amount</th><th>Valid until</th></tr></thead><tbody>${open.slice(0, 6).map(q => { const r = q.dealer_quote_revisions[0], t = totals(r.dealer_quote_lines, l => l.unit_sell); return html`<tr><td><a href="${base}/quotes/${q.id}"><b>${q.name}</b></a><br><span class="muted">${q.number}</span></td><td data-l="Customer">${q.customer_name || html`<span class="muted">Not set</span>`}</td><td data-l="Latest">${r.status === 'draft' ? badge(`Draft ${r.revision}`, 'wait') : badge(`Revision ${r.revision} issued`, 'ready')}</td><td class="num" data-l="${t.open ? 'Partial subtotal' : 'Customer total'}">${t.priced ? money(t.sum) : 'To be confirmed'}${t.priced && t.open ? html`<br><span class="muted">Partial subtotal, ${t.priced} of ${plural(r.dealer_quote_lines.length, 'line')} priced</span>` : ''}</td><td data-l="Valid until">${date(r.valid_until)}</td></tr>`; })}</tbody></table></div>` : html`<p class="muted">No open customer quote.</p>`}<p class="row"><a class="btn quiet" href="${base}/quotes#new">New customer quote</a><a class="btn quiet" href="${base}/prices">Authorized prices</a></p></section>`; };

// ---------- Cal team ----------
export const team = ({ctx, rows, next, counts, leads = ''}) => { const mine = rows.filter(r => r.opportunities.assigned_to === ctx.user.id && !['won', 'lost'].includes(r.opportunities.stage)); return html`<div class="head"><div><p class="eyebrow">CE Team</p><h1>Your day</h1></div>${howLink}</div>${staffTabs('')}
${counts[0][0] ? html`<p class="to-free row start"><a class="btn quiet" href="/portal/team/inbox">${counts[0][1].match(/\d+ late$/)?.[0] || `${counts[0][0]} to answer`}</a>${counts[1][0] ? html`<a class="btn quiet" href="/portal/team/inbox">${counts[1][0]} without a rep</a>` : ''}${next.some(x => x.free) ? html`<a class="btn quiet" href="#free-h">Open to take</a>` : ''}</p>` : ''}
<div class="split day"><div>${nextList(next.filter(x => !x.free), {title: 'Your next steps', max: 6, none: 'Nothing of yours is waiting.'})}</div>
<div class="side">${nextList(next.filter(x => x.free), {title: 'Open to take', max: 5, id: 'free-h', none: 'Everything has a rep.'})}</div></div>
<h2 class="vh">In numbers</h2><ul class="stats seven" aria-label="In numbers">${counts.map(([n, label, href]) => html`<li><a href="${href}"><b>${n}</b><span>${label}</span></a></li>`)}</ul>
${leads}
<h2>Your open requests</h2>${mine.length ? html`<div class="scroll" tabindex="0" role="region" aria-label="Your open requests"><table class="stacks"><thead><tr><th>Request</th><th>Company and project</th><th>Status</th><th>Needed by</th><th>Follow up</th></tr></thead><tbody>${mine.map(r => { return html`<tr><td><a href="/portal/team/r/${r.id}">${r.number}</a></td><td><b>${r.company_name}</b><br>${r.project_name}</td><td data-l="Status">${stageOf(r)}</td><td data-l="Needed by">${date(r.needed_by)}</td><td data-l="Follow up">${date(r.opportunities.follow_up_on)}</td></tr>`; })}</tbody></table></div>` : html`<p class="muted">Take a waiting request to start.</p>`}`; };
