// Connected mailboxes: which record an email belongs to, and reading new mail. The rules are plain and careful: an email is
// filed by itself only when an address, an order number or the conversation leaves no doubt. Anything else is a suggestion
// that its owner answers. Reading happens with the owner's own access while they use the dashboard, never by itself at night.
import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'node:crypto';
import {MailError} from './mailbox-providers.mjs';

// The assistant (priorities, sensitivity, drafted replies) is off, and there is nothing behind this switch yet: it needs the
// Claude API, whose cost Artur has not approved, and a wider permission, because today the text of an email is never read.
export const ASSISTANT = false;

const FREE = new Set(['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'msn.com', 'yahoo.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com', 'proton.me', 'protonmail.com', 'comcast.net', 'att.net', 'sbcglobal.net']);
const PRIVATE = /\b(commissions?|margins?|net cost|dealer cost|rebates?|salary|payroll|medical leave|diagnos[ei]s|attorney|lawsuit|confidential|personal matter|resignation|performance review|benefits enrollment)\b/i; // not “private” or “medical” alone: Cal furnishes private offices and medical centers
const NOISE = /^(no-?reply|do-?not-?reply|donotreply|newsletters?|news|marketing|notifications?|mailer-daemon|postmaster|bounces?|calendar-notification)\b|[.+_-](no-?reply|bounces?)@/i;
const domainOf = a => a.slice(a.lastIndexOf('@') + 1), addresses = t => (String(t || '').toLowerCase().match(/[^\s@<>(),;:"']+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/g) || []);
const plain = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const allowed = (list, address) => list.some(a => a === address || !a.includes('@') && a === domainOf(address));

// Everything of Cal's this rep can open that an email could belong to.
export function book({requests = [], deals = [], accounts = [], leads = []}) {
  const x = (kind, r, label, emails, more) => ({kind, id: r.id, label, emails: [...new Set(emails)], ...more});
  return [...requests.map(r => x('request', r, `Request ${r.number}, ${r.project_name}`, addresses(r.requester_email), {number: +r.number, name: plain(r.project_name), open: r.status !== 'closed', refs: [r.orders].flat().filter(Boolean).map(o => plain(o.reference))})),
    ...deals.filter(d => d.stage !== 'moved').map(d => x('deal', d, `Project ${d.number}, ${d.name}`, addresses(d.contact), {number: +d.number, name: plain(d.name), open: !['won', 'lost'].includes(d.stage)})),
    ...accounts.filter(a => !a.archived_at).map(a => x('account', a, a.name, addresses(a.email), {name: plain(a.name), open: true})),
    ...leads.map(l => x('lead', l, `Lead: ${l.org || l.address || 'no name'}`, (l.contacts || []).flatMap(c => addresses(c.email)), {name: plain(l.org || l.address), open: true}))];
}
// {to, why} when it is certain; otherwise the likely places, best first
export function match({address, subject}, places) {
  const s = ` ${plain(subject)} `, domain = domainOf(address), sure = (to, why) => ({to, why, maybe: []});
  const known = places.filter(p => p.emails.includes(address)), near = FREE.has(domain) ? [] : places.filter(p => !known.includes(p) && p.emails.some(e => domainOf(e) === domain));
  const order = places.filter(p => p.refs?.some(r => r.length >= 5 && r.replace(/\D/g, '').length >= 4 && s.includes(` ${r} `)));
  if (order.length === 1) return sure(order[0], 'The subject has this order’s number.');
  const m = /\b(request|quote|proposal|order|rfq|project|inquiry)\s*(?:number|no\.?|#)?\s*#?(\d{4,9})\b/i.exec(subject), numbered = m ? places.filter(p => p.number === +m[2] && p.kind === (/project|inquiry/i.test(m[1]) ? 'deal' : 'request')) : [];
  if (numbered.length === 1 && [...known, ...near].some(p => p === numbered[0])) return sure(numbered[0], 'The subject has its number, and the address is known there.');
  const work = known.filter(p => ['request', 'deal'].includes(p.kind)), named = work.filter(p => p.name.length >= 6 && s.includes(` ${p.name} `)), open = work.filter(p => p.open), firm = known.filter(p => p.kind === 'account'), leads = known.filter(p => p.kind === 'lead');
  if (!numbered.length) {
    if (named.length === 1) return sure(named[0], 'The subject names the project, and the address is known there.');
    if (!named.length && firm.length === 1) return sure(firm[0], 'This is the firm’s contact.');
    if (!named.length && !firm.length && open.length === 1) return sure(open[0], 'This address has one open project.');
    if (!firm.length && !work.length && leads.length === 1) return sure(leads[0], 'This is the lead’s published contact.');
  }
  const said = places.filter(p => !known.includes(p) && !near.includes(p) && p.kind !== 'lead' && p.open && p.name.length >= 8 && s.includes(` ${p.name} `));
  return {to: null, why: '', maybe: [...new Set([...numbered, ...named, ...open, ...firm, ...work, ...near.filter(p => p.open), ...said, ...leads])].slice(0, 4)};
}
// One email as it will be kept, or null: mail inside Cal, newsletters and the owner's own notes are left where they are.
export function sort(mail, {address, places}) {
  const own = domainOf(address), inside = a => a === address || !FREE.has(own) && domainOf(a) === own;
  const who = mail.sent ? mail.to.find(p => !inside(p.address)) : mail.from && !inside(mail.from.address) ? mail.from : null;
  if (!who) return null;
  const subject = String(mail.subject || '').replace(/\s+/g, ' ').trim().slice(0, 300), secret = PRIVATE.test(subject), found = match({address: who.address, subject}, places);
  if (!mail.sent && !found.to && (mail.bulk || NOISE.test(who.address))) return null;
  return {id: mail.id, thread: mail.thread, message_id: mail.message_id, sent: mail.sent, name: who.name, address: who.address, subject, at: mail.at, link: mail.link, private: secret, ...(found.to && !secret && {kind: found.to.kind, to: found.to.id, why: found.why})};
}

// The key to a mailbox is only ever stored sealed, for one person and one provider; the database can't open it.
export function sealer(secret) {
  const key = createHash('sha256').update('cal-mailbox-key:' + secret).digest(), aad = (user, provider) => Buffer.from(`${user}|${provider}`);
  return {
    seal(value, user, provider) { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv).setAAD(aad(user, provider)), body = Buffer.concat([c.update(value, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url'); },
    open(sealed, user, provider) { try { const b = Buffer.from(sealed, 'base64url'), d = createDecipheriv('aes-256-gcm', key, b.subarray(0, 12)).setAAD(aad(user, provider)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'); } catch { throw new MailError('reconnect'); } },
  };
}

export const EVERY = 300; // seconds between two looks while someone is working in the dashboard
export function mailReader({api, sources, seal, now = Date.now}) {
  const looked = new Map(), running = new Map(), get = (ctx, path) => api.get(ctx.token, path);
  const places = async ctx => { const [requests, deals, accounts, leads] = await Promise.all([get(ctx, `quote_requests?select=id,number,project_name,requester_email,status,orders(reference),opportunities!inner(assigned_to)&opportunities.or=(assigned_to.is.null,assigned_to.eq.${ctx.user.id})`),
    get(ctx, `deals?or=(owner_id.is.null,owner_id.eq.${ctx.user.id})&select=id,number,name,contact,stage`), get(ctx, `accounts?or=(owner_id.is.null,owner_id.eq.${ctx.user.id})&archived_at=is.null&select=id,name,email`), get(ctx, 'leads?select=id,org:lead->>org,address:lead->>address,contacts:lead->contacts')]); return book({requests, deals, accounts, leads}); };
  async function look(ctx, wait) {
    const b = await api.rpc(ctx.token, 'start_mail_read', {p_wait: wait}); if (!b) return null;
    const source = sources[b.provider], at = {p_connected: b.connected_at};
    try {
      if (!source) throw new MailError('unreachable', b.provider + ' is not set up here');
      const held = seal.open(b.sealed, ctx.user.id, b.provider), {access, refresh} = await source.renew(held);
      if (refresh !== held) await api.rpc(ctx.token, 'save_mailbox_key', {...at, p_sealed: seal.seal(refresh, ctx.user.id, b.provider)});
      const [{mails, capped}, list, waiting] = await Promise.all([source.read(access, Date.parse(b.read_to), b.address), places(ctx), get(ctx, `emails?owner_id=eq.${ctx.user.id}&state=eq.unfiled&settled=is.false&select=*&limit=500`)]);
      const rows = new Map(mails.map(m => [m.id, sort(m, {address: b.address, places: list})]).filter(([, r]) => r));
      // a client or firm added since may explain an email that was left over
      for (const e of waiting) { const f = match(e, list); if (f.to && !rows.has(e.provider_id)) rows.set(e.provider_id, {id: e.provider_id, thread: e.thread, sent: e.sent, address: e.address, at: e.at, private: false, kind: f.to.kind, to: f.to.id, why: f.why}); }
      const all = [...rows.values()], newest = mails.reduce((t, m) => m.at > t ? m.at : t, b.read_to); let added = 0;
      for (let i = 0; i < all.length || !i; i += 500) added += await api.rpc(ctx.token, 'save_mail', {...at, p_rows: all.slice(i, i + 500), p_read_to: i + 500 >= all.length ? newest : b.read_to, p_capped: capped}); // "read up to" moves only once everything is kept
      return added;
    } catch (e) {
      console.error('mailbox not read:', e.kind || e.status || '', e.detail || e.message); // no address, subject or key
      await api.rpc(ctx.token, 'mail_problem', {...at, p_problem: ['reconnect', 'blocked'].includes(e.kind) ? e.kind : 'unreachable'}).catch(() => {});
      return null;
    }
  }
  const run = (ctx, wait) => { const id = ctx.user.id; if (!running.has(id)) running.set(id, look(ctx, wait).catch(e => { console.error('mailbox not read:', e.message); return null; }).finally(() => running.delete(id))); return running.get(id); };
  return {places, busy: id => running.has(id), now: ctx => run(ctx, 15),
    // behind the page: never waits, never fails it
    behind(ctx) { if (!Object.keys(sources).length || !ctx.staff.includes('rep') || now() - (looked.get(ctx.user.id) ?? -Infinity) < EVERY * 1000) return null; if (looked.size > 5000) looked.clear(); looked.set(ctx.user.id, now()); return run(ctx, EVERY); }};
}
