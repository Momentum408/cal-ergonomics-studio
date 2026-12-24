// A made-up Google and Microsoft on this machine: sign-in pages, keys and two mailboxes. Nothing real is contacted.
//   node portal/test/fake-mail.mjs     then add CAL_MAIL_TEST=http://127.0.0.1:4815 and made-up keys to portal/.env.local
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';

export function fakeMail({pageSize = 50} = {}) {
  const codes = new Map(), keys = new Map(), access = new Map(), calls = [], boxes = new Map(); let n = 0; // boxes: address -> [{id, thread, from, to, subject, at, sent, bulk}]
  const state = {boxes, calls, keys, next: 'you@example.test', deny: '', partial: false};
  const json = (res, body, status = 200) => res.writeHead(status, {'content-type': 'application/json'}).end(JSON.stringify(body));
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://fake'), q = k => url.searchParams.get(k) || ''; let body = ''; for await (const c of req) body += c; const f = Object.fromEntries(new URLSearchParams(body));
    calls.push({method: req.method, path: url.pathname, query: Object.fromEntries(url.searchParams), form: f, auth: req.headers.authorization});
    if (/\/(auth|authorize)$/.test(url.pathname)) { const back = new URL(q('redirect_uri')); back.searchParams.set('state', q('state'));
      if (state.deny) for (const [k, v] of Object.entries({error: 'access_denied', ...(state.deny !== 'user' && {error_description: state.deny})})) back.searchParams.set(k, v); else { const code = 'code-' + ++n; codes.set(code, {challenge: q('code_challenge'), address: state.next, scope: q('scope')}); back.searchParams.set('code', code); }
      return res.writeHead(302, {location: String(back)}).end(); }
    if (url.pathname.endsWith('/token')) {
      const ms = url.pathname.includes('/oauth2/v2.0/'), give = (address, scope, old) => { const a = 'access-' + ++n, r = old && !ms ? old : 'refresh-' + n + '-'.repeat(40); if (old && ms) keys.delete(old); access.set(a, address); keys.set(r, address); return json(res, {access_token: a, expires_in: 3600, scope, ...((!old || ms) && {refresh_token: r})}); };
      if (f.grant_type === 'authorization_code') { const c = codes.get(f.code); codes.delete(f.code); if (!c || createHash('sha256').update(f.code_verifier).digest('base64url') !== c.challenge) return json(res, {error: 'invalid_grant'}, 400); return give(c.address, state.partial ? 'openid email' : c.scope); }
      return keys.has(f.refresh_token) ? give(keys.get(f.refresh_token), f.scope || '', f.refresh_token) : json(res, {error: 'invalid_grant'}, 400);
    }
    if (url.pathname === '/revoke') { keys.delete(f.token); return json(res, {}); }
    const address = access.get((req.headers.authorization || '').slice(7)), box = [...boxes.get(address) || []].sort((a, b) => b.at.localeCompare(a.at)); if (!address) return json(res, {error: {code: 401}}, 401);
    if (url.pathname.endsWith('/profile')) return json(res, {emailAddress: address});
    if (url.pathname.endsWith('/v1.0/me')) return json(res, {mail: address});
    const one = /\/messages\/([\w-]+)$/.exec(url.pathname), quote = p => p.map(x => x.name ? `"${x.name}" <${x.address}>` : x.address).join(', ');
    if (one) { const m = box.find(x => x.id === one[1]); return m ? json(res, {id: m.id, threadId: m.thread, internalDate: String(Date.parse(m.at)), labelIds: [m.sent ? 'SENT' : 'INBOX'], payload: {headers: [['From', quote([m.from])], ['To', quote(m.to)], ['Subject', m.subject], ['Message-ID', m.message_id || `<${m.id}@fake>`], ...(m.bulk ? [['List-Unsubscribe', '<x>']] : [])].map(([name, value]) => ({name, value}))}}) : json(res, {error: {code: 404}}, 404); }
    if (url.pathname.endsWith('/gmail/v1/users/me/messages')) { if (q('q')) return json(res, {error: {code: 403, message: 'Metadata scope does not support q'}}, 403); const list = box.filter(m => m.sent === (q('labelIds') === 'SENT')), at = +q('pageToken') || 0; return json(res, {messages: list.slice(at, at + pageSize).map(m => ({id: m.id, threadId: m.thread})), ...(list.length > at + pageSize && {nextPageToken: String(at + pageSize)})}); }
    const folder = /mailFolders\/(inbox|sentitems)\/messages$/.exec(url.pathname), who = p => ({emailAddress: {name: p.name || p.address, address: p.address}});
    if (folder) { const since = /ge (.+)$/.exec(q('$filter'))[1], list = box.filter(m => m.sent === (folder[1] === 'sentitems') && m.at >= since), at = +q('$skip') || 0, next = new URL(url); next.searchParams.set('$skip', at + pageSize);
      return json(res, {value: list.slice(at, at + pageSize).map(m => ({id: m.id, conversationId: m.thread, internetMessageId: m.message_id || `<${m.id}@fake>`, receivedDateTime: m.at, from: who(m.from), toRecipients: m.to.map(who), ccRecipients: [], subject: m.subject, webLink: 'https://outlook.office365.com/owa/?ItemID=' + m.id, isDraft: false})), ...(list.length > at + pageSize && {'@odata.nextLink': `http://${req.headers.host}${next.pathname}${next.search}`})}); }
    json(res, {error: {code: 404}}, 404);
  });
  return {...state, state, listen: (port = 0) => new Promise(done => server.listen(port, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`))), close: () => { server.closeAllConnections(); return new Promise(done => server.close(done)); }};
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log('Made-up mail service: ' + await fakeMail().listen(4815));
