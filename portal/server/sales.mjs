// The sales tools' arithmetic: one pipeline, one inbox, check-ins, the week and commission. Pure functions with their own
// tests. A number is only counted when a rep entered it or a proposal carries it; anything else is shown as missing.
import {awaitsNew, decisionOf, linesOf, orderOf, today} from './home.mjs';
import {totals} from './html.mjs';

const DAY = 864e5, ZONE = {timeZone: 'America/Los_Angeles'};
export const STAGES = {new: 'New', talking: 'Talking', specified: 'Specified', quoted: 'Quoted', approved: 'Approved'};
export const ENDED = {won: 'Won', lost: 'Lost', moved: 'Moved to a request'};
export const SOURCES = {phone: 'Phone', email: 'Email', walkin: 'Showroom visit', referral: 'Referral', lead: 'Lead', account: 'Designer or dealer', website: 'Website form', board: 'Saved project board', other: 'Other'};
export const HOW = {call: 'Call', email: 'Email', visit: 'Visit', meeting: 'Meeting', note: 'Note to myself'};
export const ACCOUNT = {design: 'Architect / Designer', dealer: 'Dealer', client: 'Client'};
const current = r => r.proposals.find(p => p.status === 'sent');
const netOf = (r, p) => totals(linesOf(r, p), l => p.proposal_items.find(x => x.request_item_id === l.id)?.unit_net);
const sum = (list, f) => Math.round(list.reduce((s, x) => s + (f(x) || 0) * 100, 0)) / 100;
export const dayAfter = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
const dayOf = at => at ? at.length === 10 ? at : today(Date.parse(at)) : null;

// ---------- one pipeline ----------
// A website request and a project a rep logged are one kind of thing here.
export function pipeline({requests = [], deals = [], rules, now = Date.now()}) {
  const day = today(now), finish = i => {
    const open = i.stage in STAGES, missing = [];
    if (open) {
      if (i.value == null) missing.push('value');
      if (!i.close && i.stage !== 'approved') missing.push('decision date'); // the client has decided
      if (!i.nextOn && i.stage !== 'approved') missing.push('next step');
    }
    const late = open && !!i.nextOn && i.nextOn < day, chance = open ? i.chance ?? rules[`chance_${i.stage}`] : i.stage === 'won' ? 100 : 0;
    return {...i, open, chance, missing, late, weighted: open && i.value != null ? Math.round(i.value * chance) / 100 : 0};
  };
  return [...requests.map(r => {
    const o = r.opportunities, p = current(r), t = p && netOf(r, p), d = decisionOf(r), done = ['won', 'lost'].includes(o.stage), order = orderOf(r);
    // a proposal's own total says what it is worth, unless some of its lines still have no price
    const proposed = t?.priced && !(t.open && o.value_estimate != null) ? t.sum : null, value = proposed ?? (o.value_estimate == null ? null : +o.value_estimate);
    return finish({id: r.id, kind: 'request', number: r.number, name: r.project_name, company: r.company_name, owner: o.assigned_to, stage: done ? o.stage : d?.decision === 'approved' ? 'approved' : {new: 'new', assigned: 'talking', proposal: 'quoted'}[o.stage],
      value, valueFrom: value == null ? '' : proposed != null ? t.open ? `Proposed, ${t.open} without a price` : 'Proposed' : 'Rep’s estimate', chance: o.chance, ownChance: o.chance != null, close: o.expected_close, nextStep: o.follow_up_note || (o.follow_up_on ? 'Follow up' : d?.decision === 'changes' || awaitsNew(r) ? 'Revise the proposal' : !p && !done ? 'Prepare a proposal' : d?.decision === 'approved' ? order ? order.delivered_on ? 'Close it as won' : 'Follow the delivery' : 'Place the order' : ''), nextOn: o.follow_up_on,
      ordered: !!order && !done, created: r.submitted_at, closedAt: done ? o.closed_at : null});
  }), ...deals.filter(d => d.stage !== 'moved').map(d => finish({id: d.id, kind: 'deal', number: d.number, name: d.name, company: d.company_name, owner: d.owner_id, stage: d.stage, value: d.value == null ? null : +d.value, valueFrom: d.value == null ? '' : 'Rep’s estimate', chance: d.chance, ownChance: d.chance != null, close: d.expected_close, nextStep: d.next_step, nextOn: d.next_on, created: d.created_at, closedAt: ['won', 'lost'].includes(d.stage) ? d.stage_at : null, account: d.account_id}))]
    .sort((a, b) => String(a.nextOn || '9').localeCompare(String(b.nextOn || '9')) || (b.value || 0) - (a.value || 0));
}
export function forecast(items, now = Date.now()) {
  // an ordered project is sold, not a guess: it is counted on its own, never in the estimate
  const live = items.filter(i => i.open), done = live.filter(i => i.ordered), open = live.filter(i => !i.ordered), day = today(now), months = [];
  for (let i = 0, [y, m] = day.split('-').map(Number); i < 6; i++, m++) { if (m > 12) { m = 1; y++; } months.push(`${y}-${String(m).padStart(2, '0')}`); }
  const put = (key, label, list) => ({key, label, n: list.length, value: sum(list, i => i.value), weighted: sum(list, i => i.weighted), noValue: list.filter(i => i.value == null).length});
  return {n: open.length, value: sum(open, i => i.value), weighted: sum(open, i => i.weighted), noValue: open.filter(i => i.value == null).length, undated: open.filter(i => !i.close).length, ordered: {n: done.length, value: sum(done, i => i.value)},
    stages: Object.entries(STAGES).map(([k, label]) => put(k, label, open.filter(i => i.stage === k))),
    months: [put('late', 'Decision date has passed', open.filter(i => i.close && i.close < day)), ...months.map(m => put(m, new Date(m + '-15T12:00:00Z').toLocaleDateString('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'}), open.filter(i => i.close >= day && i.close.startsWith(m)))),
      put('later', 'Later', open.filter(i => i.close && i.close.slice(0, 7) > months.at(-1))), put('none', 'No decision date', open.filter(i => !i.close))].filter(m => m.n || months.slice(0, 3).includes(m.key))};
}

