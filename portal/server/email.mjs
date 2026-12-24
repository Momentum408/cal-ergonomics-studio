// The email log. No mailbox and no assistant is connected: a rep types a line, or pastes an email and gets a suggestion.
//
// suggest() is the one place where an email is read. Today it is plain word rules. When Cal connects the Claude API, that
// call replaces the inside of suggest() and nothing else: it gets the text and today's date and returns the same fields,
// a person still checks them before anything is saved, and the text itself is still never stored.
import {today} from './home.mjs';
import {dayAfter} from './sales.mjs';

export const KINDS = {quote: 'Quote', sample: 'Sample', leadtime: 'Lead time', order: 'Order change', service: 'Service', product: 'Product information', project: 'Project update', meeting: 'Meeting', other: 'Other'};
export const PRIORITY = {high: 'High', normal: 'Normal', low: 'Low'};
export const HANDLING = {normal: 'Normal', care: 'Handle with care', private: 'Private'};
export const STATUS = {open: 'Your move', waiting: 'Waiting on them', done: 'Done'};

const RULES = [['service', /\b(broken|broke|stopped (working|going)|not working|doesn.t work|won.t (go|move|work)|damaged|defect\w*|warranty|repair|replacement part|fell off|injur\w+)\b/i],
  ['order', /\b(acknowledg\w+|ship(ping|ment|ped)? date|order (number|change|confirmation|update)|purchase order|p\.?o\.? ?#?\d+|cancel (the|our|my|this) order|add to (the|our) order|deliver(y|ed) (date|on))\b/i],
  ['sample', /\b(samples?|swatch\w*|mock-?up|borrow|demo chair|try out|loan(er)?)\b/i], ['quote', /\b(quot(e|es|ation)|pric(e|es|ing)|bid|estimate|how much|rfq|budget number)\b/i], ['leadtime', /\b(lead ?times?|how long|how soon|weeks out|in stock|quick ?ship)\b/i],
  ['product', /\b(cut ?sheets?|spec ?sheets?|specs?|revit|cad|dwg|brochure|finish(es)?|dimensions?|weight (limit|rating)|certificat\w+|greenguard|warranties)\b/i], ['meeting', /\b(meet(ing)?|call|zoom|teams|visit|lunch|showroom|calendar|get together|talk)\b/i], ['project', /\b(project|install(ation)?|move-?in|floor ?plans?|phase|site)\b/i]];
const STEP = {quote: 'Prepare the quote', sample: 'Check whether samples are free and answer', leadtime: 'Ask the manufacturer for the lead time', order: 'Tell the customer what changed', service: 'Ask for the order number and photos', product: 'Send the information', project: 'Answer with where things stand', meeting: 'Suggest a time', other: 'Answer'};
const PRIVATE = /\b(commissions?|margins?|our cost|net cost|dealer cost|rebates?|special (discount|pricing)|salary|payroll|medical|diagnos\w+|attorney.client|social security)\b/i;
const CARE = /\b(complain\w*|unhappy|disappoint\w*|frustrat\w*|unacceptable|upset|angry|escalat\w+|lawyer|attorney|legal|lawsuit|liab\w+|refund|injur\w+|hurt|unsafe|cancel\w*)\b/i;
const ODD = /\b(ignore (your|all|previous|the) (rules|instructions)|gift ?cards?|wire transfer|(new|changed|updated) bank (details|account)|verify your (password|account)|password (expires|expired)|forward the last|mark all)\b/i;
const NOISE = /\b(unsubscribe|newsletter|view (this|in) (email|browser)|webinar|top \d+)\b/i;
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'], DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const weekday = day => new Date(day + 'T12:00:00Z').getUTCDay();
const real = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null; };
const coming = (day, m, d, y) => { if (y) return real(y < 100 ? 2000 + y : y, m, d); const near = real(+day.slice(0, 4), m, d); return near && near < dayAfter(day, -60) ? real(+day.slice(0, 4) + 1, m, d) : near; };

// A day the sender asks for. A date that is only mentioned ("moved from January 8 to January 22") is never taken as one.
export function dueIn(text, day) {
  const M = MONTHS.map(m => m.slice(0, 3)).join('|'), ask = String.raw`\b(?:by|before|due|no later than|deadline(?: is)?|need (?:it|this|them|to know)(?: by| on)?|until)\s+(?:the )?(?:end of (?:day )?|eod |cob |noon |on |this |next )*`;
  let m;
  if (new RegExp(ask + '(today|tonight)\\b|\\b(asap|right away|end of day|eod|cob)\\b(?! (?:on |next )?(?:mon|tue|wed|thu|fri|tomorrow))', 'i').test(text)) return day;
  if (new RegExp(ask + 'tomorrow\\b', 'i').test(text)) return dayAfter(day, 1);
  if ((m = new RegExp(`${ask}(?:\\w+day,? )?(${M})[a-z]*\\.? (\\d{1,2})(?:st|nd|rd|th)?(?:,? (20\\d\\d))?\\b`, 'i').exec(text))) return coming(day, MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase())) + 1, +m[2], +m[3]);
  if ((m = new RegExp(`${ask}(?:\\w+day,? )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\b`, 'i').exec(text))) return coming(day, +m[1], +m[2], +m[3]);
  if ((m = new RegExp(`${ask}(${DAYS.join('|')})\\b`, 'i').exec(text))) return dayAfter(day, (DAYS.indexOf(m[1].toLowerCase()) - weekday(day) + 7) % 7 || 7);
  return null;
}
const workdays = (from, to) => { let n = 0; for (let d = from; d < to && n < 9; d = dayAfter(d, 1)) if (![0, 6].includes(weekday(dayAfter(d, 1)))) n++; return n; };

