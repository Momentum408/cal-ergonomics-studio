// The browser only ever holds one sealed, HttpOnly cookie. Tokens never reach page scripts or browser storage.
import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'node:crypto';

export const COOKIE = 'cal_portal_session';
// Says nothing but "this browser has been signed in", so public pages wait for identity before drawing. Guests never get it.
export const HINT = 'cal_portal_hint';
const MAX_AGE = 12 * 3600;

export function sessions(cfg) {
  const key = createHash('sha256').update('cal-portal-cookie:' + cfg.cookieKey).digest();
  const secure = cfg.origin.startsWith('https:') ? '; Secure' : '';
  const attrs = `; Path=/portal; HttpOnly; SameSite=Lax${secure}`;
  const hintAttrs = `; Path=/; HttpOnly; SameSite=Lax${secure}`;
  return {
    seal(data) {
      const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key, iv);
      const body = Buffer.concat([c.update(JSON.stringify({...data, sealed: Date.now()}), 'utf8'), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
    },
    open(value) {
      try {
        const raw = Buffer.from(value, 'base64url'), d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
        d.setAuthTag(raw.subarray(12, 28));
        const data = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8'));
        return Date.now() - data.sealed < MAX_AGE * 1000 ? data : null;
      } catch { return null; }
    },
    read(req) {
      const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([\\w-]+)`));
      return m ? this.open(m[1]) : null;
    },
    set(data) { return [`${COOKIE}=${this.seal(data)}; Max-Age=${MAX_AGE}${attrs}`, this.hint]; },
    clear() { return [`${COOKIE}=; Max-Age=0${attrs}`, `${HINT}=; Max-Age=0${hintAttrs}`]; },
    hint: `${HINT}=1; Max-Age=${MAX_AGE}${hintAttrs}`,
  };
}

// Our own token, taken from our own sealed cookie; the data API verifies its signature on every call.
export const claims = token => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));

export const hinted = req => new RegExp(`(?:^|;\\s*)${HINT}=1`).test(req.headers.cookie || '');
