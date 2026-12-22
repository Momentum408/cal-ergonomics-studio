// The portal server has no privileged key. It calls the auth and data APIs with the visitor's own token,
// so the database decides what each person may see or do.
export class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}
const parse = async res => { const t = await res.text(); try { return t ? JSON.parse(t) : null; } catch { return null; } };

export function backend(cfg) {
  // a hosted project asks for its public key, and which schema is meant; the local data API serves only ours
  const hosted = cfg.apiKey ? {apikey: cfg.apiKey, 'accept-profile': 'portal', 'content-profile': 'portal'} : {};
  async function call(url, {token, method, body}) {
    let res;
    try {
      res = await fetch(url, {method, redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: {'content-type': 'application/json', ...hosted, ...(token && {authorization: `Bearer ${token}`})}, body: body === undefined ? undefined : JSON.stringify(body)});
    } catch { throw new HttpError(503, 'The account service is not available right now. Nothing was saved. Please try again.'); }
    const data = await parse(res);
    if (res.ok) return data;
    // a read the data API rejects is our mistake, not something the visitor typed
    if (method === 'GET' && res.status !== 401 && res.status < 500) { console.error('Rejected read', new URL(url).pathname, data?.code, data?.message); throw new HttpError(500, 'Something went wrong on our side. Please try again.'); }
    // messages written for people come from our own functions (PT codes) as 401, 403, 404, 409 or 422; anything else stays generic
    const own = /^PT4/.test(data?.code || '');
    throw new HttpError(res.status, own ? data.message : res.status >= 500 ? 'Something went wrong on our side. Please try again.' : 'That could not be saved. Check what you entered and try again.', data?.error_code || data?.code);
  }
  return {
    auth: (path, {token, method = 'POST', body = method === 'POST' ? {} : undefined} = {}) => call(cfg.authURL + path, {token, method, body}),
    get: (token, path) => call(`${cfg.restURL}/${path}`, {token, method: 'GET'}),
    rpc: (token, fn, body = {}) => call(`${cfg.restURL}/rpc/${fn}`, {token, method: 'POST', body}),
  };
}