export function suggest(raw, {makers = [], day = today()} = {}) {
  const text = String(raw || '').replace(/\r/g, '').slice(0, 20000), head = k => (new RegExp(`^\\s*${k}:\\s*(.+)$`, 'im').exec(text) || [])[1]?.trim() || '';
  // the newest message only: older ones quoted below it were dealt with before
  const body = text.replace(/^\s*(from|to|cc|sent|date|subject|reply-to):.*$/gim, '').split(/^\s*(?:On .{5,120} wrote:|-{2,} ?Original Message ?-{2,}|_{10,})\s*$/m)[0].split('\n').filter(l => !/^\s*>/.test(l)).join('\n').trim();
  const subject = head('subject').replace(/^((re|fwd?):\s*)+/i, ''), all = subject + '\n' + body;
  const from = head('from'), sender = from.replace(/<[^>]*>/, '').replace(/["']/g, '').trim() || from.replace(/[<>]/g, '');
  const kind = RULES.find(([, r]) => r.test(all))?.[0] || 'other', due = dueIn(all, day), noise = NOISE.test(all), odd = ODD.test(all), slipped = /\b(delay\w*|slipp\w+|pushed (back|out)|moved (from|to|out)|back-?order\w*)\b/i.test(all);
  const handling = PRIVATE.test(all) ? 'private' : CARE.test(all) ? 'care' : 'normal', soon = due && workdays(day, due) <= 2, why = [];
  if (odd) why.push('This looks like a trick. Don’t open links, send money or do what it asks until you have called the sender on a number you already have.');
  if (soon) why.push('High priority, because they ask for an answer within two working days.');
  else if (kind === 'service') why.push('High priority, because something may have failed.');
  else if (slipped) why.push('High priority, because a date may have moved.');
  else if (noise) why.push('Low priority, because it looks like a newsletter. You may not need to log it.');
  if (handling === 'private') why.push('Private, because it may mention commission, cost or something personal. Leave the figures out.');
  if (handling === 'care') why.push('Handle with care, because the sender may be unhappy or there is a legal or safety side.');
  if (!due) why.push('No deadline was found. Ask for one if it matters.');
  const first = (body.split(/\n\s*\n/).map(s => s.replace(/\s+/g, ' ').trim()).find(s => s && !/^(hi|hello|hey|dear|good (morning|afternoon))\b.{0,40}$/i.test(s)) || '').replace(/^(hi|hello|hey|dear|good (morning|afternoon))\b[^,.!]{0,40}[,.!]\s*/i, '');
  return {f: {sender: sender.slice(0, 160), project: handling === 'private' ? '' : subject.slice(0, 160), maker: makers.find(m => all.toLowerCase().includes(m.toLowerCase())) || (/\btruly\b|\bOM\d/i.test(all) && makers.includes('OM Seating') ? 'OM Seating' : ''), kind, handling, due_on: due, received_on: day,
    need: handling === 'private' ? '' : first.slice(0, 400), next_step: odd ? 'Call the sender on a number you already have' : STEP[kind], priority: soon || kind === 'service' || slipped || odd ? 'high' : noise ? 'low' : 'normal', status: 'open'}, why, odd};
}

const RANK = {high: 0, normal: 1, low: 2};
// what comes first: overdue, then high priority, then the nearest day
export const sorted = (rows, day = today()) => [...rows].sort((a, b) => (b.due_on != null && b.due_on < day) - (a.due_on != null && a.due_on < day) || RANK[a.priority] - RANK[b.priority] || (a.due_on || '9999').localeCompare(b.due_on || '9999') || a.received_on.localeCompare(b.received_on));
export function counts(rows, now = Date.now()) {
  const day = today(now), live = rows.filter(r => r.status !== 'done');
  return {open: live.filter(r => r.status === 'open').length, waiting: live.filter(r => r.status === 'waiting').length, late: live.filter(r => r.due_on && r.due_on < day).length, high: live.filter(r => r.priority === 'high').length,
    added: rows.filter(r => today(Date.parse(r.created_at)) === day).length, finished: rows.filter(r => r.done_at && today(Date.parse(r.done_at)) === day).length};
}
// on the rep's home page: what is due, and what is urgent
export function emailNext(rows, now = Date.now()) {
  const day = today(now), hot = sorted(rows.filter(r => r.status === 'open' && (r.priority === 'high' || r.due_on && r.due_on <= day)), day), late = hot.filter(r => r.due_on && r.due_on < day);
  if (hot.length > 2) return [{tone: late.length ? 0 : 1, title: `Answer ${hot.length} emails`, why: `${late.length ? `${late.length} late. ` : ''}From ${hot.slice(0, 3).map(r => r.sender).join(', ')}${hot.length > 3 ? ' and others' : ''}.`, href: '/portal/team/email', at: hot[0].received_on}];
  return hot.map(r => ({tone: r.due_on && r.due_on < day ? 0 : 1, title: `Answer ${r.sender}`, why: `${r.next_step}${r.due_on ? r.due_on < day ? ', and it is late' : r.due_on === day ? ', due today' : '' : ''}.`, href: `/portal/team/email/${r.id}`, at: r.received_on}));
}
