// Expose the original progressive 4K MP4 as a range-addressable resource.
// Each hosted piece contains consecutive sample bytes from the same master.
const filmBase = new URL('tech-office-film-v19/', self.registration.scope);
const master = new URL('office-master.mp4', filmBase).href;
const parts = [["office-part-u00.bin",0,819200],
  ["office-part-u01.bin",0,3145728],
  ["office-part-u02.bin",0,3145728],
  ["office-part-u03.bin",0,3145728],
  ["office-part-u04.bin",0,3145728],
  ["office-part-u05.bin",0,3145728],
  ["office-part-u06.bin",0,3145728],
  ["office-part-u07.bin",0,3145728],
  ["office-part-u08.bin",0,3145728],
  ["office-part-u09.bin",0,3145728],
  ["office-part-u10.bin",0,3145728],
  ["office-part-u11.bin",0,3145728],
  ["office-part-u12.bin",0,3145728],
  ["office-part-u13.bin",0,3145728],
  ["office-part-u14.bin",0,3145728],
  ["office-part-u15.bin",0,3145728],
  ["office-part-u16.bin",0,3145728],
  ["office-part-u17.bin",0,3145728],
  ["office-part-u18.bin",0,3145728],
  ["office-part-u19.bin",0,3145728],
  ["office-part-u20.bin",0,3145728],
  ["office-part-u21.bin",0,3145728],
  ["office-part-u22.bin",0,176383]];
const fileSize = parts.reduce((size, [, , length]) => size + length, 0);
// Adjacent forward and reverse seeks often request bytes from the same piece.
const recentParts = new Map();
function loadPart(file) {
  let data = recentParts.get(file);
  if (data) recentParts.delete(file);
  else data = fetch(new URL(file, filmBase)).then(async response => {
    if (!response.ok) throw new Error('Office film segment unavailable');
    return new Uint8Array(await response.arrayBuffer());
  }).catch(error => {
    if (recentParts.get(file) === data) recentParts.delete(file);
    throw error;
  });
  recentParts.set(file, data);
  if (recentParts.size > 3) recentParts.delete(recentParts.keys().next().value);
  return data;
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.url === master && ['GET', 'HEAD'].includes(event.request.method)) {
    event.respondWith(serveFilm(event.request));
  }
});

function serveFilm(request) {
  const range = request.headers.get('range');
  const match = range && /^bytes=(\d*)-(\d*)$/i.exec(range);
  let start = 0, end = fileSize - 1;
  if (match && match[1]) {
    start = Number(match[1]);
    if (match[2]) end = Math.min(end, Number(match[2]));
  } else if (match && match[2]) {
    start = Math.max(0, fileSize - Number(match[2]));
  }
  if ((range && (!match || !(match[1] || match[2]))) || start > end) {
    return new Response(null, {status:416, headers:{'Content-Range':'bytes */' + fileSize}});
  }
  const headers = {'Content-Type':'video/mp4', 'Accept-Ranges':'bytes', 'Content-Length':String(end - start + 1)};
  if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + fileSize;
  const init = {status:range ? 206 : 200, headers};
  if (request.method === 'HEAD') return new Response(null, init);

  let offset = 0, index = 0;
  let cancelled = false;
  const body = new ReadableStream({
    async pull(controller) {
      while (index < parts.length) {
        const [file, mediaStart, length] = parts[index++];
        const fileOffset = offset;
        offset += length;
        if (offset <= start) continue;
        const first = mediaStart + Math.max(0, start - fileOffset);
        const last = mediaStart + Math.min(length, end + 1 - fileOffset);
        const bytes = await loadPart(file);
        if (cancelled) return;
        if (bytes.length < last) throw new Error('Incomplete office film segment');
        controller.enqueue(bytes.subarray(first, last));
        if (offset > end) controller.close();
        return;
      }
      controller.close();
    },
    cancel() { cancelled = true; }
  });
  return new Response(body, init);
}
