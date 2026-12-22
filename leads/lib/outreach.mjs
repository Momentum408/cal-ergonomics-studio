// Writes drafts and decides when one may leave. Nothing in this folder can send: an approved email opens in the rep's own
// mailbox, where the rep presses Send. The rules here follow the FTC's CAN-SPAM guide, which covers business email too.
import {Refused, today} from './store.mjs';

export const FIRM = {name: 'Cal Ergonomics', address: '21730 Stevens Creek Blvd, Suite 103, Cupertino, CA 95014', site: 'cal-ergonomics.com'};
export const OPT_OUT = 'If you would rather not hear from me, reply “no thanks” and I will not write again.';
export const MAX_EMAILS = 3;
const GAP = [0, 5, 8]; // working days to wait before each email
const EMAIL = /^[^\s@<>"',;:()[\]\\]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const LINES = {
  office: 'task and conference seating from OM Seating, workstations and privacy booths from Sunline, and acoustic panels from MergeWorks',
  healthcare: 'seating from OM Seating, tables and carts from SurfaceWorks, and wayfinding signs from People Signs',
  lab: 'height-adjustable technical benches from Erfi, and task seating and stools from OM Seating',
  education: 'soft seating from Flexxform, training tables and lecterns from SurfaceWorks, and stacking chairs from OM Seating',
  government: 'panel workstations from Sunline, seating from OM Seating, and wayfinding signs from People Signs',
  hospitality: 'custom tables from StudioWise and commercial umbrellas from ShadowSpec',
  other: 'seating, tables, workstations, lighting and signs'
};
export const addWorkdays = (day, n) => { const d = new Date(day + 'T12:00:00Z'); while (n > 0) { d.setUTCDate(d.getUTCDate() + 1); if (d.getUTCDay() % 6) n--; } return d.toISOString().slice(0, 10); };
const domain = e => e.split('@')[1];
export const blockedBy = (data, email) => { const e = String(email || '').toLowerCase(); return e && data.blocked.find(b => b.value === e || b.value === domain(e)); };
export const sentCount = lead => lead.drafts.filter(d => d.status === 'sent').length;
const CLOSED = ['won', 'not-a-fit', 'do-not-contact'];
export const isClosed = lead => CLOSED.includes(lead.stage);

function write(lead, sender, n) {
  const hello = lead.contact.name ? `Hello ${lead.contact.name.split(' ')[0]},` : 'Hello,', place = lead.address || lead.city, lines = LINES[lead.sector];
  const sign = `\n\n${sender.name}\n${FIRM.name}${sender.phone ? `, ${sender.phone}` : ''}`;
  const org = lead.org || 'your team';
  if (n > 0) return {subject: `Re: ${lead.drafts.find(d => d.status === 'sent').subject.replace(/^Re: /, '')}`, body: n === 1
    ? `${hello}\n\nI wrote last week about furniture for ${lead.kind === 'project' ? place : 'your projects'}. If someone else looks after this, could you point me to them?${sign}`
    : `${hello}\n\nThis is my last note. If furniture for ${lead.kind === 'project' ? place : 'your projects'} comes up later, our Cupertino showroom is open on weekdays and you are welcome to visit.${sign}`};
  if (lead.kind === 'designer') return {subject: `Furniture lines for ${org}`, body: `${hello}\n\nCal Ergonomics represents 14 commercial furniture makers in Northern California. For work like yours, that includes ${lines}.\n\nWe can help with samples, CAD files and specifications. Would a short visit to your studio, or to our Cupertino showroom, be useful?${sign}`};
  if (lead.kind === 'dealer') return {subject: `Lines from Cal Ergonomics for ${org}`, body: `${hello}\n\nCal Ergonomics represents 14 commercial furniture makers in Northern California, including ${lines}.\n\nWe support dealers with product advice, budget pricing and manufacturer quotes. Could we take 20 minutes to see where our lines would help on your open projects?${sign}`};
  const why = lead.record ? `I saw the building permit for ${place}.` : `I read about ${org}’s plans for ${lead.address ? `${lead.address} in ${lead.city}` : lead.city}.`;
  return {subject: `Furniture for ${place}`, body: `${hello}\n\n${why} If furniture is not settled yet, we may be able to help.\n\nCal Ergonomics represents 14 commercial furniture makers and has a showroom in Cupertino. For a space like this, that includes ${lines}.\n\nWho is looking after furniture for the project?${sign}`};
}
// shown to the rep and added to every email, so nobody can edit it away
export const footer = () => `--\n${FIRM.name}, ${FIRM.address}\n${OPT_OUT}`;
export const fullText = d => `${d.body}\n\n${footer()}`;

