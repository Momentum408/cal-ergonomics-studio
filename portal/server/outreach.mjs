// First drafts a rep edits and sends themselves. Nothing here sends, dials or records anything.
import {RULES} from '../../leads/lib/score.mjs';

export const CAL_NAME = 'Cal Ergonomics';
const CAL = CAL_NAME + '\n21730 Stevens Creek Blvd, Suite 103, Cupertino, CA 95014\n(408) 253-0985 · cal-ergonomics.com';
const KIND = {office: 'office', healthcare: 'healthcare', lab: 'lab', education: 'school', government: 'public building', hospitality: 'hospitality', other: ''};
// three items: up to two for rooms the project itself mentions, the rest by type of space
export function itemsFor(l, cat) {
  const named = RULES.items_when.filter(([words]) => new RegExp(words, 'i').test(l.what || '')).slice(0, 2).map(([, ...i]) => i);
  const picks = [...named, ...RULES.items[l.sector].filter(([id]) => !named.some(([n]) => n === id))].slice(0, 3);
  return picks.filter(([id]) => cat.offered(id)).map(([id, why]) => { const p = cat.product(id); return {id, why, name: p.name, maker: p.maker, img: p.img, page: cat.details(id).page}; });
}

// A person without a published line or inbox is reached through their company's own.
export function reach(l, i) {
  const c = l.contacts?.[i]; if (!c) return null;
  const office = k => c[k] || l.contacts.find(o => o.firm === c.firm && !o.name && o[k])?.[k] || '';
  return {...c, phone: office('phone'), email: office('email'), viaPhone: !c.phone && !!c.name, viaEmail: !c.email && !!c.name};
}

const first = c => c.name ? c.name.split(' ')[0] : '';
const project = l => `the ${[KIND[l.sector], 'project'].filter(Boolean).join(' ')} at ${[l.address, l.city].filter(Boolean).join(', ') || l.org}`;
const list = items => items.map(p => `${p.name} from ${p.maker}`).join(', ').replace(/, ([^,]*)$/, ' and $1');
const who = 'Cal Ergonomics, a commercial furniture rep firm in Cupertino. We represent 14 makers of seating, workstations, tables, acoustics and signs';
export function why(l, c) {
  if (l.kind !== 'project') return ['I would like to introduce our lines for your Bay Area projects.', 'Could we show you the lines at your office or our showroom?'];
  const seen = l.record ? 'the public permit record' : 'the news', p = project(l);
  if (c.role === 'Architect') return [`I saw in ${seen} that ${c.firm} is on ${p}.`, 'If furniture is still open, could I send spec sheets or bring samples to your team?'];
  if (c.role === 'Contractor' || c.role === 'Engineer') return [`I saw in ${seen} that ${c.firm} is on ${p}.`, 'Do you know who is choosing the furniture, and could you point me to them?'];
  if (c.role === 'Other') return [`I saw in ${seen} that work is planned for ${p}.`, 'Do you know who is choosing the furniture, and is it still open?'];
  if (c.role === 'Building owner') return [`I saw in ${seen} that work is planned at your building, ${p}.`, 'Is furniture part of the work, and who is choosing it?'];
  return [`I saw in ${seen} that ${c.firm} has ${p}.`, 'Who is choosing the furniture, and is it still open?'];
}

export function email(l, c, cat, sender) {
  const items = itemsFor(l, cat), [seen, ask] = why(l, c);
  return {to: c.email, subject: l.kind === 'project' ? `Furniture for ${l.address || l.org}` : 'Furniture lines for your Bay Area projects',
    body: `Hello${first(c) ? ' ' + first(c) : ''},

${seen} I am with ${who}.

Three things that could suit it:
${items.map(p => `- ${p.name} (${p.maker}): ${p.why}`).join('\n')}

${ask} You are also welcome at our showroom in Cupertino.

Thank you,
${sender}
${CAL}

If you would rather not hear from me about this, reply and I will not write again.`};
}

export function call(l, c, cat, sender) {
  const items = itemsFor(l, cat), [seen, ask] = why(l, c);
  return {
    opening: `${c.name ? `Hello, may I speak with ${c.name}?` : 'Hello, may I speak with whoever handles furniture on your projects?'} This is ${sender} from Cal Ergonomics in Cupertino.`,
    reason: `${seen} We represent 14 commercial furniture makers.`,
    pitch: `For a space like this I would start with ${list(items)}.`, ask,
    voicemail: `Hello${first(c) ? ' ' + first(c) : ''}, this is ${sender} from Cal Ergonomics, calling about furniture for ${l.kind === 'project' ? l.address || l.org : 'your Bay Area projects'}. We are at 408 253 0985. Thank you.`, items,
  };
}
