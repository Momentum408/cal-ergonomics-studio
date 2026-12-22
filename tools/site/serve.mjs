// Serves the repository the way GitHub Pages does: plain files under /cal-ergonomics-studio/, nothing else.
// node tools/site/serve.mjs [port]
import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {fileURLToPath} from 'node:url';

export const BASE = '/cal-ergonomics-studio/';
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary', '.xml': 'application/xml', '.txt': 'text/plain'};

export function serve(port = 0) {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!path.startsWith(BASE)) { res.writeHead(404).end(); return; }
    let file = join(ROOT, normalize(path.slice(BASE.length)));
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      const body = await readFile(file), type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream';
      const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      if (range) {
        const from = +range[1], to = Math.min(range[2] ? +range[2] : body.length - 1, body.length - 1);
        res.writeHead(206, {'content-type': type, 'content-range': `bytes ${from}-${to}/${body.length}`, 'accept-ranges': 'bytes'}).end(body.subarray(from, to + 1));
      } else res.writeHead(200, {'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-store'}).end(body);
    } catch { res.writeHead(404).end('Not found'); }
  });
  return new Promise(done => server.listen(port, '127.0.0.1', () => done({server, url: `http://127.0.0.1:${server.address().port}${BASE}`, close: () => { server.closeAllConnections(); server.close(); }})));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) serve(+process.argv[2] || 4900).then(s => console.log(s.url));
