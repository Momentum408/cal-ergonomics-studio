// What to do today. Same shape as the dashboard's to-do list in portal/server/home.mjs (tone, title, why, href, at), so these
// lines can join a rep's day there later.
import {score} from './score.mjs';
import {blockedBy, blockers, isClosed, sentCount, MAX_EMAILS} from './outreach.mjs';
import {today} from './store.mjs';
const NOW = 0, SOON = 1, LATER = 2;
export const nameOf = l => l.org || l.address;
export function leadNext(data, now = Date.now()) {
  const out = [], day = today(now);
  for (const l of data.leads) {
    if (isClosed(l)) continue;
    const who = nameOf(l), href = `/lead/${l.id}`, d = l.drafts.find(d => d.status !== 'sent'), s = score(l, now);
    const act = (tone, title, why, at = l.signalDate) => out.push({tone, title, why, href, at, points: s?.total ?? 0});
    if (blockedBy(data, l.contact.email)) continue;
    if (l.stage === 'replied') act(NOW, `Answer ${who}`, 'They replied. Book a call or a showroom visit.', '');
    else if (l.stage === 'meeting') { if (!l.followUpOn || l.followUpOn <= day) act(SOON, `Record how the meeting with ${who} went`, 'Mark it won, or not a fit.'); }
    else if (d?.status === 'approved') act(NOW, `Send the email to ${who}`, `Approved by ${d.approved.by}. It opens in your mailbox.`, d.approved.at);
    else if (d) act(SOON, `Finish the email to ${who}`, blockers(data, l, d, now)[0] || 'Read it, then approve it.', d.at);
    else if (l.stage === 'contacted') { if (l.followUpOn && l.followUpOn <= day) act(NOW, sentCount(l) < MAX_EMAILS ? `Follow up with ${who}` : `Call ${who} or close the lead`, `${sentCount(l)} sent, no answer recorded.`, l.followUpOn); }
    else if (!l.checked) { if (!s || s.band !== 'Weak') act(s?.band === 'Strong' ? SOON : LATER, `Check the source for ${who}`, l.what); }
    else if (!l.contact.email) act(s?.band === 'Strong' ? SOON : LATER, `Find the right person at ${who}`, l.what);
    else act(SOON, `Write to ${l.contact.name || who}`, l.what);
  }
  return out.sort((a, b) => a.tone - b.tone || b.points - a.points || String(a.at).localeCompare(String(b.at)));
}
