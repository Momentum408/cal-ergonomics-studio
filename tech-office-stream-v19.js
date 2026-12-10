// Expose the original progressive 4K MP4 as a range-addressable resource.
// Each hosted piece contains consecutive sample bytes from the same master.
const filmBase = new URL('tech-office-film-v19/', self.registration.scope);
const master = new URL('office-master.mp4', filmBase).href;
const parts = [["office-part-00.bin",0,819200],
  ["office-part-01.bin",0,3145728],
  ["office-part-02.bin",0,3145728],
  ["office-part-03.bin",0,3145728],
  ["office-part-04.bin",0,3145728],
  ["office-part-05.bin",0,3145728],
  ["office-part-06.bin",0,3145728],
  ["office-part-07.bin",0,3145728],
  ["office-part-08.bin",0,3145728],
  ["office-part-09.bin",0,3145728],
  ["office-part-10.bin",0,3145728],
  ["office-part-11.bin",0,3145728],
  ["office-part-12.bin",0,3145728],
  ["office-part-13.bin",0,3145728],
  ["office-part-14.bin",0,3145728],
  ["office-part-15.bin",0,3145728],
  ["office-part-16.bin",0,3145728],
  ["office-part-17.bin",0,3145728],
  ["office-part-18.bin",0,3145728],
  ["office-part-19.bin",0,3145728],
  ["office-part-20.bin",0,3145728],
  ["office-part-21.bin",0,3145728],
  ["office-part-22.bin",0,3145728],
  ["office-part-23.bin",0,3145728],
  ["office-part-24.bin",0,3145728],
  ["office-part-25.bin",0,3145728],
  ["office-part-26.bin",0,3145728],
  ["office-part-27.bin",0,3145728],
  ["office-part-28.bin",0,3145728],
  ["office-part-29.bin",0,3145728],
  ["office-part-30.bin",0,3145728],
  ["office-part-31.bin",0,3145728],
  ["office-part-32.bin",0,3145728],
  ["office-part-33.bin",0,3145728],
  ["office-part-34.bin",0,1756443]];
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