// ---------- one inbox ----------
// Working days are Monday to Friday in Cupertino. Holidays are not known here.
export function replyBy(at, days) {
  let t = Date.parse(at);
  for (let left = days; left > 0;) { t += DAY; if (!['Sat', 'Sun'].includes(new Date(t).toLocaleDateString('en-US', {weekday: 'short', ...ZONE}))) left--; }
  return new Date(t).toISOString();
}
export const firstReply = r => [r.request_updates.find(u => u.from_staff)?.created_at, ...r.proposals.map(p => p.sent_at), ...(r.emails || []).filter(e => e.sent && Date.parse(e.at) >= Date.parse(r.submitted_at)).map(e => e.at)].filter(Boolean).sort()[0] || null;
export function inbox({requests = [], deals = [], design = [], service = [], dealerQuotes = [], companies = new Map(), rules, now = Date.now()}) {
  const out = [], add = (at, x) => { const due = replyBy(at, rules.reply_days), left = Date.parse(due) - now; out.push({at, due, state: left < 0 ? 'late' : today(Date.parse(due)) === today(now) ? 'today' : 'later', ...x}); };
  for (const r of requests) if (!['won', 'lost'].includes(r.opportunities.stage) && !firstReply(r)) add(r.submitted_at, {what: `Request ${r.number}`, title: r.project_name, from: r.company_name, how: 'Website', owner: r.opportunities.assigned_to, href: `/portal/team/r/${r.id}`, take: `/portal/team/r/${r.id}/claim`});
  for (const d of deals) if (['new', 'talking', 'specified', 'quoted'].includes(d.stage) && !d.replied_at) add(d.created_at, {what: `${d.source === 'board' ? 'Saved board' : 'Inquiry'} ${d.number}`, title: d.name, from: d.company_name || d.contact, how: SOURCES[d.source], owner: d.owner_id, href: `/portal/team/pipeline/${d.id}`, take: `/portal/team/pipeline/${d.id}/take`});
  for (const r of design) if (['requested', 'in_progress'].includes(r.status) && !r.design_request_events.some(e => e.from_staff)) add(r.created_at, {what: `${r.kind === 'sample' ? 'Samples' : 'File request'} ${r.number}`, title: r.project_label || (r.kind === 'sample' ? 'Samples' : 'A CAD or Revit file'), from: r.company_name, how: 'Website', owner: r.design_request_work.assigned_to, href: `/portal/team/samples/${r.id}`});
  for (const s of service) if (['requested', 'in_progress'].includes(s.status) && !s.service_events.some(e => e.from_staff)) add(s.created_at, {what: `${s.kind === 'loan' ? 'Demo loan' : 'Service claim'} ${s.number}`, title: s.label || s.product_name || '', from: s.company_name, how: 'Website', owner: s.service_work.assigned_to, unsafe: s.unsafe, href: `/portal/team/service/${s.id}`});
  for (const q of dealerQuotes) if (q.waiting && q.outcome === 'open' && q.shared_at) add(q.shared_at, {what: `Dealer quote ${q.number}`, title: 'Prices or an answer for a dealer', from: companies.get(q.company_id) || 'Dealer', how: 'Website', owner: 'me', href: `/portal/team/dealer-quotes/${q.id}`});
  return out.sort((a, b) => !!b.unsafe - !!a.unsafe || a.due.localeCompare(b.due));
}

