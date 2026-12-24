// Google and Microsoft, the only two places a mailbox is read from. Sign-in happens on their own page, so no password ever
// comes here. The permission asked for is the smallest there is: who, when and the subject. Neither lets us read the text of
// an email, open an attachment, send, change or delete anything.
import {HttpError} from './backend.mjs';

export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/gmail.metadata', MICROSOFT_SCOPE = 'https://graph.microsoft.com/Mail.ReadBasic';
export const NAMES = {google: 'Google', microsoft: 'Microsoft'};
export const MOST = 300; // emails read from one folder in one look
const OVERLAP = 10 * 60000; // an email can arrive a little after its own time

// reconnect: the permission has ended. blocked: the company does not allow it. unreachable: try again later.
export class MailError extends HttpError { constructor(kind, detail = '') { super(502, 'The mailbox could not be read.'); this.kind = kind; this.detail = detail; } }
const ask = async (url, o = {}) => {
  let res, data;
  try { res = await fetch(url, {redirect: 'error', signal: AbortSignal.timeout(15000), ...o}); const t = await res.text(); data = t ? JSON.parse(t) : {}; } catch { throw new MailError('unreachable'); }
  if (res.ok) return data;
  const code = typeof data.error === 'string' ? data.error : data.error?.code || data.error?.status || '', detail = `${res.status} ${code}`.slice(0, 80); // never the answer itself: it can hold an address
  throw new MailError(code === 'invalid_grant' || res.status === 401 ? 'reconnect' : res.status === 403 && !/rate|quota/i.test(JSON.stringify(data.error?.errors || data.error?.message || '')) ? 'blocked' : 'unreachable', detail);
};
const form = body => ({method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams(body)});
const bearer = (token, more) => ({headers: {authorization: `Bearer ${token}`, ...more}});

