// Talks to the local stack the way an outsider could: straight at the auth and data APIs with a person's
// own token, skipping the portal server. The seed and the isolation tests use it.
import {createHmac} from 'node:crypto';
import {loadConfig} from '../server/config.mjs';

export const cfg = loadConfig();
const json = async res => { const t = await res.text(); try { return t ? JSON.parse(t) : null; } catch { return t; } };

export async function auth(path, {token, method = 'POST', body} = {}) {
  const res = await fetch(cfg.authURL + path, {method, headers: {'content-type': 'application/json', ...(token && {authorization: `Bearer ${token}`})}, body: body && JSON.stringify(body)});
  return {status: res.status, body: await json(res)};
}
export async function rpc(token, fn, args = {}) {
  const res = await fetch(`${cfg.restURL}/rpc/${fn}`, {method: 'POST', headers: {'content-type': 'application/json', ...(token && {authorization: `Bearer ${token}`})}, body: JSON.stringify(args)});
  return {status: res.status, body: await json(res)};
}
export async function rest(token, path, {method = 'GET', body} = {}) {
  const res = await fetch(`${cfg.restURL}/${path}`, {method, headers: {'content-type': 'application/json', prefer: 'return=representation', ...(token && {authorization: `Bearer ${token}`})}, body: body && JSON.stringify(body)});
  return {status: res.status, body: await json(res)};
}
export async function must(promise) {
  const r = await promise;
  if (r.status >= 300) throw new Error(`Unexpected ${r.status}: ${JSON.stringify(r.body)}`);
  return r.body;
}

// The newest message to an address in the local test inbox, and the link inside it.
export async function mailLink(email, after = 0) {
  for (let i = 0; i < 40; i++) {
    const found = await (await fetch(`${cfg.inboxURL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json();
    const hit = (found.messages || []).find(m => Date.parse(m.Created) >= after);
    if (hit) {
      const msg = await (await fetch(`${cfg.inboxURL}/api/v1/message/${hit.ID}`)).json();
      const link = msg.HTML.match(/href="([^"]+)"/)[1].replace(/&amp;/g, '&');
      return {subject: msg.Subject, link, url: new URL(link)};
    }
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('No mail arrived for ' + email);
}

export function totp(secret, at = Date.now()) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secret.replace(/=+$/, '')].map(c => abc.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', key).update(msg).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}

// A confirmed person, created through the real sign-up and confirmation email.
export async function createPerson({email, password, name}) {
  await must(auth('/signup', {body: {email, password}}));
  const {url} = await mailLink(email);
  const s = await must(auth('/verify', {body: {type: url.searchParams.get('type'), token_hash: url.searchParams.get('token_hash')}}));
  await must(rpc(s.access_token, 'complete_profile', {p_full_name: name}));
  return {id: s.user.id, email, password, name, token: s.access_token, refresh: s.refresh_token};
}
// Adds an authenticator app to a person and returns them with a two-step (aal2) session.
export async function enrolMfa(person) {
  const f = await must(auth('/factors', {token: person.token, body: {factor_type: 'totp', friendly_name: 'Authenticator'}}));
  return {...await stepUp(person, f.id, f.totp.secret), factorId: f.id, secret: f.totp.secret};
}
export async function stepUp(person, factorId, secret) {
  const ch = await must(auth(`/factors/${factorId}/challenge`, {token: person.token, body: {}}));
  const s = await must(auth(`/factors/${factorId}/verify`, {token: person.token, body: {challenge_id: ch.id, code: totp(secret)}}));
  return {...person, token: s.access_token, refresh: s.refresh_token};
}
export const signIn = (email, password) => must(auth('/token?grant_type=password', {body: {email, password}}));

// Puts the local product record back to what products.mjs loaded: test products go, and so do the test catalogs.
export const resetProducts = (sql, ids) => sql(`with gone as (delete from portal.product_versions where change <> 'import' and product_id in (${ids.map(i => `'${i}'`).join(',')}) returning product_id) select count(*) from gone;
  delete from portal.products p where p.id in (${ids.map(i => `'${i}'`).join(',')}) and not exists (select 1 from portal.product_versions v where v.product_id = p.id);
  update portal.products p set data = v.data, status = v.status, edited = v.edited, version = v.version from portal.product_versions v where v.product_id = p.id and v.change = 'import' and p.id in (${ids.map(i => `'${i}'`).join(',')})`);
