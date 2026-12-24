// LinkedIn tools: links that open a search, and drafts to copy. LinkedIn does not allow automated activity, so the portal
// never signs in, reads or sends there. The rep searches, saves the right person by hand, and sends each message.
import {RULES, plain} from '../../leads/lib/score.mjs';
import {CAL_NAME, itemsFor, why} from './outreach.mjs';

export const NOTE_MAX = 200; // a free account's limit for the note on an invitation (linkedin.com/help/linkedin/answer/46662)
const quoted = s => `"${s.replace(/["“”]/g, '')}"`;
// "RMW Arch" and "Example Widgets Inc" are how a permit writes them; people write "RMW" and "Example Widgets"
export const known = f => f.replace(/(,?\s+(inc|llc|llp|lp|corp|corporation|co|company|arch)\.?)+$/i, '').replace(/\s*\([^)]*\)$/, '');
const search = words => 'https://www.linkedin.com/search/results/people/?' + new URLSearchParams({keywords: words});
export const personSearch = c => search(`${quoted(c.name)} ${quoted(known(c.firm))}`);

// each company on the lead, with the job titles worth looking for there
export function searches(l) {
  const t = RULES.titles, by = t[l.sector] || t.other, out = [];
  const add = (firm, role, why, titles) => { if (firm && !out.some(g => plain(known(g.firm)) === plain(known(firm)))) out.push({firm, role, why, titles: titles.map(title => ({title, url: search(`${quoted(known(firm))} ${quoted(title)}`)})), all: search(`${quoted(known(firm))} (${titles.map(quoted).join(' OR ')})`)}); };
  if (l.kind === 'designer') add(l.org, 'Architect', 'They specify furniture for clients.', by.specify);
  else if (l.kind === 'dealer') add(l.org, 'Dealer', 'They sell and install furniture.', t.dealer);
  else {
    add(l.org, 'Tenant', 'They choose or approve the furniture.', by.buy);
    const firms = role => (l.team || []).filter(x => x.role === role).map(x => (l.contacts || []).find(c => c.role === role && plain(x.firm).startsWith(plain(c.firm)))?.firm || x.firm);
    for (const f of firms('Architect')) add(f, 'Architect', 'They often specify the furniture.', by.specify);
    for (const f of firms('Contractor')) add(f, 'Contractor', 'They can tell you who is choosing it.', t.contractor);
    for (const f of firms('Building owner')) add(f, 'Building owner', 'They know who is moving in.', t.owner);
  }
  return out;
}
export const roleAt = (l, firm) => searches(l).find(g => plain(known(g.firm)) === plain(known(firm)))?.role || 'Other';
// any way of pasting a profile address becomes the plain one; anything else is refused
export function profile(s) {
  const m = String(s || '').trim().match(/^(?:https?:\/\/)?(?:[a-z]{2,3}\.)?linkedin\.com\/in\/([^/?#\s"<>]{1,200})/i);
  return m ? `https://www.linkedin.com/in/${m[1]}` : '';
}

export function messages(l, c, cat, sender) {
  const first = c.name.split(' ')[0], hello = `Hello ${first}, `, [seen, ask] = why(l, c), where = l.address || l.city, items = itemsFor(l, cat);
  const about = l.kind !== 'project' ? '' : c.role === 'Other' || c.role === 'Building owner' ? `I saw the work planned at ${where}. ` : c.role === 'Tenant' ? `I saw the news about ${where}. ` : `I saw ${c.firm} is on ${where}. `;
  const notes = [`${hello}${about}I represent 14 commercial furniture makers at ${CAL_NAME} in Cupertino and would like to connect.`, `${hello}I represent 14 commercial furniture makers at ${CAL_NAME} in Cupertino and would like to connect.`, `Hello, I represent 14 commercial furniture makers at ${CAL_NAME} in Cupertino and would like to connect.`];
  return {note: notes.find(n => n.length <= NOTE_MAX), items,
    message: `${hello}thank you for connecting.\n\n${seen} Three things that could suit it:\n${items.map(p => `- ${p.name} (${p.maker}): ${p.why}`).join('\n')}\n\n${ask} You are also welcome at our showroom in Cupertino.\n\n${sender}\n${CAL_NAME}`};
}