// "Dana Cole" <dana@x.example>, sam@y.example
export function people(header) {
  return (String(header || '').slice(0, 20000).match(/(?:"(?:[^"\\]|\\.)*"|[^,"])+/g) || []).map(p => { const m = /<\s*([^<>\s]+@[^<>\s]+)\s*>/.exec(p), address = (m ? m[1] : p.trim()).toLowerCase(); return {address, name: m ? p.slice(0, m.index).replace(/\\(.)/g, '$1').replace(/^[\s"']+|[\s"']+$/g, '') : ''}; }).filter(p => /^[^@\s]+@[^@\s]+$/.test(p.address) && p.address.length <= 254);
}
const inTurns = async (list, n, run) => { const out = []; for (let i = 0; i < list.length; i += n) out.push(...await Promise.all(list.slice(i, i + n).map(run))); return out; };

function google({id, secret}, base) {
  const auth = base || 'https://accounts.google.com', token = (base || 'https://oauth2.googleapis.com') + '/token', api = (base || 'https://gmail.googleapis.com') + '/gmail/v1/users/me';
  const giveBack = refresh => ask((base || 'https://oauth2.googleapis.com') + '/revoke', form({token: refresh}));
  const one = async (t, m) => {
    const q = new URLSearchParams({format: 'metadata'}); for (const h of ['From', 'To', 'Cc', 'Subject', 'Message-ID', 'List-Unsubscribe']) q.append('metadataHeaders', h);
    const d = await ask(`${api}/messages/${m.id}?${q}`, bearer(t)), h = k => d.payload?.headers?.find(x => x.name.toLowerCase() === k)?.value || '', labels = d.labelIds || [];
    return {id: d.id, thread: d.threadId, message_id: h('message-id'), at: new Date(+d.internalDate).toISOString(), sent: labels.includes('SENT'), from: people(h('from'))[0], to: [...people(h('to')), ...people(h('cc'))], subject: h('subject'), bulk: !!h('list-unsubscribe') || labels.some(l => /^CATEGORY_(PROMOTIONS|SOCIAL|FORUMS)$/.test(l)), draft: labels.includes('DRAFT')};
  };
  return {
    signIn: ({state, challenge, back, hint}) => `${auth}/o/oauth2/v2/auth?` + new URLSearchParams({client_id: id, redirect_uri: back, response_type: 'code', scope: `openid email ${GOOGLE_SCOPE}`, access_type: 'offline', prompt: 'consent select_account', state, code_challenge: challenge, code_challenge_method: 'S256', ...(hint && {hd: hint})}),
    async open({code, verifier, back}) {
      const t = await ask(token, form({client_id: id, client_secret: secret, code, code_verifier: verifier, redirect_uri: back, grant_type: 'authorization_code'}));
      if (!t.refresh_token || !String(t.scope).split(' ').includes(GOOGLE_SCOPE)) { // Google lets a person untick one permission
        if (t.refresh_token) await giveBack(t.refresh_token).catch(() => {});
        throw new MailError('declined');
      }
      return {refresh: t.refresh_token, address: String((await ask(`${api}/profile`, bearer(t.access_token))).emailAddress || '').toLowerCase()};
    },
    renew: async refresh => ({access: (await ask(token, form({client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token'}))).access_token, refresh}),
    // Newest first, folder by folder, until an email older than the last look. This permission cannot search by date.
    async read(access, since, address) {
      const mails = [], from = since - OVERLAP; let capped = false;
      for (const label of ['INBOX', 'SENT']) {
        let page = '', n = 0, done = false;
        while (!done) {
          const list = await ask(`${api}/messages?` + new URLSearchParams({labelIds: label, maxResults: '50', ...(page && {pageToken: page})}), bearer(access)), got = await inTurns(list.messages || [], 10, m => one(access, m).catch(e => { if (e.detail?.startsWith('404')) return null; throw e; })); // deleted meanwhile
          const fresh = got.filter(m => m && Date.parse(m.at) >= from); mails.push(...fresh.filter(m => !m.draft)); n += fresh.length; page = list.nextPageToken || '';
          done = !page || fresh.length < got.filter(Boolean).length; if (!done && n >= MOST) capped = done = true;
        }
      }
      return {capped, mails: mails.map(m => ({...m, link: `https://mail.google.com/mail/?authuser=${encodeURIComponent(address)}#all/${m.thread}`}))};
    },
    revoke: giveBack,
  };
}

function microsoft({id, secret, tenant}, base) {
  const login = `${base || 'https://login.microsoftonline.com'}/${tenant}/oauth2/v2.0`, graph = base || 'https://graph.microsoft.com', scope = `openid offline_access https://graph.microsoft.com/User.Read ${MICROSOFT_SCOPE}`;
  const who = r => r?.emailAddress?.address?.includes('@') ? [{address: r.emailAddress.address.toLowerCase(), name: r.emailAddress.name === r.emailAddress.address ? '' : r.emailAddress.name || ''}] : [];
  return {
    signIn: ({state, challenge, back}) => `${login}/authorize?` + new URLSearchParams({client_id: id, redirect_uri: back, response_type: 'code', response_mode: 'query', scope, prompt: 'select_account', state, code_challenge: challenge, code_challenge_method: 'S256'}),
    async open({code, verifier, back}) {
      const t = await ask(`${login}/token`, form({client_id: id, client_secret: secret, code, code_verifier: verifier, redirect_uri: back, grant_type: 'authorization_code', scope}));
      if (!t.refresh_token) throw new MailError('declined');
      const me = await ask(`${graph}/v1.0/me?$select=mail,userPrincipalName`, bearer(t.access_token));
      return {refresh: t.refresh_token, address: String(me.mail || me.userPrincipalName || '').toLowerCase()};
    },
    async renew(refresh) { const t = await ask(`${login}/token`, form({client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token', scope})); return {access: t.access_token, refresh: t.refresh_token || refresh}; },
    async read(access, since) {
      const mails = [], from = new Date(since - OVERLAP).toISOString(); let capped = false;
      for (const folder of ['inbox', 'sentitems']) {
        let n = 0, url = `${graph}/v1.0/me/mailFolders/${folder}/messages?` + new URLSearchParams({$select: 'id,conversationId,internetMessageId,receivedDateTime,from,toRecipients,ccRecipients,subject,webLink,isDraft', $filter: `receivedDateTime ge ${from}`, $orderby: 'receivedDateTime desc', $top: '100'});
        while (url) {
          if (new URL(url).origin !== new URL(graph).origin) throw new MailError('unreachable', 'next page elsewhere'); // the key goes to Microsoft and nowhere else
          const page = await ask(url, bearer(access, {prefer: 'IdType="ImmutableId"'})); n += page.value.length;
          mails.push(...page.value.filter(m => !m.isDraft).map(m => ({id: m.id, thread: m.conversationId || m.id, message_id: m.internetMessageId || '', at: m.receivedDateTime, sent: folder === 'sentitems', from: who(m.from)[0], to: [...m.toRecipients || [], ...m.ccRecipients || []].flatMap(who), subject: m.subject || '', bulk: false, link: /^https:\/\/outlook\.(office|office365|live)\.com\//.test(m.webLink) && m.webLink.length <= 1200 ? m.webLink : ''})));
          url = page['@odata.nextLink']; if (url && n >= MOST) { capped = true; break; }
        }
      }
      return {mails, capped};
    },
    revoke: null, // Microsoft has no way to give one app's key back; the person can remove the app in their own account
  };
}
// `test` is the made-up mail service the tests start, and only a local set-up can name one
export const providers = mail => ({...(mail.google && {google: google(mail.google, mail.test)}), ...(mail.microsoft && {microsoft: microsoft(mail.microsoft, mail.test)})});
