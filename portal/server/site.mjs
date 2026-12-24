// Serves the public site as it is, plus two script tags: one that keeps account work apart from guest work, and one
// that adds "Save to my dashboard" to the project board. In a browser that has been signed in, the page's own scripts are
// sent held back, so nothing is drawn before we know for whom.
// Links to Cal's current "start a project" page open the portal's own form instead (server/start.mjs).
// What the website editors have published is laid over the catalogue pages on the way out (server/site-overlay.mjs).
// The site's own files are not edited, so the copy on GitHub Pages never shows a login that can't work there.
import {createReadStream} from 'node:fs';
import {readFile, stat} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {hinted} from './session.mjs';
import {coloured} from './site-colors.mjs';
import {PHOTO} from './site-record.mjs';

const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.pdf': 'application/pdf', '.txt': 'text/plain', '.xml': 'application/xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm'};
export const typeOf = path => TYPES[extname(path).toLowerCase()] || 'application/octet-stream';
// The public pages link "Start a Project" to the form on Cal's current website. Served from here, they open our own form.
const START = 'https://cal-ergonomics.com/start-a-project/', LINKS_START = '/spaces/space-room.js', CATALOGUE = '/products/catalog-data.js';
const PRIVATE = /^\/(portal|tools|docs)(\/|$)|\/\.|\0/i;

export async function serveSite(req, res, root, pathname, record) {
  let path;
  try { path = normalize(decodeURIComponent(pathname)).replace(/\\/g, '/'); } catch { return false; }
  if (!path.startsWith('/') || PRIVATE.test(path)) return false;
  const photo = PHOTO.exec(path);
  if (photo) {
    const data = await record?.photo(photo[1]).catch(() => null);
    if (!data) return false;
    res.writeHead(200, {'content-type': typeOf(path), 'content-length': data.length, 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=86400'}).end(req.method === 'HEAD' ? undefined : data);
    return true;
  }
  const overlay = record?.current(), borrowed = overlay?.on ? overlay.borrows(path) : null;
  let file = join(root, borrowed || path), info;
  try {
    info = await stat(file);
    if (info.isDirectory()) {
      if (!path.endsWith('/')) { res.writeHead(301, {location: encodeURI(path) + '/'}).end(); return true; }
      file = join(file, 'index.html'); info = await stat(file);
    }
  } catch { return false; }
  const headers = {'content-type': typeOf(file), vary: 'Cookie', 'x-content-type-options': 'nosniff', 'x-frame-options': 'SAMEORIGIN', 'cache-control': 'no-cache'};
  if (headers['content-type'].startsWith('text/html')) {
    const held = hinted(req), gate = `<script src="/portal/assets/gate.js"${held ? ' data-held' : ''}></script>`;
    let page = await readFile(file, 'utf8');
    if (overlay?.on) page = overlay.page(path, page);
    page = coloured(page, record?.template(), new URLSearchParams(req.url.split('?')[1]).get('template'));
    page = page.replaceAll(START, '/portal/start');
    if (held) page = page.replace(/<script\b([^>]*)>/gi, (tag, attrs) => { const type = /\btype="([^"]*)"/i.exec(attrs)?.[1]; return !type || type === 'module' ? `<script type="text/cal-held"${type ? ` data-held-type="${type}"` : ''}${attrs.replace(/\btype="[^"]*"/i, '')}>` : tag; });
    page = /<head\b[^>]*>/i.test(page) ? page.replace(/<head\b[^>]*>/i, m => m + gate) : page.replace(/^(\s*<!doctype[^>]*>)?/i, m => m + gate);
    page = page.replace(/<\/body>(?![\s\S]*<\/body>)/i, () => '<script type="module" src="/portal/assets/board-bridge.js"></script></body>');
    res.writeHead(200, {...headers, 'content-length': Buffer.byteLength(page)}).end(req.method === 'HEAD' ? undefined : page);
    return true;
  }
  if (path === LINKS_START || path === CATALOGUE && overlay?.on) { const text = (await readFile(file, 'utf8')).replaceAll(START, '/portal/start') + (path === CATALOGUE ? overlay.script() : ''); res.writeHead(200, {...headers, 'content-length': Buffer.byteLength(text)}).end(req.method === 'HEAD' ? undefined : text); return true; }
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let start = 0, end = info.size - 1, status = 200;
  if (range && (range[1] || range[2])) {
    if (range[1]) { start = +range[1]; if (range[2]) end = Math.min(end, +range[2]); } else start = Math.max(0, info.size - +range[2]);
    if (start > end) { res.writeHead(416, {'content-range': `bytes */${info.size}`}).end(); return true; }
    status = 206; headers['content-range'] = `bytes ${start}-${end}/${info.size}`;
  }
  res.writeHead(status, {...headers, 'accept-ranges': 'bytes', 'content-length': info.size ? end - start + 1 : 0});
  if (req.method === 'HEAD' || !info.size) { res.end(); return true; }
  createReadStream(file, {start, end}).on('error', () => res.destroy()).pipe(res);
  return true;
}
