// Expose the original progressive 4K MP4 as a range-addressable resource.
// Each hosted piece contains consecutive sample bytes from the same master.
const filmBase = new URL('tech-office-film-v19/', self.registration.scope);
const master = new URL('office-master.mp4', filmBase).href;
const parts = [["office-part-t00.bin",0,819200],
  ["office-part-t01.bin",0,3145728],
  ["office-part-t02.bin",0,3145728],
  ["office-part-t03.bin",0,3145728],
  ["office-part-t04.bin",0,3145728],
  ["office-part-t05.bin",0,3145728],
  ["office-part-t06.bin",0,3145728],
  ["office-part-t07.bin",0,3145728],
  ["office-part-t08.bin",0,3145728],
  ["office-part-t09.bin",0,3145728],
  ["office-part-t10.bin",0,3145728],
  ["office-part-t11.bin",0,3145728],
  ["office-part-t12.bin",0,3145728],
  ["office-part-t13.bin",0,3145728],
  ["office-part-t14.bin",0,3145728],
  ["office-part-t15.bin",0,3145728],
  ["office-part-t16.bin",0,3145728],
  ["office-part-t17.bin",0,3145728],
  ["office-part-t18.bin",0,3145728],
  ["office-part-t19.bin",0,3145728],
  ["office-part-t20.bin",0,3145728],
  ["office-part-t21.bin",0,3145728],
  ["office-part-t22.bin",0,3145728],
  ["office-part-t23.bin",0,3145728],
  ["office-part-t24.bin",0,1939738]];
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