// ---------- check-ins ----------
export const checkState = (a, now = Date.now()) => !a.next_on ? 'none' : a.next_on < today(now) ? 'late' : a.next_on === today(now) ? 'today' : a.next_on <= dayAfter(today(now), 7) ? 'week' : 'later';

// ---------- the week, Monday to Sunday ----------
export function weekOf(day) { const d = new Date(Date.parse(day)), back = (d.getUTCDay() + 6) % 7; return dayAfter(day, -back); }
export function scoreboard({requests, deals, log, accounts, rules, names, week, now = Date.now()}) {
  const end = dayAfter(week, 6), within = at => { const d = dayOf(at); return !!d && d >= week && d <= end; }, items = pipeline({requests, deals, rules, now}), ids = new Set([...names.keys()]);
  const measure = mine => {
    const R = requests.filter(r => mine(r.opportunities.assigned_to)), D = deals.filter(d => mine(d.owner_id)), I = items.filter(i => mine(i.owner)), open = I.filter(i => i.open), L = log.filter(l => mine(l.author_id) && within(l.created_at) && !['note', 'change'].includes(l.how));
    const came = [...R.map(r => [r.submitted_at, firstReply(r)]), ...D.filter(d => !['lead', 'account'].includes(d.source)).map(d => [d.created_at, d.replied_at])].filter(([at]) => within(at)).map(([at, reply]) => ({reply, due: replyBy(at, rules.reply_days)}));
    const judged = came.filter(c => c.reply || Date.parse(c.due) < now), won = I.filter(i => i.stage === 'won' && within(i.closedAt)), quotes = R.flatMap(r => r.proposals.filter(p => within(p.sent_at)));
    return {came: came.length, added: D.filter(d => within(d.created_at) && ['lead', 'account'].includes(d.source)).length, quotes: quotes.length + D.filter(d => within(d.quoted_at)).length, onTime: judged.filter(c => c.reply && c.reply <= c.due).length, judged: judged.length,
      checkins: L.filter(l => l.account_id).length, contacts: L.filter(l => l.deal_id).length, won: won.length, wonValue: sum(won, i => i.value), wonNoValue: won.filter(i => i.value == null).length, lost: I.filter(i => i.stage === 'lost' && within(i.closedAt)).length,
      open: open.length, value: sum(open.filter(i => !i.ordered), i => i.value), weighted: sum(open.filter(i => !i.ordered), i => i.weighted), stuck: open.filter(i => i.missing.length || i.late).length, late: accounts.filter(a => mine(a.owner_id) && !a.archived_at && checkState(a, now) === 'late').length};
  };
  return {week, end, all: measure(() => true), reps: [...ids].map(id => ({id, name: names.get(id), ...measure(o => o === id)})).sort((a, b) => a.name.localeCompare(b.name)), stuck: items.filter(i => i.open && (i.missing.length || i.late))};
}

