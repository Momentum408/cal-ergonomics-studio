"""Regression checks for the generated catalogue (run after build.py).

python3 tools/catalogue/check.py   -> prints a report, exits 1 on any failure.
Baseline (2026-12-21): 85 families, 14 manufacturers, 10 type catalogs + 14 maker catalogs, 7 spaces.
Counts may only go up; a drop means something was lost.
"""
import json
import os
import re
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BASE = {'families': 85, 'makers': 14, 'type_catalogs': 10, 'maker_catalogs': 14, 'spaces': 7, 'models': 365, 'cad': 23, 'price': 30}
fails = []


def check(name, ok, info=''):
    print(('PASS ' if ok else 'FAIL ') + name + (f'  ({info})' if info else ''))
    if not ok:
        fails.append(name)


def load(js, var):
    out = subprocess.run(['node', '-e', f"global.window={{}};require({json.dumps(js)});process.stdout.write(JSON.stringify(window.{var}))"],
                         capture_output=True, text=True, check=True).stdout
    return json.loads(out)


cat = load(os.path.join(ROOT, 'products', 'catalog-data.js'), 'calCatalog')
fams = cat['families']
ids = [f['id'] for f in fams]
check('family count holds', len(fams) >= BASE['families'], len(fams))
check('family ids unique', len(ids) == len(set(ids)))
makers = {f['makerSlug'] for f in fams}
check('manufacturer count holds', len(makers) >= BASE['makers'], len(makers))
check('every family has a known manufacturer', all(f['makerSlug'] in cat['makers'] for f in fams))
models = sum(len(f.get('modelNames') or []) for f in fams)
check('model count holds', models >= BASE['models'], models)
check('CAD/Revit coverage holds', sum(1 for f in fams if f.get('cad')) >= BASE['cad'], sum(1 for f in fams if f.get('cad')))
check('published pricing coverage holds', sum(1 for f in fams if f.get('price')) >= BASE['price'], sum(1 for f in fams if f.get('price')))
for f in fams:
    page = os.path.join(ROOT, 'products', f['id'], 'index.html')
    if not os.path.exists(page):
        check(f'page exists: {f["id"]}', False)
    if f.get('img') and not os.path.exists(os.path.join(ROOT, 'products', f['img'])):
        check(f'image exists: {f["id"]}', False, f['img'])
check('every family has a page and its photo file', not any(x.startswith(('page exists', 'image exists')) for x in fails))
missing_photo = [f['id'] for f in fams if not f.get('img')]
print(f'INFO families without a photo: {len(missing_photo)} {missing_photo}')

secs = os.path.join(ROOT, 'products', 'sections')
cats = [d for d in os.listdir(secs) if os.path.isfile(os.path.join(secs, d, 'index.html'))]
mk_cats = [d for d in cats if d in cat['makers']]
check('type catalogs hold', len(cats) - len(mk_cats) >= BASE['type_catalogs'], len(cats) - len(mk_cats))
check('manufacturer catalogs hold', len(mk_cats) >= BASE['maker_catalogs'], len(mk_cats))
for m in cat['makers']:
    check(f'manufacturer page: {m}', os.path.exists(os.path.join(ROOT, 'manufacturers', m, 'index.html')))
spaces = load(os.path.join(ROOT, 'spaces', 'space-data.js'), 'calSpaces')
check('space count holds', len(spaces) >= BASE['spaces'], len(spaces))

# every internal link in generated pages resolves to a file
bad = []
for top in ('products', 'manufacturers', 'resources'):
    for dp, _, fs in os.walk(os.path.join(ROOT, top)):
        for fn in fs:
            if not fn.endswith('.html'):
                continue
            p = os.path.join(dp, fn)
            html = open(p, encoding='utf-8').read()
            for href in re.findall(r'href="([^"#?]+)(?:[#?][^"]*)?"', html):
                if re.match(r'^(https?:|mailto:|tel:|data:|javascript:)', href) or href.startswith('/'):
                    continue
                t = os.path.normpath(os.path.join(dp, href))
                if not os.path.exists(t):
                    bad.append(f'{os.path.relpath(p, ROOT)} -> {href}')
check('internal links resolve', not bad, '; '.join(bad[:5]) + (f' (+{len(bad) - 5})' if len(bad) > 5 else ''))
# public resource titles: no URL encoding, storage hashes or file-size tails
rs = open(os.path.join(ROOT, 'resources', 'index.html'), encoding='utf-8').read()
titles = re.findall(r'class="rs-title"[^>]*>(.*?)<span class="vh">', rs)
badt = [t for t in titles if re.search(r'%[0-9A-Fa-f]{2}|\b[0-9a-f]{16,}\b|\b[0-9a-f]{6} [0-9a-f]{6,}|\bMB\)|\.(pdf|zip|dwg)\b', t, re.I)]
check('resource titles are clean', not badt and len(titles) > 500, f'{len(titles)} titles; ' + '; '.join(badt[:3]))
# image integrity: two different families must not show the same primary photo (allowlist for real shared imagery)
SHARED_OK = set()  # e.g. {('family-a', 'family-b')} when a maker really uses one photo for both
try:
    from PIL import Image
    heroes = {}
    for fdir in sorted(os.listdir(os.path.join(ROOT, 'products'))):
        pg = os.path.join(ROOT, 'products', fdir, 'index.html')
        if not os.path.exists(pg):
            continue
        m = re.search(r'<meta property="og:image" content="[^"]*/products/([^"]+)"', open(pg, encoding='utf-8').read())
        ip = m and os.path.join(ROOT, 'products', m.group(1))
        if ip and os.path.exists(ip):
            px = list(Image.open(ip).convert('L').resize((16, 16)).getdata())
            avg = sum(px) / 256
            heroes[fdir] = [p > avg for p in px]
    ks, dup = sorted(heroes), []
    for i, a in enumerate(ks):
        for b in ks[i + 1:]:
            if (a, b) not in SHARED_OK and sum(x != y for x, y in zip(heroes[a], heroes[b])) <= 12:
                dup.append(f'{a} = {b}')
    check('no duplicate family hero images', not dup and len(heroes) > 60, f'{len(heroes)} heroes; ' + '; '.join(dup))
except ImportError:
    pass
# customer-facing copy must not expose how the data was gathered
INTERNAL = re.compile(r'automated reading|\bscrap(e|ed|ing)\b|\bcrawl(ed|er|ing)?\b|\bmanifest\b|\brembg\b|\bwp-json\b|does not allow automated', re.I)
leak = []
for top in ('products', 'manufacturers', 'resources', 'spaces', 'about', 'showroom'):
    for dp, _, fs in os.walk(os.path.join(ROOT, top)):
        for fn in fs:
            if fn.endswith('.html'):
                txt = open(os.path.join(dp, fn), encoding='utf-8').read()
                txt = re.sub(r'<(script|style)[^>]*>.*?</\1>', ' ', txt, flags=re.S)
                txt = re.sub(r'<meta name="robots"[^>]*>', ' ', txt)
                vis = re.sub(r'<[^>]+>', ' ', txt)
                m = INTERNAL.search(vis)
                if m:
                    leak.append(f'{os.path.relpath(os.path.join(dp, fn), ROOT)}: {m.group(0)}')
check('no internal data-gathering terms in page copy', not leak, '; '.join(leak[:5]))
print('FAILS', fails)
sys.exit(1 if fails else 0)
