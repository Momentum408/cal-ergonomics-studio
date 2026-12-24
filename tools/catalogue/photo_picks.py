"""Hand-picked manufacturer photos for families whose first pull was small, off-topic or empty.

data/photo-picks.json, per family data id:
  photos: ordered gallery. A string keeps a photo already in products/media/<id>/ (file name without .webp).
          An object adds one: {"name", "url", "cut": true for a white-background product shot,
          "crop": [x0, y0, x1, y1] as fractions of the original}.
  hero:   name of the lead photo (default: the first).

python3 tools/catalogue/photo_picks.py   downloads what is missing, writes <name>.webp (up to 1400 px),
<name>-z.webp (up to 2000 px, for full screen and zoom) and their records in data/media-manifest.jsonl.
Then run build.py, which adds the small sizes. Every URL is the manufacturer's own site or Cal's own page.
"""
import io
import json
import os
import subprocess
from collections import deque
from concurrent.futures import ThreadPoolExecutor

from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
MEDIA = os.path.join(HERE, '..', '..', 'products', 'media')
PICKS = os.path.join(HERE, 'data', 'photo-picks.json')
MANIFEST = os.path.join(HERE, 'data', 'media-manifest.jsonl')


def fetch(url):
    for ua in ([], ['-A', 'Mozilla/5.0 (Macintosh) Chrome/130 Safari/537.36']):
        r = subprocess.run(['curl', '-sfL', '--max-time', '60', *ua, url], capture_output=True)
        if r.returncode == 0 and r.stdout:
            return r.stdout
    raise SystemExit(f'could not download {url}')


def cut_white(im, limit=243):
    """Clear the white background that touches the edge of the picture; white inside the product stays."""
    im = im.convert('RGB')
    w, h = im.size
    lum = im.convert('L').tobytes()
    seen = bytearray(w * h)
    q = deque(i for i in list(range(w)) + list(range((h - 1) * w, h * w)) + list(range(0, w * h, w)) + list(range(w - 1, w * h, w)) if lum[i] >= limit)
    for i in q:
        seen[i] = 1
    while q:
        i = q.popleft()
        x = i % w
        for j in ((i - 1) if x else -1, (i + 1) if x < w - 1 else -1, i - w, i + w):
            if 0 <= j < w * h and not seen[j] and lum[j] >= limit:
                seen[j] = 1
                q.append(j)
    alpha = Image.frombytes('L', (w, h), bytes(0 if s else 255 for s in seen)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    im.putalpha(alpha)
    return im.crop(alpha.point(lambda a: 255 if a > 40 else 0).getbbox())


def process(job):
    cid, p = job
    key = f'{cid}/{p["name"]}'
    out = os.path.join(MEDIA, key + '.webp')
    im = Image.open(io.BytesIO(fetch(p['url'])))
    src = list(im.size)
    im = im.convert('RGB')
    if p.get('crop'):
        a, b, c, d = p['crop']
        im = im.crop((round(a * im.width), round(b * im.height), round(c * im.width), round(d * im.height)))
    if p.get('cut'):
        im = cut_white(im)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    main = im.copy()
    main.thumbnail((1400, 1400), Image.LANCZOS)
    main.save(out, 'WEBP', quality=80, method=5)
    if max(im.size) > 1450:
        z = im.copy()
        z.thumbnail((2000, 2000), Image.LANCZOS)
        z.save(out[:-5] + '-z.webp', 'WEBP', quality=78, method=5)
    return {'key': key, 'url': p['url'], 'src_size': src, 'kind': 'cutout' if p.get('cut') else 'photo', 'size': list(main.size), 'bytes': os.path.getsize(out)}


def main():
    with open(PICKS, encoding='utf-8') as fh:
        picks = json.load(fh)
    jobs = [(cid, p) for cid, f in picks.items() for p in f['photos'] if isinstance(p, dict) and not os.path.exists(os.path.join(MEDIA, cid, p['name'] + '.webp'))]
    with ThreadPoolExecutor(4) as ex:
        new = list(ex.map(process, jobs))
    keys = {r['key'] for r in new}
    with open(MANIFEST, encoding='utf-8') as fh:
        rows = [r for r in map(json.loads, fh) if r['key'] not in keys]
    with open(MANIFEST, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(json.dumps(r, ensure_ascii=False) for r in new + rows) + '\n')
    print(len(new), 'photos added')


if __name__ == '__main__':
    main()