// ---------- commission ----------
// Expected is the maker's rate on the approved net price, line by line, at the rate that counted on the day of the order.
export const rateFor = (rates, maker, day) => rates.filter(r => r.maker === maker && r.effective_from <= day).sort((a, b) => b.effective_from.localeCompare(a.effective_from))[0];
export function commission({lines, rates, payments, cat, now = Date.now()}) {
  const day = today(now), by = new Map();
  for (const l of lines) {
    const maker = cat.product(l.product_id).maker, key = l.request_id + '|' + maker, row = by.get(key) || {key, request_id: l.request_id, number: l.number, reference: l.reference, placed: l.placed_on, delivered: l.delivered_on, maker, cents: 0, unpriced: 0};
    if (l.unit_net == null) row.unpriced++; else row.cents += Math.round(l.unit_net * 100) * l.qty;
    by.set(key, row);
  }
  const rows = [...by.values()].map(({cents, ...r}) => {
    const rate = rateFor(rates, r.maker, r.placed), mine = payments.filter(p => p.request_id === r.request_id && p.maker === r.maker), paid = sum(mine.filter(p => !p.voided_at), p => +p.amount), expected = rate ? Math.round(cents * rate.percent / 100) / 100 : null;
    const due = rate?.pays_after_days != null && r.delivered ? dayAfter(r.delivered, rate.pays_after_days) : null, owed = expected == null ? null : Math.max(0, Math.round((expected - paid) * 100) / 100);
    return {...r, net: cents / 100, percent: rate ? +rate.percent : null, expected, paid, owed, over: expected != null && paid > expected + .005 ? Math.round((paid - expected) * 100) / 100 : 0, due, payments: mine, state: !rate ? 'norate' : owed === 0 ? 'paid' : due && due < day ? 'late' : paid > 0 ? 'part' : r.delivered ? 'waiting' : 'undelivered'};
  }).sort((a, b) => ['late', 'norate', 'part', 'waiting', 'undelivered', 'paid'].indexOf(a.state) - ['late', 'norate', 'part', 'waiting', 'undelivered', 'paid'].indexOf(b.state) || a.placed.localeCompare(b.placed));
  const add = list => ({orders: list.length, net: sum(list, r => r.net), expected: sum(list, r => r.expected), paid: sum(list, r => r.paid), owed: sum(list, r => r.owed), late: sum(list.filter(r => r.state === 'late'), r => r.owed), noRate: list.filter(r => r.state === 'norate').length,
    // delivered and not paid, but nobody said when this maker pays, so it can't be called overdue
    noTerms: list.filter(r => r.delivered && r.owed > 0 && !r.due).length, noRateNet: sum(list.filter(r => r.state === 'norate'), r => r.net)});
  return {rows, total: add(rows), makers: [...Map.groupBy(rows, r => r.maker)].map(([maker, list]) => ({maker, ...add(list)})).sort((a, b) => b.late - a.late || b.owed - a.owed || a.maker.localeCompare(b.maker))};
}

// ---------- on the rep's home page ----------
// The same list the other tools feed. More than two of a kind become one line, so routine work never buries a client.
export function salesNext({me, deals, accounts, rules, now = Date.now()}) {
  const out = [], day = today(now), add = (tone, title, why, href, at, free) => out.push({tone, title, why, href, at, ...(free && {free})}), short = s => s.length > 110 ? s.slice(0, 110) + '…' : s, bare = [], due = accounts.filter(a => a.owner_id === me && !a.archived_at && (!a.next_on || a.next_on <= day));
  for (const d of deals.filter(d => d.stage in STAGES)) {
    const href = `/portal/team/pipeline/${d.id}`, late = !d.replied_at && Date.parse(replyBy(d.created_at, rules.reply_days)) < now, who = d.company_name || d.contact;
    // a saved board has asked nothing yet, so it is a person to reach out to
    if (d.source === 'board' && !d.replied_at && (!d.owner_id || d.owner_id === me)) add(late ? 0 : 1, `Reach out to ${short(d.contact.split(', ')[0] || who)}`, `${d.company_name ? `${short(d.company_name)}. ` : ''}Saved the board “${short(d.name)}” and hasn’t asked for a quote.${late ? ' This is late.' : ''}`, href, d.created_at, !d.owner_id);
    else if (!d.owner_id) add(late ? 0 : 1, `Take inquiry ${d.number}`, `${short(d.name)}${who ? `, ${short(who)}` : ''}. ${SOURCES[d.source]}.`, href, d.created_at, true);
    else if (d.owner_id !== me) continue;
    else if (!d.replied_at) add(late ? 0 : 1, `Answer inquiry ${d.number}`, `${short(d.name)}${who ? `, ${short(who)}` : ''}. ${late ? 'The reply is late.' : 'Log the call or email once you have replied.'}`, href, d.created_at);
    else if (d.next_on && d.next_on <= day) add(d.next_on < day ? 0 : 1, short(d.next_step), `Next step for “${short(d.name)}”, ${d.next_on < day ? 'planned earlier and now late' : 'planned for today'}.`, href, d.next_on);
    else if (!d.next_on) bare.push(d);
  }
  if (bare.length > 2) add(2, `Set a next step for ${bare.length} projects`, 'A project without a date is easy to forget.', '/portal/team/pipeline?show=fix', '');
  else for (const d of bare) add(2, `Set a next step for “${short(d.name)}”`, 'A project without a date is easy to forget.', `/portal/team/pipeline/${d.id}`, d.created_at);
  if (due.length > 2) add(1, `Check in with ${due.length} firms`, `${short(due.map(a => a.name).join(', '))}.`, '/portal/team/checkins', '');
  else for (const a of due) add(1, `Check in with ${a.name}`, `${ACCOUNT[a.kind]}${a.contact ? `, ${a.contact}` : ''}.`, `/portal/team/checkins/${a.id}`, a.next_on);
  return out;
}