export function makeDraft(data, lead, now = Date.now()) {
  if (isClosed(lead)) throw new Refused('This lead is closed.');
  if (['replied', 'meeting'].includes(lead.stage)) throw new Refused('They have answered, so carry on from your own mailbox.');
  if (lead.drafts.some(d => d.status !== 'sent')) throw new Refused('There is already a draft for this lead.');
  if (!data.sender.name || !data.sender.email) throw new Refused('Add your name and email under Settings first.');
  const n = sentCount(lead);
  if (n >= MAX_EMAILS) throw new Refused(`${MAX_EMAILS} emails have gone out without an answer. Stop here, or call.`);
  lead.drafts.push({n, status: 'draft', ...write(lead, data.sender, n), at: new Date(now).toISOString()});
}

// Every reason an email can't go yet. An empty list is the only way through, and it is checked again at each step.
export function blockers(data, lead, d, now = Date.now()) {
  const out = [], c = lead.contact, last = lead.drafts.filter(x => x.status === 'sent').at(-1);
  if (isClosed(lead)) out.push('This lead is closed.');
  if (['replied', 'meeting'].includes(lead.stage)) out.push('They have answered, so carry on from your own mailbox.');
  if (!lead.checked) out.push('Open the source and confirm that it says what this lead says.');
  if (!EMAIL.test(c.email)) out.push('Add the person’s work email.');
  else if (blockedBy(data, c.email)) out.push('This person or company asked not to be contacted.');
  if (c.email && !c.source) out.push('Say where the email address came from.');
  if (!data.sender.name || !EMAIL.test(data.sender.email)) out.push('Add your name and email under Settings.');
  if (!d.subject.trim() || !d.body.trim()) out.push('The email needs a subject and some words.');
  if (/\[[^\]]*\]|\{\{|TODO|XXX/.test(d.subject + d.body)) out.push('Fill in the part still marked as a gap.');
  if (last) { const due = addWorkdays(today(Date.parse(last.sentAt)), GAP[d.n]); if (today(now) < due) out.push(`Wait until ${due} before writing again.`); }
  return out;
}
const pending = lead => { const d = lead.drafts.find(d => d.status !== 'sent'); if (!d) throw new Refused('There is no draft to change.'); return d; };
export function editDraft(lead, subject, body) {
  const d = pending(lead); d.subject = String(subject).replace(/\s+/g, ' ').trim().slice(0, 150); d.body = String(body).replace(/\r\n/g, '\n').trim().slice(0, 5000); d.status = 'draft'; delete d.approved;
}
export function approve(data, lead, by, now = Date.now()) {
  const d = pending(lead), why = blockers(data, lead, d, now);
  if (!by.trim()) throw new Refused('Say who is approving.');
  if (why.length) throw new Refused(why.join(' '));
  d.status = 'approved'; d.approved = {by: by.trim(), at: new Date(now).toISOString(), to: lead.contact.email};
}
// Opens the approved words in Gmail for the rep to send. Refused if anything changed after the approval.
export function composeLink(data, lead, now = Date.now()) {
  const d = pending(lead);
  if (d.status !== 'approved' || d.approved.to !== lead.contact.email) throw new Refused('Approve the email first.');
  const why = blockers(data, lead, d, now); if (why.length) throw new Refused(why.join(' '));
  return 'https://mail.google.com/mail/?' + new URLSearchParams({view: 'cm', fs: '1', authuser: data.sender.email, to: lead.contact.email, su: d.subject, body: fullText(d)});
}
export function markSent(data, lead, now = Date.now()) {
  composeLink(data, lead, now);
  const d = pending(lead); d.status = 'sent'; d.sentAt = new Date(now).toISOString(); lead.stage = 'contacted';
  lead.followUpOn = d.n + 1 < MAX_EMAILS ? addWorkdays(today(now), GAP[d.n + 1]) : addWorkdays(today(now), 10);
}
export function block(data, value, reason, now = Date.now()) {
  const v = String(value).trim().toLowerCase().replace(/^@/, '');
  if (!EMAIL.test(v) && !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(v)) throw new Refused('Enter an email address, or a company’s web domain.');
  if (!data.blocked.some(b => b.value === v)) data.blocked.push({value: v, reason: String(reason || '').slice(0, 200), at: new Date(now).toISOString()});
  for (const l of data.leads) if (l.contact.email && blockedBy(data, l.contact.email) && l.stage !== 'won') {
    l.stage = 'do-not-contact'; l.followUpOn = ''; l.drafts = l.drafts.filter(d => d.status === 'sent');
    l.log.push({at: new Date(now).toISOString(), text: 'Asked not to be contacted'});
  }
}
