#!/usr/bin/env python3
"""Build the Cal Ergonomics product library.

Reads the manufacturer data in tools/catalogue/data (pulled 2026-12-21 from
cal-ergonomics.com and each manufacturer's own site), Cal's guidance in
guide.py and the cut-out media manifest, and writes static pages:

  products/index.html                 library: search, filters, compare
  products/<id>/index.html            one page per product family
  manufacturers/index.html            the 14 lines
  manufacturers/<slug>/index.html     one page per line
  products/catalog-data.js            window.calCatalog + board products

Run from the repo root:  python3 tools/catalogue/build.py [--media DIR]
"""
import json, re, os, sys, glob, html, shutil, argparse, hashlib
CSS_V = ""
SHARED_IMGS = set()
TERRITORY = set()
from urllib.parse import urlparse, parse_qs, quote

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from guide import MAKERS, G, CRAWL

SOURCED = '2026-12-21'
SOURCED_LABEL = 'December 21, 2026'
SPACE_NAMES = {'corporate': 'Corporate & technology', 'healthcare': 'Healthcare', 'education': 'Education',
               'labs': 'Laboratories', 'esd': 'Electronics / ESD', 'government': 'Government',
               'publicspaces': 'Public spaces & hospitality'}
SPACE_LINKS = {'corporate': '../../index.html#office', 'healthcare': '../../spaces/index.html?space=healthcare',
               'education': '../../spaces/index.html?space=education', 'labs': '../../spaces/index.html?space=labs',
               'esd': '../../spaces/index.html?space=esd', 'government': '../../spaces/index.html?space=government',
               'publicspaces': '../../spaces/index.html?space=publicspaces'}
OM_SERIES_SLUG = {'om5-evolved': 'om5-evolved', 'yes': 'yes-series', 'lorien': 'lorien', 'truly': 'truly',
                  'om5-active': 'om5-active', 'affirm': 'affirm', 'pt-paramount': 'pt-paramount',
                  'pt-247': 'pt-intensive-use-24-7', 'pt-heavy-duty': 'pt-intensive-use-heavy-duty',
                  'pac-lab-stools': 'pac-lab-stools', 'ce2': 'ce2', 'werksy': 'werksy', 'plot-twist': 'plot-twist',
                  'tibidi': 'tibidi', 'ginny': 'ginny'}
E = html.escape


def esc(s):
    return E(str(s or ''), quote=True)


def clean(s):
    s = re.sub(r'\s+', ' ', html.unescape(str(s or ''))).strip()
    return s


UNIT = {'erfi-connect': ('component', 'components'), 'erfi-six': ('module', 'modules'), 'erfi-test': ('product line', 'product lines'),
        'erfi-didactic': ('program', 'programs')}
NAV_BULLET = re.compile(r'(?i)^(see the product line|.*website|learn more|view|explore|shop now|contact us)$')


def unit(f, n=None):
    n = len(f['models']) if n is None else n
    one, many = UNIT.get(f['id']) or (('collection', 'collections') if f['makerSlug'] == 'flexxform' else ('model', 'models'))
    return f'{n} {one if n == 1 else many}'


def plural(n, one, many=None):
    return f'{n} {one if n == 1 else (many or one + "s")}'


ABBR = re.compile(r'(?:\b(?:No|no|Nr|approx|ca|e\.g|i\.e|incl|max|min|Fig|vs|St|Inc|Co|Ltd)\.|\d\.)$')


def cut_sentences(text, n):
    if len(text) <= n:
        return text
    best = -1
    for m in re.finditer(r'[.!?](?=\s)', text[:n + 1]):
        if not ABBR.search(text[:m.end()]):
            best = m.end()
    return text[:best] if best > 40 else text[:n].rsplit(' ', 1)[0] + '…'


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:50]


def load(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


# ---------------------------------------------------------------- media
class Media:
    """Maps (family/key) -> processed webp in the media dir; copies used files."""

    def __init__(self, src_dir, manifest):
        self.src = src_dir
        self.rec = {}
        for line in manifest:
            r = json.loads(line)
            if 'err' not in r and r.get('size'):
                self.rec[r['key']] = r
        self.by_url = {}
        for k, r in self.rec.items():
            self.by_url.setdefault(r['url'], k)
        self.used = {}

    def get(self, key):
        r = self.rec.get(key)
        if not r:
            return None
        rel = f'media/{key}.webp'
        self.used[key] = rel
        return {'src': rel, 'w': r['size'][0], 'h': r['size'][1], 'kind': r['kind'], 'url': r['url']}

    def for_url(self, url):
        k = self.by_url.get(url)
        return self.get(k) if k else None

    def copy(self, out_dir):
        n = 0
        for key, rel in self.used.items():
            s = os.path.join(self.src, key + '.webp')
            d = os.path.join(out_dir, rel)
            os.makedirs(os.path.dirname(d), exist_ok=True)
            if os.path.exists(s) and (not os.path.exists(d) or os.path.getsize(d) != os.path.getsize(s)):
                shutil.copyfile(s, d)
            z = os.path.join(os.path.dirname(self.src.rstrip('/')), 'zoom', key + '.webp')
            if os.path.exists(z) and not os.path.exists(d[:-5] + '-z.webp'):
                shutil.copyfile(z, d[:-5] + '-z.webp')
            for tw in THUMBS:
                t = d[:-5] + f'-{tw}.webp'
                if os.path.exists(d) and not os.path.exists(t):
                    from PIL import Image
                    im = Image.open(d)
                    if im.width > tw + 40:
                        im.thumbnail((tw, tw * 4))
                        im.save(t, 'WEBP', quality=72, method=4)
            n += 1
        return n


# ---------------------------------------------------------------- data
def cal_cards():
    """Cal's own copy per family from the /manufactures/ pages (eyebrow, text, bullets, image)."""
    from bs4 import BeautifulSoup
    cards = {}
    for f in glob.glob(os.path.join(HERE, 'data', 'cal', '*.json')):
        d = load(f)
        if not isinstance(d, dict) or 'content' not in d:
            continue
        soup = BeautifulSoup(d['content']['rendered'], 'lxml')
        for a in soup.find_all('a', href=True):
            href = html.unescape(a['href'])
            c = a
            for _ in range(7):
                c = c.parent
                if c is None:
                    break
                if c.find('h2') or c.find('h1') or c.find('h5'):
                    break
            if c is None:
                continue
            h = c.find(['h1', 'h2', 'h5'])
            texts = [clean(t) for t in c.stripped_strings]
            img = c.find('img')
            cards.setdefault(href.split('#')[0].rstrip('/'), {
                'page': d['link'], 'title': clean(h.get_text(' ')) if h else '', 'texts': texts,
                'bullets': [clean(li.get_text(' ')) for li in c.find_all('li')],
                'img': img.get('src') if img else ''})
    return cards


def om_family(fid, media, series_excerpt):
    d = load(os.path.join(HERE, 'data', 'om', fid + '.json'))
    chairs = {str(c['id']): c for c in d['chairs']}
    models = []
    for m in d['models']:
        c = chairs.get(str(m['cid']), {})
        img = media.get(f"{fid}/{slug(m['code'])}")
        groups = []
        for g in c.get('options', []):
            opts = [o for o in g['options'] if o.get('label')]
            if not opts:
                continue
            groups.append({'group': g['group'], 'options': [
                dict({'label': clean(o['label']), 'code': clean(o['code']), 'notes': [clean(n) for n in o['notes']][:4]},
                     **({'img': opt_img(o.get('img'))} if opt_img(o.get('img')) else {}))
                for o in opts]})
        fab_ix = OM_FAB['per'].get(str(m['cid']), [])
        models.append({'code': m['code'], 'group': m['group'], 'img': img, 'fab': fab_ix,
                       'dims': [[clean(a), clean(b)] for a, b in c.get('dims', [])],
                       'options': groups,
                       'fabrics': c.get('fabric_collections', {}), 'grades': c.get('fabric_grades', []),
                       'url': f"{d['url']}#spread=&option=&chair={m['cid']}"})
    used = sorted({i for mm in models for i in mm['fab']})
    remap = {i: j for j, i in enumerate(used)}
    for mm in models:
        mm['fab'] = [remap[i] for i in mm['fab']]
    fabrics = [{k: OM_FAB['lib'][i][k] for k in ('coll', 'code', 'name', 'grade', 'file', 'specs') if k in OM_FAB['lib'][i]} for i in used]
    downloads = []
    for label, url in d['downloads'] + d.get('bim', []):
        if url in [x['url'] for x in downloads]:
            continue
        downloads.append({'label': doc_label(label, url), 'url': url, 'type': doc_type(label, url)})
    gallery = [g for g in (media.get(f'{fid}/life-{i}') for i in range(6)) if g]
    views = [g for g in (media.get(f'{fid}/g{i}') for i in range(1, 6)) if g]
    certs = []
    if any('GREENGUARD' in x['label'].upper() for x in downloads):
        certs.append('GREENGUARD')
    if any(re.search(r'\bLEVEL\b', x['label']) for x in downloads):
        certs.append('BIFMA LEVEL')
    warranty = next((b for m in models for a, b in m['dims'] if a.lower().startswith('warranty')), '')
    return {
        'tagline': clean(d.get('tagline')),
        'summary': series_excerpt,
        'features': [clean(x) for x in d.get('features', [])],
        'models': models, 'fabrics': fabrics, 'downloads': downloads, 'gallery': gallery, 'views': views,
        'certs': certs, 'warranty': warranty,
        'source': d['url'], 'configurator': 'https://www.omseating.com/chair-figure/' if fid != 'truly' else None,
        'recommend': d.get('recommend', []),
    }


WHY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'why.json')))
RES_FIX = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'resource-types.json')))


def doc_type(label, url):
    if url in RES_FIX:
        return RES_FIX[url]['type']
    path = urlparse(url).path.lower()
    base = re.sub(r'[^a-z0-9]+', ' ', os.path.basename(path))
    s = ' ' + re.sub(r'[^a-z0-9]+', ' ', label.lower()) + ' ' + (base if len(base) < 80 else '') + ' '
    if re.search(r' (price ?lists?|pricing|prices?) ', s):
        return 'Price list'
    if re.search(r' (upholstery|fabric|finish(es)?|materials?|textiles?|color ?card) ', s):
        return 'Materials'
    if re.search(r' (nrc|acoustic|sound) ', s):
        return 'Acoustic test'
    if ' revit ' in s or ' rfa ' in s or path.endswith('.rfa'):
        return 'Revit'
    if path.endswith(('.dwg', '.dxf', '.skp', '.3ds', '.sif')) or re.search(r' (dwg|cad|2d|3d|symbols?|sketchup|autocad) ', s):
        # a PDF of plan symbols is a reference drawing, not a CAD file a designer can drop into a plan
        return 'Planning symbols' if path.endswith('.pdf') else 'CAD'
    if 'price' in s or 'pricing' in s:
        return 'Price list'
    if re.search(r' (greenguard|level|certif\w*|scs|epd|bifma) ', s):
        return 'Certificate'
    if 'recycl' in s or 'disassembly' in s:
        return 'Sustainability'
    if 'assembly' in s or 'install' in s or 'instruction' in s:
        return 'Assembly'
    if 'warranty' in s:
        return 'Warranty'
    if re.search(r' (specs?|specsheet|specification\w*|cut sheet|data ?sheet|tech sheet|sell sheet) ', s):
        return 'Spec sheet'
    if 'brochure' in s or 'catalog' in s or 'lookbook' in s:
        return 'Brochure'
    return 'Document'


def doc_label(label, url):
    if RES_FIX.get(url, {}).get('title'):
        return RES_FIX[url]['title']
    label = clean(label).replace('_', ' ')
    if not label or label.lower() in ('download', 'here', 'click here', 'view'):
        label = os.path.basename(urlparse(url).path)
    if label.upper() == 'REVIT':
        label = 'Revit families'
    label = re.sub(r'(?i)price list\s*-\s*CAD\b', 'Price list (Canadian dollars)', label)
    label = re.sub(r'(?i)\(?download\)?$', '', label).strip(' :') or os.path.basename(urlparse(url).path)
    label = re.sub(r'(?i)\s*-\s*People Signs: VIEW PDF$', '', label)
    label = re.sub(r'(?i)^Specsheet Specsheet$', 'Spec sheet', label)
    label = re.sub(r"^(.{4,60}?):\s*\1(?=\s)\s*", r'\1 ', label)  # "T-Facto Table: T-Facto Table Cut Sheet"
    label = re.sub(r'^(.{4,60}?):\s*download\s+', r'\1 ', label, flags=re.I)
    return label[:80]


SKIP_NAMES = {'not found', 'start a project'}
_mp = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'model-photos.json')
MODEL_PHOTOS = json.load(open(_mp)) if os.path.exists(_mp) else {}
PHOTO_PICKS = load(os.path.join(HERE, 'data', 'photo-picks.json'))  # photo_picks.py: hand-picked galleries
SW_NAV = {'Panel System Worksurfaces', 'General Table Tops', 'Training Table Tops'}


def other_family(fid, cid, media):
    p = os.path.join(HERE, 'data', 'families', cid + '.json')
    if not os.path.exists(p):
        return {'models': [], 'downloads': [], 'gallery': [], 'features': [], 'source': ''}
    d = load(p)
    page = d.get('page') or {}
    models = []
    seen = set()
    for pr in d['products']:
        if not pr:
            continue
        name = clean(pr.get('ogtitle') or pr.get('name')) if pr.get('ogtitle') else clean(pr.get('name'))
        name = re.sub(r'\s*(?:\||\s-\s)\s*(?:People Signs|Contour(?: Design)?)\s*$', '', name)
        name = re.sub(r'\s+–\s+Ambidextrous Ergonomic Mouse$', '', name)
        name = re.sub(r'\s*[|–-]\s*(Lone Star Ergo|LightCorp|Contour Design|SurfaceWorks|StudioWise).*$', '', name)
        name = re.sub(r'\s*-\s*LightCorp$', '', name)
        if not name or name.lower() in SKIP_NAMES or name in seen:
            continue
        if fid.startswith('sw-') and name in SW_NAV and not (fid == 'sw-training' and name == 'Training Table Tops'):
            continue
        text = pr.get('text') or []
        if fid == 'sw-height-adjustable' and not re.search(r'height[- ]adjust|sit[- ]to[- ]stand|electric', ' '.join(text + [name]), re.I):
            continue
        seen.add(name)
        cand = [u for u in pr.get('images', []) if u not in SHARED_IMGS and not SWATCH_URL.search(u)]
        imgs = [i for i in (media.for_url(u) for u in cand) if i][:3]
        if not imgs:
            # manufacturer photo chosen by hand where the page only reuses shared or logo images
            fill = MODEL_PHOTOS.get(f'{cid}|{name}')
            imgs = [i for i in [media.for_url(fill)] if i] if fill else []
        desc = pr.get('desc') or []
        if not desc:
            desc = [t for t in text if 40 < len(t) < 400 and not re.search(r'cookie|newsletter|©|copyright|privacy', t, re.I)][:3]
        specs = extract_specs(text)
        variants = []
        for v in pr.get('variants', []) or []:
            title, sku, price = v
            if title and title != 'Default Title':
                variants.append({'title': clean(title), 'sku': sku or '', 'price': price})
        models.append({'name': name, 'url': pr['url'], 'imgs': imgs, 'img': imgs[0] if imgs else None,
                       'desc': [clean(x) for x in desc][:3], 'specs': specs, 'variants': variants,
                       'finishes': extract_finishes(text),
                       'downloads': [{'label': doc_label(l, u), 'url': u, 'type': doc_type(l, u)} for l, u in pr.get('pdfs', [])][:10]})
    downloads = []
    for m in models:
        for x in m['downloads']:
            if x['url'] not in [y['url'] for y in downloads]:
                downloads.append(dict(x, label=f"{m['name']} {re.sub(r'(?i)^download\s+', '', x['label'])}" if re.match(r'(?i)download\s', x['label']) and len(models) > 1 else f"{m['name']}: {x['label']}" if len(models) > 1 and not x['label'].lower().startswith(m['name'].lower()[:12]) else x['label']))
    for l, u in page.get('pdfs', []):
        if u not in [y['url'] for y in downloads]:
            downloads.append({'label': doc_label(l, u), 'url': u, 'type': doc_type(l, u)})
    gallery = []
    picks = PHOTO_PICKS.get(cid)
    for name in ([p if isinstance(p, str) else p['name'] for p in picks['photos']] if picks else [f'page-{i}' for i in range(8)]):
        g = media.get(f'{cid}/{name}')
        if g and (picks or g['url'] not in SHARED_IMGS):
            gallery.append(dict(g, picked=True) if picks else g)
    ptext = page.get('text') or []
    facts = page_facts(ptext, d.get('name', ''), 'mergeworks' if d.get('maker') == 'MergeWorks' else '') if ptext else {'intro': '', 'bullets': [], 'sizes': [], 'colors': []}
    return {'facts': facts,'models': models, 'downloads': downloads[:40], 'gallery': gallery, 'page_meta': clean(page.get('meta')),
            'page_text': ptext, 'specs': extract_specs(ptext), 'source': d.get('src') or page.get('url', ''),
            'page_name': clean(page.get('name'))}


NAV = re.compile(r'^(login|register|dealer|find a rep|request a quote|quote|home|products?|contact|menu|search|cart|shop|about|resources|news|blog|careers|privacy|terms|subscribe|sign up|follow|share|data sheet|sell sheet|configure|learn more|view|read more|download)\b', re.I)
JUNK = re.compile(r'customer service|call us|\bphone\b|cookie|newsletter|©|copyright|privacy|javascript|/>|click here|\bemail\b,|subscribe', re.I)


def page_facts(text, name, maker_slug):
    """Intro paragraph, feature bullets, sizes and colors from a manufacturer product page."""
    t = [clean(x) for x in text if x and not JUNK.search(x)]
    intro = next((x for x in t if len(x) > 110 and not NAV.match(x)), '')
    bullets = []
    if intro in t:
        for x in t[t.index(intro) + 1:]:
            if 18 <= len(x) <= 170 and not NAV.match(x) and not x.endswith(':') and x != intro:
                if any(x in b for b in bullets) or len(x.split()) < 3:
                    continue
                bullets.append(x)
            if len(bullets) >= 7:
                break
    sizes, colors = [], []
    if maker_slug == 'mergeworks':
        bullets = [b for b in bullets if not re.search(r'gallery|configure|choose your color|test results', b, re.I)]
        for x in t:
            m = re.match(r'^(Echo|Enclave|SwitchIT|Villa|Urban|Notch|Fold|Glass|Charter|Fabric|Cubicle|Stack|Midtown|Glide)[^<>]{3,70}?[–-]\s*([\d\/.\s″"xX×-]+(?:″|")?.*)$', x)
            if m and 'Configure' not in x and len(x) < 90 and x not in sizes:
                sizes.append(x)
        for x in t:
            for c in re.findall(r'([A-Z][a-zA-Z ]{2,18}?)\s(P\d{3})', x):
                v = f'{c[0].strip()} {c[1]}'
                if v not in colors:
                    colors.append(v)
            if len(colors) > 60:
                break
    return {'intro': intro, 'bullets': bullets[:7], 'sizes': sizes[:24], 'colors': colors[:60]}


SPEC_KEYS = r'(height|width|depth|diameter|weight|capacity|warranty|nrc|thickness|size|sizes|lumens|color temperature|cri|wattage|voltage|outlets|usb|load|stroke|range|material|finish(es)?|dimensions|lead time|certification|cycles|battery)'


def extract_specs(text):
    """Pairs like 'Height:' followed by a value, from the manufacturer page text."""
    out = []
    for i, t in enumerate(text[:-1]):
        m = re.match(r'^([A-Za-z][A-Za-z /&().-]{1,40}):\s*(.*)$', t)
        if not m:
            continue
        k, v = m.group(1).strip(), m.group(2).strip()
        if not re.search(SPEC_KEYS, k, re.I):
            continue
        if not v:
            v = text[i + 1]
            if v.endswith(':') or len(v) > 120:
                continue
        if len(v) > 160:
            continue
        out.append([k.title() if k.isupper() else k, v])
    seen = set()
    return [x for x in out if not (x[0].lower() in seen or seen.add(x[0].lower()))][:12]


def extract_finishes(text):
    try:
        i = [t.strip().lower() for t in text].index('finishes')
    except ValueError:
        return []
    out = []
    for t in text[i + 1:i + 60]:
        if len(t) > 24 or t.endswith(':') or t.lower().startswith('key spec'):
            break
        out.append(t)
    return out if 3 <= len(out) <= 60 else []


# ---------------------------------------------------------------- render helpers
def head(title, desc, depth, extra_css='', canonical=''):
    up = '../' * depth
    return f'''<!doctype html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f8f7f1">
  <meta name="description" content="{esc(desc)}">
  <title>{esc(title)}</title>
  <link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%2319392d'/%3E%3Ctext x='16' y='23' font-family='Georgia,serif' font-size='20' text-anchor='middle' fill='%23f8f7f1'%3EC%3C/text%3E%3C/svg%3E">
  <link rel="preload" href="{up}assets/saira.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="{up}assets/instrument-serif.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="{up}products/bundle.css?v={CSS_V}">{extra_css}
</head>
<body>
  <a class="skip" href="#main">Skip to content</a>
  <header class="spaces-header lib-header">
    <a class="brand" href="{up}index.html">Cal <strong>Ergonomics</strong></a>
    <button class="hdr-menu" type="button" aria-expanded="false" aria-controls="main-nav" data-menu>Menu</button>
    <button class="hdr-board" type="button" data-open-board aria-label="Open project board, 0 items"><span class="hb-l">Project Board</span><span class="hb-s">Board</span> <b data-board-count>0</b></button>
    <nav aria-label="Main navigation" id="main-nav">
      <a href="{up}spaces/index.html">Spaces</a>
      <a href="{up}products/sections/index.html"{' aria-current="page"' if 'catalog' in title.lower() else ''}>Product Catalog</a>
      <a href="{up}products/index.html"{' aria-current="page"' if title.startswith('Products ·') else ''}>Product Library</a>
      <a href="{up}manufacturers/index.html"{' aria-current="page"' if title.startswith('Manufacturers') else ''}>Manufacturers</a>
      <a href="{up}catalogue/index.html#truly/tour">3D Studio</a>
      <a href="{up}resources/index.html"{' aria-current="page"' if title.startswith('Resources') else ''}>Resources</a>
      <a href="{up}showroom/index.html">Showroom</a>
      <a href="{up}about/index.html">About</a>
      <a class="nav-login" href="https://cal-portal-test.onrender.com/portal/login" rel="nofollow" data-portal-link>Sign in</a>
    </nav>
  </header>
'''


def foot(depth, scripts=''):
    up = '../' * depth
    return f'''  <footer class="site-footer">
    <div class="cols">
      <section><h2>Cal Ergonomics</h2><p>Cupertino furniture reps since 1988.</p><a class="project" href="mailto:support@omcal.com?subject=Project%20inquiry">Contact a rep</a></section>
      <section><h3>Explore</h3><ul class="foot-links"><li><a href="{up}products/sections/index.html">Product Catalog</a></li><li><a href="{up}products/index.html">Product Library</a></li><li><a href="{up}manufacturers/index.html">Manufacturers</a></li><li><a href="{up}resources/index.html">Resources</a></li><li><a href="{up}spaces/index.html">Spaces</a></li></ul></section>
      <section><h3>Contact</h3><p><a href="tel:+14082530985">(408) 253-0985</a><br><a href="mailto:support@omcal.com">support@omcal.com</a></p><p><a href="https://maps.google.com/?q=21730+Stevens+Creek+Blvd+Suite+103+Cupertino+CA+95014" rel="noopener" target="_blank"><span class="nw">21730 Stevens Creek Blvd, Suite&nbsp;103</span>, Cupertino<span class="vh"> (directions, opens Google Maps)</span></a><br>Showroom Mon–Fri, 9 am–5 pm</p></section>
    </div>
    <p class="legal">© Cal Ergonomics. Product names and images © their respective owners.</p>
  </footer>
  <script src="{up}spaces/space-data.js?v=p3" defer></script>
  <script src="{up}products/catalog-data.js?v=1" defer></script>
  <script src="{up}spaces/project-board.js?v=r27" defer></script>
  <script src="{up}products/site-nav.js?v=1" defer></script>
  <script src="{up}products/nav-fx.js?v=5" defer></script>
{scripts}</body>
</html>
'''


THUMBS = (160, 400, 800)


def img_tag(m, alt, cls='', sizes='(max-width: 700px) 90vw, 30vw', lazy=True, prefix=''):
    if not m:
        return f'<div class="noimg {cls}" role="img" aria-label="{esc(alt)}: photos not on this site yet"><span>Photo on request</span></div>'
    return (f'<img class="{cls} {m["kind"]}" src="{prefix}{m["src"]}"{srcset(m, prefix, sizes)} width="{m["w"]}" height="{m["h"]}" alt="{esc(alt)}"'
            f'{" loading=\"lazy\" decoding=\"async\"" if lazy else " fetchpriority=\"high\""}>')


_ZW = {}


def zoom_w(m):
    """Width of the -z (zoom / full screen) file beside a photo, or 0."""
    zf = os.path.join(ROOT, 'products', m['src'][:-5] + '-z.webp')
    if zf not in _ZW:
        _ZW[zf] = 0
        if os.path.exists(zf):
            from PIL import Image as _I
            with _I.open(zf) as im:
                _ZW[zf] = im.size[0]
    return _ZW[zf]


def srcset(m, prefix, sizes):
    ws = [tw for tw in THUMBS if m['w'] > tw + 40]
    zw = zoom_w(m) if m['src'].startswith('media/') else 0
    if not ws and not zw > m['w']:
        return ''
    parts = [f'{prefix}{m["src"][:-5]}-{tw}.webp {tw}w' for tw in ws] + [f'{prefix}{m["src"]} {m["w"]}w']
    if zw > m['w']:
        # the full-screen file, so big screens get the same sharpness in the page as in the viewer
        parts.append(f'{prefix}{m["src"][:-5]}-z.webp {zw}w')
    return f' srcset="{", ".join(parts)}" sizes="{sizes}"'


CDN = {'usrfiles.com': 'flexxform.co', 'wixstatic.com': 'manufacturer file host', 'squarespace-cdn.com': 'augustberres.com', 'shopify.com': 'manufacturer store', 'website-files.com': 'surfaceworks.us'}


def host(url):
    h = urlparse(url).netloc.replace('www.', '') if url else ''
    for k, v in CDN.items():
        if h.endswith(k):
            return v
    return h


# ---------------------------------------------------------------- build
def build(args):
    # the committed manifest describes every photo already in products/media, so a rebuild needs no media folder;
    # manifests in --media add new photos or replace old records
    manifest = open(os.path.join(HERE, 'data', 'media-manifest.jsonl'), encoding='utf-8').read().splitlines()
    for f in glob.glob(os.path.join(args.media, 'manifest-*.jsonl')):
        manifest += open(f).read().splitlines()
    media = Media(os.path.join(args.media, 'out'), manifest)
    cards = cal_cards()
    global TERRITORY
    for fp in glob.glob(os.path.join(HERE, 'data', 'cal', '*.json')):
        d = load(fp)
        if isinstance(d, dict) and 'Northern California and Nevada' in d.get('content', {}).get('rendered', ''):
            TERRITORY.add(d.get('slug', ''))
    series = {p['slug']: p for p in load(os.path.join(HERE, 'data', 'cal', 'om-product-series.json'))}
    space_products = load(os.path.join(HERE, 'data', 'space-products.json'))

    from collections import Counter
    seen_on = Counter()
    prod_imgs = {}  # the same product page listed in several families counts once
    for fp in glob.glob(os.path.join(HERE, 'data', 'families', '*.json')):
        for pr in load(fp).get('products', []):
            pr = pr or {}
            prod_imgs.setdefault(pr.get('url') or id(pr), set()).update(pr.get('images', []))
    for imgs in prod_imgs.values():
        for u in imgs:
            seen_on[u] += 1
    global SHARED_IMGS
    SHARED_IMGS = {u for u, n in seen_on.items() if n >= 3 or re.search(r'og-image|screenshot|logo|placeholder|sidebar-circle', u, re.I)}

    fams = []
    for fid, mk, name, cat, spaces, need, choose, tradeoff in G:
        maker = MAKERS[mk]
        f = {'id': fid, 'maker': maker['name'], 'makerSlug': mk, 'name': name, 'cat': cat, 'spaces': spaces,
             'need': need, 'choose': choose, 'tradeoff': tradeoff}
        if mk == 'om-seating':
            s = series.get(OM_SERIES_SLUG[fid], {})
            excerpt = clean(re.sub(r'<[^>]+>', '', s.get('excerpt', {}).get('rendered', '')))
            f.update(om_family(fid, media, excerpt))
            f['calUrl'] = s.get('link') or f'https://cal-ergonomics.com/manufactures/{maker["cal"]}/'
        else:
            f.update(other_family(fid, CRAWL.get(fid, fid), media))
            card = cards.get((f.get('source') or '').rstrip('/'))
            f['summary'] = ''
            if card:
                texts = [t for t in card['texts'] if t not in (card['title'], 'Learn More', 'View', 'View →', 'Explore')]
                long = [t for t in texts if len(t) > 50]
                f['summary'] = long[0] if long else ''
                f['eyebrow'] = next((t for t in texts if t.isupper() and len(t) < 40), '')
                f['calPoints'] = [t for t in texts if 8 < len(t) < 70 and not t.isupper() and t != f['summary']][:4]
                f['calImg'] = card['img']
            if not f['summary']:
                f['summary'] = f.get('page_meta') or ''
            f['calUrl'] = f'https://cal-ergonomics.com/manufactures/{maker["cal"]}/'
            fb = (f.get('facts') or {}).get('bullets') or []
            f['features'] = fb if fb else (f.get('calPoints') or [])
            if f['makerSlug'] == 'mergeworks':
                f['calPoints'] = []
            f['certs'] = []
            if fid.startswith('erfi'):
                f['certs'] = ['ESD-capable (confirm standard with Cal)'] if fid in ('erfi-connect', 'erfi-abz', 'erfi-orgatower') else []
        hero = None
        if mk == 'om-seating':
            pref = parse_qs(urlparse(f['source']).fragment).get('chair', [None])[0]
            for m in f['models']:
                if m['img'] and m['img']['kind'] == 'cutout':
                    hero = m['img']
                    break
        else:
            used = {x['heroModel'] for x in fams if x.get('heroModel') and x['makerSlug'] == mk}
            for pass_ in (0, 1):
                for m in f['models']:
                    for im in m.get('imgs', []):
                        if im['kind'] == 'cutout' and (im.get('w', 0) >= 300) and (pass_ or m['name'] not in used):
                            hero = im
                            f['heroModel'] = m['name']
                            break
                    if hero:
                        break
                if hero:
                    break
            if not hero:
                cands = [im for m in f['models'] for im in m.get('imgs', [])] + f['gallery']
                hero = cands[0] if cands else None
        if not hero and fid in space_products:
            hero = None
        picks = PHOTO_PICKS.get(CRAWL.get(fid, fid))
        ov = f'{CRAWL.get(fid, fid)}/{picks["hero"]}.webp' if picks else HERO_OVERRIDE.get(fid)
        if ov:
            pick = next((im for im in [im for m in f['models'] for im in m.get('imgs', [])] + f['gallery'] if im and im.get('src', '').endswith(ov)), None)
            hero = pick or hero
        f['hero'] = hero
        f['spaceText'] = space_products.get(fid, {}).get('text', '')
        fams.append(f)

    # OM stool codes add -TS to a sibling chair's code (OM5-MH-TS = OM5-MH as a stool). When several
    # stools would read just "Stools", name each after the sibling chair it is built from.
    for f in fams:
        if f['makerSlug'] != 'om-seating':
            continue
        names = [om_name(m) for m in f['models'] if m.get('code')]
        descs = Counter(n.split(' — ', 1)[1] for n in names if ' — ' in n)
        by_code = {om_name(m).split(' — ')[0]: om_name(m) for m in f['models'] if m.get('code')}
        for m in f['models']:
            n = om_name(m) if m.get('code') else ''
            if ' — ' not in n:
                continue
            code, d = n.split(' — ', 1)
            if descs[d] > 1 and code.endswith('-TS'):
                sib = by_code.get(code[:-3])
                if sib and ' — ' in sib and not sib.split(' — ', 1)[1].lower().startswith('stool'):
                    m['label'] = sib.split(' — ', 1)[1] + ' stool'

    # Cal's maker pages carry one blurb per product group; a blurb shared by several families describes
    # none of them exactly, so those families use their own manufacturer description instead.
    shared = Counter(f['summary'] for f in fams if f.get('summary'))
    for f in fams:
        if f.get('summary') and shared[f['summary']] > 1 and f['makerSlug'] != 'om-seating':
            meta = ' '.join(x for x in re.split(r'(?<=[.!])\s+', (f.get('page_meta') or '').strip())
                            if not re.search(r'\b(shop|buy|today|boost productivity)\b', x, re.I))
            # use the first text that actually names this family (maker pages sometimes redirect or reuse copy)
            key = re.sub(r'[^a-z]', '', re.split(r'[\s®™]', f['name'].lower())[0])
            cands = [meta, ((f.get('facts') or {}).get('intro') or '').strip(), f['summary'], f.get('choose') or '']
            own = next((c for c in cands if len(c) > 40 and key and key in re.sub(r'[^a-z]', '', c.lower())), '') or f.get('choose') or meta
            if own:
                f['groupSummary'] = f['summary']
                f['summary'] = cut_sentences(own, 260)
    # ---- one stylesheet for library pages (homepage, spaces, site, products), fonts re-pointed
    global CSS_V
    css = ''
    for src in ('homepage.css', 'spaces/spaces.css', 'site.css', 'products/products.css'):
        with open(os.path.join(ROOT, src), encoding='utf-8') as fh:
            css += f'/* {src} */\n' + fh.read().replace('url("assets/', 'url("../assets/').replace('font-display:swap', 'font-display:optional') + '\n'
    sr = open(os.path.join(ROOT, 'spaces', 'space-room.css'), encoding='utf-8').read()
    a = sr.index('/* Project board */')
    b = sr.index('\n}\n', sr.index('.board-fab:not([data-filled]) b::before')) + 3
    # later board rules (titles, prices, summary, configured lines) are one-line rules further down the file
    extra = [ln for ln in sr.splitlines() if ln.startswith(('.board-close', '.sr-drawer-close,.board-close', '.board-fab{transition', '.board-cfg'))]
    extra += [ln for ln in sr[b:].splitlines() if 'board' in ln and ln.count('{') == ln.count('}') and ln.count('{') > 0 and ln not in extra]
    css += '/* spaces/space-room.css: project board only */\n' + sr[a:b] + '\n' + '\n'.join(extra) + '\n'
    # product, library, catalogue and maker pages keep the original light colours (Artur 2026-12-22)
    import sys as _sys
    _sys.path.insert(0, os.path.join(ROOT, 'tools', 'theme'))
    import light_layer
    lt = os.path.join(ROOT, 'tools', 'theme', 'light')
    css += '/* light layer for html[data-theme=light]: tools/theme/light_layer.py */\n' + light_layer.build([os.path.join(lt, f) for f in ('homepage.css', 'spaces_spaces.css', 'site.css', 'products_products.css')])
    css += open(os.path.join(ROOT, 'tools', 'theme', 'light-extra.css'), encoding='utf-8').read()
    CSS_V = hashlib.md5(css.encode()).hexdigest()[:8]
    with open(os.path.join(ROOT, 'products', 'bundle.css'), 'w', encoding='utf-8') as fh:
        fh.write('/* Generated by tools/catalogue/build.py from the four stylesheets named below. Edit those, not this. */\n' + css)
    # hand-built pages that share the bundle (same header and board): keep their cache-busting version in step
    for hp in ('spaces/index.html', 'about/index.html', 'showroom/index.html'):
        fp = os.path.join(ROOT, hp)
        if os.path.exists(fp):
            t = open(fp, encoding='utf-8').read()
            t2 = re.sub(r'products/bundle\.css\?v=[0-9a-f]*', f'products/bundle.css?v={CSS_V}', t)
            if t2 != t:
                open(fp, 'w', encoding='utf-8').write(t2)

    # ---- pages
    out_p = os.path.join(ROOT, 'products')
    os.makedirs(out_p, exist_ok=True)
    for f in fams:
        d = os.path.join(out_p, f['id'])
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as fh:
            page = family_page(f, fams)
            if f.get('_spec'):
                with open(os.path.join(d, 'spec.json'), 'w', encoding='utf-8') as sj:
                    sj.write(f['_spec'])
            fh.write(page.replace(' src="media/', ' src="../media/').replace(' srcset="media/', ' srcset="../media/').replace('w, media/', 'w, ../media/').replace(' data-full="media/', ' data-full="../media/').replace(' data-zoom="media/', ' data-zoom="../media/'))
    with open(os.path.join(out_p, 'index.html'), 'w', encoding='utf-8') as fh:
        fh.write(library_page(fams))
    out_m = os.path.join(ROOT, 'manufacturers')
    os.makedirs(out_m, exist_ok=True)
    with open(os.path.join(out_m, 'index.html'), 'w', encoding='utf-8') as fh:
        fh.write(makers_page(fams))
    for mk in MAKERS:
        d = os.path.join(out_m, mk)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as fh:
            fh.write(maker_page(mk, fams))
    out_r = os.path.join(ROOT, 'resources')
    os.makedirs(out_r, exist_ok=True)
    with open(os.path.join(out_r, 'index.html'), 'w', encoding='utf-8') as fh:
        fh.write(resources_page(fams))
    import sections
    sec = sections.build(fams, media_list, head, foot, esc, out_p, srcset, MAKERS)
    print('sections', sec)
    write_data(fams, out_p)
    seo_pass(fams)
    n = media.copy(out_p)
    report(fams)
    print(f'{len(fams)} families, {sum(len(f["models"]) for f in fams)} models, {n} images')


# Staging vs production: the github.io copy is a staging site, so generated pages carry noindex and
# canonical URLs on SITE. At launch set SITE to the production origin and STAGING = False, then rebuild.
SITE = 'https://momentum408.github.io/cal-ergonomics-studio/'
STAGING = True


def meta_desc(f):
    """Search and share description: the lede, then what to look at, in one or two full sentences."""
    lede = (LEDES.get(f['id']) or first_sentence(f.get('summary') or f['choose'])).strip().rstrip('.')
    by = f' From {f["maker"]}.' if f['maker'].lower() not in lede.lower() else ''
    for tail in (' See models, finishes and downloads with Cal Ergonomics, your Northern California rep.',
                 ' See models and downloads with Cal Ergonomics.', ''):
        if len(lede) + 1 + len(by) + len(tail) <= 160:
            return lede + '.' + by + tail
    return lede[:157].rsplit(' ', 1)[0] + '...'


# lead image for pages that are not a single product
SHARE_IMG = 'assets/corporate.webp'


def seo_pass(fams):
    by_id = {f['id']: f for f in fams}
    urls = ['', 'spaces/index.html', 'showroom/index.html', 'about/index.html']
    for top in ('products', 'manufacturers', 'resources'):
        for dp, _, fs in os.walk(os.path.join(ROOT, top)):
            if 'index.html' not in fs or '/media' in dp:
                continue
            path = os.path.join(dp, 'index.html')
            rel = os.path.relpath(path, ROOT).replace(os.sep, '/')
            url = SITE + rel[:-len('index.html')]
            urls.append(rel[:-len('index.html')])
            html = open(path, encoding='utf-8').read()
            if '<link rel="canonical"' in html:
                continue
            title = re.search(r'<title>(.*?)</title>', html).group(1)
            desc = (re.search(r'<meta name="description" content="([^"]*)"', html) or [None, ''])[1]
            fid = rel.split('/')[1] if rel.startswith('products/') and rel.count('/') == 2 else None
            f = by_id.get(fid)
            img = ''
            if f and f.get('hero'):
                img = SITE + 'products/' + f['hero']['src']
            elif rel.startswith('manufacturers/') and rel.count('/') == 2:
                lead = next((x for x in fams if x['makerSlug'] == rel.split('/')[1] and x.get('hero')), None)
                img = SITE + 'products/' + lead['hero']['src'] if lead else ''
            img = img or SITE + SHARE_IMG
            tags = [f'<link rel="canonical" href="{url}">', f'<meta property="og:type" content="{"product" if f else "website"}">',
                    f'<meta property="og:site_name" content="Cal Ergonomics">', f'<meta property="og:title" content="{title}">',
                    f'<meta property="og:description" content="{desc}">', f'<meta property="og:url" content="{url}">']
            tags += [f'<meta property="og:image" content="{img}">', '<meta name="twitter:card" content="summary_large_image">']
            if STAGING:
                tags.append('<meta name="robots" content="noindex">')
            ld = []
            if f:
                # facts only: no offers, prices, ratings or availability
                ld.append({'@context': 'https://schema.org', '@type': 'Product', 'name': f['name'], 'brand': {'@type': 'Brand', 'name': f['maker']},
                           'category': f['cat'], 'url': url, **({'image': img} if img else {}), **({'description': desc} if desc else {})})
                ld.append({'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
                    {'@type': 'ListItem', 'position': 1, 'name': 'Products', 'item': SITE + 'products/'},
                    {'@type': 'ListItem', 'position': 2, 'name': f['maker'], 'item': SITE + f'manufacturers/{f["makerSlug"]}/'},
                    {'@type': 'ListItem', 'position': 3, 'name': f['name'], 'item': url}]})
            if rel == 'manufacturers/index.html':
                ld.append({'@context': 'https://schema.org', '@type': 'FurnitureStore', 'name': 'Cal Ergonomics', 'url': SITE,
                           'telephone': '+1-408-253-0985', 'email': 'support@omcal.com',
                           'address': {'@type': 'PostalAddress', 'streetAddress': '21730 Stevens Creek Blvd, Suite 103', 'addressLocality': 'Cupertino', 'addressRegion': 'CA', 'postalCode': '95014', 'addressCountry': 'US'},
                           'openingHours': 'Mo-Fr 09:00-17:00', 'areaServed': ['Northern California', 'Northern Nevada']})
            for d in ld:
                tags.append('<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False).replace('</', '<\\/') + '</script>')
            html = html.replace('</title>\n', '</title>\n  ' + '\n  '.join(tags) + '\n', 1)
            open(path, 'w', encoding='utf-8').write(html)
    with open(os.path.join(ROOT, 'sitemap.xml'), 'w', encoding='utf-8') as fh:
        fh.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
                 ''.join(f'  <url><loc>{SITE}{u}</loc></url>\n' for u in sorted(set(urls))) + '</urlset>\n')
    with open(os.path.join(ROOT, 'robots.txt'), 'w', encoding='utf-8') as fh:
        fh.write(('# Staging copy: pages carry noindex. At launch, allow crawling and list the production sitemap.\n' if STAGING else '') +
                 f'User-agent: *\n{"Disallow:" if not STAGING else "Allow: /"}\nSitemap: {SITE}sitemap.xml\n')


def mi_src(m):
    im = m.get('img')
    if not im or not im.get('src', '').startswith('media/'):
        return ''
    base = im['src'].rsplit('/', 1)[1]
    return base[:-5] + '-400.webp' if im.get('w', 0) > 440 and base.endswith('.webp') else base


def write_data(fams, out_p):
    cat = []
    board = {}
    for f in fams:
        img = f['hero']['src'] if f['hero'] else ''
        cat.append({'id': f['id'], 'maker': f['maker'], 'makerSlug': f['makerSlug'], 'name': f['name'], 'cat': f['cat'],
                    'spaces': f['spaces'], 'img': img, 'w': f['hero']['w'] if f['hero'] else 0, 'h': f['hero']['h'] if f['hero'] else 0,
                    'kind': f['hero']['kind'] if f['hero'] else '', 'models': len(f['models']),
                    'modelNames': [m.get('code') or m.get('name') for m in f['models']][:40],
                    'mi': [[(om_name(m).split(' — ', 1) + [''])[1] if m.get('code') else '', mi_src(m)] for m in f['models']][:40],
                    'need': f['need'], 'choose': f['choose'], 'tradeoff': f['tradeoff'], 'summary': f.get('summary', ''),
                    'docs': sorted({x['type'] for x in f['downloads']}), 'certs': f.get('certs', []),
                    'cad': any(x['type'] in ('CAD', 'Revit') for x in f['downloads']),
                    'revit': any(x['type'] == 'Revit' for x in f['downloads']),
                    'price': any(x['type'] == 'Price list' for x in f['downloads']) or any(v.get('price') for m in f['models'] for v in m.get('variants', [])),
                    'source': f['source']})
        board[f['id']] = {'maker': f['maker'], 'name': f['name'], 'kind': f['cat'],
                          'img': ('../products/' + img) if img else '', 'url': f'../products/{f["id"]}/index.html',
                          'cat': f'products/{f["id"]}/index.html', 'text': f.get('summary', '')}
    js = ('// Generated by tools/catalogue/build.py. Do not edit by hand.\n'
          f'// Sources: cal-ergonomics.com manufacturer pages and each manufacturer site, {SOURCED}.\n'
          '(() => {\n'
          f'window.calCatalog = {json.dumps({"sourced": SOURCED, "makers": {k: {"name": v["name"], "kind": v["kind"]} for k, v in MAKERS.items()}, "families": cat}, ensure_ascii=False, separators=(",", ":"))};\n'
          f'window.calSectionOf = {json.dumps(section_map(fams), separators=(",", ":"))};\n'
          f'const extra = {json.dumps(board, ensure_ascii=False, separators=(",", ":"))};\n'
          'window.calProducts = window.calProducts || {};\n'
          'for (const [id, p] of Object.entries(extra)) if (!window.calProducts[id]) window.calProducts[id] = p;\n'
          '})();\n')
    with open(os.path.join(out_p, 'catalog-data.js'), 'w', encoding='utf-8') as fh:
        fh.write(js)


# space-room hotspots name a few products by their space ids; point them at the catalog family that holds them
SPACE_ALIAS = {'mw-desk': 'enclave-desk-dividers', 'mw-wall': 'echodeco-wall-panels', 'mw-baffles': 'echodeco-beam-baffles',
               'sw-newton': 'sw-training', 'sw-rapport': 'sw-conference', 'ff-sol': 'ff-lounge'}


def section_map(fams):
    """family id -> [scroll catalog section, family id to open there]; used by the space sliders."""
    import sections
    out = {f['id']: [sections.section_of(f['cat']), f['id']] for f in fams if sections.section_of(f['cat'])}
    for a, fid in SPACE_ALIAS.items():
        if fid in out:
            out[a] = out[fid]
    return out


def report(fams):
    rows = []
    for f in fams:
        rows.append(f"{f['id']:28} {f['maker'][:14]:14} models={len(f['models']):3} docs={len(f['downloads']):3} gallery={len(f['gallery']):2} hero={'Y' if f['hero'] else '-'}")
    with open(os.path.join(HERE, 'build-report.txt'), 'w') as fh:
        fh.write('\n'.join(rows) + '\n')


# ---------------------------------------------------------------- pages
def crumbs(items):
    li = ''.join(f'<li><a href="{esc(h)}">{esc(t)}</a></li>' if h else f'<li aria-current="page">{esc(t)}</li>' for t, h in items)
    back = [(t, h) for t, h in items if h]
    bl = f'<a class="crumb-back" href="{esc(back[-1][1])}">← {esc(back[-1][0])}</a>' if back else ''
    return f'<nav class="crumbs" aria-label="Breadcrumb"><ol>{li}</ol>{bl}</nav>'


def rep_panel(f, depth):
    subject = f'Quote request: {f["maker"]} {f["name"]}'
    return f'''<aside class="rep" aria-labelledby="rep-title">
        <h2 id="rep-title">Specification help</h2>
        <p><a class="textlink" href="mailto:support@omcal.com?subject={esc(subject)}">Contact a rep</a> · <a class="textlink" href="tel:+14082530985">(408) 253-0985</a></p>
      </aside>'''


DOC_GROUP = {'Spec sheet': 'Product documents', 'Price list': 'Pricing', 'CAD': 'CAD', 'Revit': 'Revit', 'Materials': 'Materials & finishes',
             'Acoustic test': 'Acoustic performance', 'Brochure': 'Brochures', 'Assembly': 'Assembly', 'Certificate': 'Certifications',
             'Sustainability': 'Sustainability', 'Warranty': 'Warranty', 'Planning symbols': 'CAD', 'Guide': 'Guides', 'Document': 'Other documents'}


def fix_case(t):
    # sentence case, keeping acronyms and brand words with inner capitals
    ws = t.split(' ')
    return ' '.join(w if i == 0 or re.search(r'[A-Z].*[A-Z]|\d', w) or not w[:1].isupper() else w.lower() for i, w in enumerate(ws))


def pretty_doc(label):
    t = re.sub(r'(?i)^sell sheet$', 'Product overview', label)
    t = re.sub(r'(?i)^data sheet$', 'Technical data sheet', t)
    t = re.sub(r'(?i)^cut sheet$', 'Cut sheet', t)
    t = re.sub(r'(?i)\bNRC Test Results\b', 'NRC test results', t)
    if re.search(r'\.(pdf|zip|dwg|rfa|rvt)$', t, re.I) or re.match(r'^[\w.-]+$', t):
        t = re.sub(r'\.(pdf|zip|dwg|rfa|rvt)$', '', t, flags=re.I)
        t = re.sub(r'[-_]+', ' ', t)
        t = re.sub(r'\b(\d+)\s?mm\b', r'\1 mm', t)
        t = re.sub(r'\bNRC Chart\b', 'NRC chart', t, flags=re.I)
        t = re.sub(r'NRC chart (\d+ mm)', r'NRC chart, \1', t)
        t = t.strip()
        t = t[:1].upper() + t[1:]
    return t


def docs_section(f, tail=''):
    if not f['downloads']:
        _nm = f["name"] if f["name"].startswith(f["maker"]) else f'{f["maker"]} {f["name"]}'
        return f'''<section class="block" id="resources" aria-labelledby="res-title"><h2 id="res-title">Specifications &amp; planning files</h2>
        <div class="doc-none"><p>{'Your Cal rep sends Sunline’s current catalog, system comparison guide, finish samples and project specifications.' if f['makerSlug'] == 'sunline' else f'Ask your Cal rep for current technical information, sizes and planning files from {esc(f["maker"])}.'}</p>
        <p class="doc-none-act"><a class="btn small ghost" href="mailto:support@omcal.com?subject={quote("Specifications request: " + _nm)}">Request specs</a><a class="btn small ghost" href="mailto:support@omcal.com?subject={quote("CAD request: " + _nm)}&amp;body={quote("Hello Cal Ergonomics," + chr(10) + chr(10) + "Could you ask " + f["maker"] + " whether CAD or Revit files are available for " + _nm + "?" + chr(10) + "Project:" + chr(10))}">Ask about CAD files</a><a class="textlink" href="{esc(f["source"])}" rel="noopener" target="_blank">Manufacturer website ↗<span class="vh"> ({esc(host(f["source"]))})</span></a></p></div>{tail}</section>'''
    order = ['Spec sheet', 'Price list', 'CAD', 'Planning symbols', 'Revit', 'Materials', 'Acoustic test', 'Brochure', 'Assembly', 'Certificate', 'Sustainability', 'Warranty', 'Document']
    groups = {}
    for x in f['downloads']:
        groups.setdefault(x['type'], []).append(x)
    blocks = []
    for t in order:
        xs = groups.get(t, [])
        if not xs:
            continue
        lis = ''
        labels = [pretty_doc(x['label']) for x in xs]
        heads = {l.split()[0] for l in labels if ' ' in l}
        pre = ''
        if len(heads) == 1 and len(labels) > 1 and all(' ' in l for l in labels):
            w = heads.pop()
            if re.match(r'^[A-Z][a-z]+[A-Z]\w+$', w) and w.lower() not in f['name'].lower():
                pre = w
        for x in xs:
            ext = os.path.splitext(urlparse(x['url']).path)[1].lstrip('.').upper() or 'Link'
            lis += f'<li><a href="{esc(x["url"])}" rel="noopener" target="_blank">{esc(fix_case(re.sub('^' + pre + r'\s+', '', pretty_doc(x["label"])) if pre else pretty_doc(x["label"])))}<span class="doc-ext">{esc(ext)} <span aria-hidden="true">↗</span><span class="vh"> (opens on {esc(host(x["url"]))})</span></span></a></li>'
        blocks.append(f'<div class="doc-group"><h3>{esc(DOC_GROUP.get(t, t))}{f" <small>· {esc(pre)} material</small>" if pre else ""}</h3><ul class="docs2">{lis}</ul></div>')
    have = set(groups)
    missing = [n for t, n in (('CAD', 'CAD'), ('Revit', 'Revit')) if t not in have]
    req = f'<li><a href="mailto:support@omcal.com?subject={esc("CAD/Revit request: " + f["maker"] + " " + f["name"])}">Ask about {" / ".join(missing)} files<span class="doc-ext" aria-hidden="true">→</span></a></li>' if missing else ''
    miss = (f'<p class="doc-site"><a class="textlink" href="{esc(f["source"])}" rel="noopener" target="_blank">Manufacturer website ↗<span class="vh"> ({esc(host(f["source"]))})</span></a></p>' if not req else None) or f'<div class="doc-group doc-more"><h3>Additional resources</h3><ul class="docs2">{req}<li><a href="{esc(f["source"])}" rel="noopener" target="_blank">Manufacturer website<span class="doc-ext" aria-hidden="true">↗</span><span class="vh"> ({esc(host(f["source"]))})</span></a></li></ul></div>'
    return f'''<section class="block" id="resources" aria-labelledby="res-title"><h2 id="res-title">Downloads &amp; specifications <span class="count">({len(f["downloads"])})</span></h2>
      <div class="doc-groups">{''.join(blocks)}{miss if miss.startswith('<div') else ''}</div>{'' if miss.startswith('<div') else miss}{tail}</section>'''


OPT_DIR = os.path.join(ROOT, 'products', 'media', 'om-opt')


def opt_img(url):
    """OM's own option drawing or swatch, converted to products/media/om-opt/<name>.webp (placeholders were skipped)."""
    if not url:
        return ''
    stem = os.path.splitext(os.path.basename(url.split('?')[0]))[0]
    return f'../media/om-opt/{stem}.webp' if os.path.exists(os.path.join(OPT_DIR, stem + '.webp')) else ''


SWATCHES = json.load(open(os.path.join(HERE, 'data', 'swatches.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'data', 'swatches.json')) else {}

OM_FAB = json.load(open(os.path.join(HERE, 'data', 'om-fabrics.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'data', 'om-fabrics.json')) else {'lib': [], 'per': {}}

OPT_IMGS = json.load(open(os.path.join(HERE, 'data', 'option-images.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'data', 'option-images.json')) else {}

LEDES = json.load(open(os.path.join(HERE, 'data', 'ledes.json'), encoding='utf-8'))
FINISH_COLORS = json.load(open(os.path.join(HERE, 'data', 'finish-colors.json'), encoding='utf-8')) if os.path.exists(os.path.join(HERE, 'data', 'finish-colors.json')) else {}

# finish swatch files that maker product pages list among their photos (SurfaceWorks F-L004.avif, F-M349.avif ...)
SWATCH_URL = re.compile(r'/[0-9a-f]{24}_F-[A-Z0-9-]+\.(avif|jpe?g|png|webp)$', re.I)

GLB = {}  # family id -> GLB path. Only models checked part by part against the maker's photos belong here.


def feat_head(t):
    """A short heading lifted verbatim from the manufacturer's own sentence (a quoted name, or a weight
    rating); the sentence stays as the body. No heading when the sentence offers no clean fragment."""
    m = re.match(r'^“([A-Za-z][^”]{2,40})”\s+(.+)$', t)
    if m:
        return m.group(1), m.group(2)[:1].upper() + m.group(2)[1:]
    m = re.match(r'^(\d{3}\s*lb\s+rated)\s+(.+)$', t)
    if m:
        # the rest of a rating line is rarely a sentence of its own: keep the whole line as one claim
        return (t, '') if len(t) <= 70 else (m.group(1), t)
    m = re.search(r'“([A-Za-z][^”]{2,30})”', t)
    if m:
        h = m.group(1)
        return h[:1].upper() + h[1:], t
    return '', t


def feat_clean(t):
    t = clean(t or '')
    t = re.sub(r'\s+([®™])', r'\1', t)
    t = re.sub(r'(\d)\s*lbs?\s*\.\s*rated', r'\1 lb rated', t)
    t = re.sub(r'\s+\.\s+', ' ', t)
    t = re.sub(r'\s+([,;])', r'\1', t)
    t = re.sub(r'([,;])(?=\S)', r'\1 ', t)
    t = re.sub(r'[”“]([^”“]+)[”“]', r'“\1”', t)
    t = re.sub(r'\s+\|\s+', ': ', t, count=1)
    if re.search(r'(?i)your partner for|^elneos six innovations$|in our shop|^discover\b', t):
        return ''
    t = re.sub(r'([a-z])\s+(Proprietary|Patented)\b', r'\1. \2', t)
    return t.strip()


def media_list(f):
    """Every manufacturer image for the family, product views first, then photos in a setting. No duplicates."""
    out, seen = [], set()

    def add(m, label):
        if m and m['src'] not in seen and (m.get('picked') or m['url'] not in SHARED_IMGS):
            seen.add(m['src'])
            out.append(dict(m, label=label))
    add(f['hero'], f['name'])
    for m in f['models']:
        for im in (m.get('imgs') or [m.get('img')]):
            add(im, m.get('code') or m.get('name'))
    for i, g in enumerate(f.get('views', [])):
        add(g, f'{f["name"]} view {i + 1}')
    for i, g in enumerate(f['gallery']):
        add(g, f'{f["name"]} photo {i + 1}')
    prod = [m for m in out if m['kind'] == 'cutout']
    setting = [m for m in out if m['kind'] != 'cutout']
    return prod[:24], setting[:16]


def thumb_btn(m, i, group, alt_base):
    small = m['src'][:-5] + '-160.webp' if m['w'] > 200 else m['src']
    full = m['src']
    zf = m['src'][:-5] + '-z.webp'
    zoom = f' data-zoom="{zf}" data-zw="{zoom_w(m)}"' if os.path.exists(os.path.join(ROOT, 'products', zf)) else ''
    return (f'<li><button type="button" class="thumb {m["kind"]}" data-i="{i}" data-group="{group}" data-full="{full}"{zoom} '
            f'data-w="{m["w"]}" data-h="{m["h"]}" data-kind="{m["kind"]}" data-label="{esc(m["label"])}" aria-label="Show {esc(m["label"])}">'
            f'<img src="{small}" alt="" width="{m["w"]}" height="{m["h"]}" loading="lazy" decoding="async"></button></li>')


def _hero_sizes(m):
    # phones cap the stage at about 372 px tall, so a portrait cut-out is drawn far narrower than the screen:
    # say so in sizes, and phones fetch the 400 px file instead of the full one (largest paint comes sooner)
    w, h = m.get('w') or 1, m.get('h') or 1
    pw = round(372 * w / h * 0.94)
    return f'(max-width:900px) min(92vw, {pw}px), 52vw' if pw < 340 else '(max-width:900px) 92vw, 52vw'


# photos that carry a slogan or read badly at section size
FIT_SKIP = set(load(os.path.join(HERE, 'data', 'fit-photos.json')).get('skip', []))
FIT_PICK = load(os.path.join(HERE, 'data', 'fit-photos.json')).get('pick', {})


def fit_photo(f):
    """The photo beside "Why specify it": a different one from the page's lead photo, or none."""
    lead = (f['hero'] or {}).get('src')
    use = [m for m in media_list(f)[1] if m.get('w', 0) >= 800 and m['src'] != lead and m['src'] not in FIT_SKIP]
    want = FIT_PICK.get(f['id'])
    if want == '':
        return None
    return next((m for m in use if m['src'] == want), None) or (use[0] if use else None)


def stage_html(f):
    prod, setting = media_list(f)
    # open on the family's lead photo, so the page starts with the picture people clicked in the library
    lead_setting = bool(setting) and bool(f['hero']) and setting[0]['src'] == f['hero']['src']
    main = (setting if lead_setting else prod or setting or [None])[0]
    glb = None
    ip = os.path.join(ROOT, 'products', f['id'], '3d', 'index.json')
    if os.path.exists(ip):
        glb = load(ip)
    if not main:
        # no published photo: a deliberate panel (maker, family, category) with a way to get the factory images
        _sub = quote(f'Photo request: {f["name"]}' if f["name"].startswith(f["maker"]) else f'Photo request: {f["maker"]} {f["name"]}')
        return (f'<div class="stage empty"><div class="nophoto">'
                f'<p class="np-maker">{esc(f["maker"])} · {esc(f["cat"])}</p>'
                f'<p class="np-note">Factory photography and finish samples are available through your Cal representative.</p>'
                f'<a class="btn small ghost" href="mailto:support@omcal.com?subject={_sub}">Request photos</a></div></div>'), 0, 0, glb
    alt = f'{f["maker"]} {f["name"]}'
    thumbs_p = ''.join(thumb_btn(m, i, 'product', alt) for i, m in enumerate(prod))
    thumbs_s = ''.join(thumb_btn(m, i, 'setting', alt) for i, m in enumerate(setting))
    tabs = []
    if prod:
        tabs.append(f'<button type="button" role="tab" aria-selected="{"false" if lead_setting else "true"}" data-tab="product">Product views <span>{len(prod)}</span></button>')
    if setting:
        tabs.append(f'<button type="button" role="tab" aria-selected="{"true" if lead_setting or not prod else "false"}" data-tab="setting">In use <span>{len(setting)}</span></button>')
    first_group = 'setting' if lead_setting or not prod else 'product'
    three = ''
    if glb:
        three = f'<button type="button" class="stage-3d" data-3d data-name="{esc(alt)}"><span aria-hidden="true">⟲</span> View in 3D</button>'
    elif f['id'] == 'truly':
        three = '<a class="stage-3d" href="../../catalogue/index.html#truly/inspect"><span aria-hidden="true">⟲</span> View in 3D</a>'
    return f'''<div class="stage" data-stage data-group="{first_group}">
        <div class="stage-main">
          <button type="button" class="stage-view {main['kind']}" data-lightbox aria-label="Open full-screen photo viewer">
            {img_tag(main, alt, 'stage-img', _hero_sizes(main), lazy=False)}
            <span class="zoom-lens" aria-hidden="true"></span>
          </button>
          <div class="zoom-pane" aria-hidden="true"></div>
          <p class="stage-caption" aria-live="polite" data-caption>{'' if main['label'].strip() == f['name'].strip() else esc(main['label'])}</p>
          <div class="stage-tools">{three}<button type="button" class="stage-full" data-lightbox><span aria-hidden="true">⤢</span> Full screen</button></div>
        </div>
        {f'<div class="stage-tabs" role="tablist" aria-label="Photo sets">{"".join(tabs)}</div>' if len(tabs) > 1 else ''}
        <ul class="thumbs" data-thumbs aria-label="Photos">{thumbs_p}{thumbs_s}</ul>
      </div>''', len(prod), len(setting), glb


def v3d_options(glb):
    if not glb:
        return ''
    out = []
    for code, items in glb.items():
        for it in items:
            lab = code if it['cad'].replace('_', '-').upper() == code.upper().replace('_', '-') else f'{code} · OM CAD {it["cad"]}'
            out.append(f'<option value="3d/{esc(it["file"])}" data-code="{esc(code)}">{esc(lab)}</option>')
    return ''.join(out)


def model_chips(f):
    ms = [m for m in f['models'] if m.get('img')][:16]
    if len(ms) < 2:
        return ''
    chips = ''.join(f'<li><button type="button" class="mchip" data-model-chip="{esc(m.get("code") or m.get("name"))}" data-full="{m["img"]["src"]}" aria-pressed="{"true" if i == 0 else "false"}">{esc(m.get("code") or m.get("name"))}</button></li>' for i, m in enumerate(ms))
    opts = ''.join(f'<option value="{esc(m.get("code") or m.get("name"))}">{esc(om_name(m) if m.get("code") else m.get("name"))}</option>' for m in ms)
    return (f'<div class="mchips"><label class="msel"><span>Select model</span><select data-model-select>{opts}</select></label>'
            f'<ul hidden>{chips}</ul></div>')


def faq(f):
    qa = []
    mk = f['maker']
    if f.get('warranty'):
        qa.append(('What warranty does it carry?', f'{mk} lists a {f["warranty"]} warranty. The warranty document under Files has the terms.'))
    ratings = sorted({int(x) for x in re.findall(r'(\d{3})\s*lbs?\b', ' '.join(f.get('features', [])))})
    if ratings:
        qa.append(('What weight rating does it have?', f'{mk} lists ' + (f'{ratings[0]} lb' if len(ratings) == 1 else ' and '.join(f'{r} lb' for r in ratings) + ' ratings, depending on the model') + '. Check the model you specify.'))
    if not qa:
        return '', ''
    items = ''.join(f'<details class="qa"><summary>{esc(q)}</summary><p>{esc(a)}</p></details>' for q, a in qa)
    ld = {'@context': 'https://schema.org', '@type': 'FAQPage', 'mainEntity': [{'@type': 'Question', 'name': q, 'acceptedAnswer': {'@type': 'Answer', 'text': a}} for q, a in qa]}
    return (f'<section class="block" id="faq" aria-labelledby="faq-title"><h2 id="faq-title">FAQ</h2>{items}</section>',
            json.dumps(ld, ensure_ascii=False))


def res_cta(f):
    have = {x['type'] for x in f['downloads']}
    names = [n for t, n in (('CAD', 'CAD'), ('Revit', 'Revit'), ('Spec sheet', 'specs'), ('Price list', 'pricing')) if t in have]
    if not names:
        return ''
    label = ', '.join(names[:-1]) + (' &amp; ' if len(names) > 1 else '') + names[-1]
    return f'<a class="textlink" href="#resources">{label[0].upper() + label[1:]}</a>'


def benefit(t):
    t = clean(t or '')
    t2 = re.sub(r'^Choose\s+.{2,60}?\s+(?:for|when you want|when|if you need|to get|to)\s+(?:its\s+|their\s+)?', '', t)
    if t2 != t and len(t2) > 15:
        t = t2[:1].upper() + t2[1:]
    elif t.startswith('Choose '):
        t = re.sub(r'^Choose\s+(?:' + '|'.join(re.escape(m['name']) for m in MAKERS.values()) + r')?\s*', '', t)
        t = t[:1].upper() + t[1:]
    return t


def link_fams(text, fams, self_id):
    out = esc(text)
    for x in sorted(fams, key=lambda x: -len(x['name'])):
        if x['id'] == self_id or len(x['name']) < 4:
            continue
        nm = esc(x['name'])
        if nm in out and 'href' not in out.split(nm)[0][-40:]:
            out = out.replace(nm, f'<a href="../{x["id"]}/index.html">{tm(x["name"])}</a>', 1)
    return out


NAMED_FACTS = {
    'villa-wall': [('Configurations', '2-, 3- or 4-way layouts · 4 panel materials · 2 frame colors')],
    'ps-branding': [('Plaque materials', 'Cast metal, etched metal, carved high-density urethane or printed acrylic')],
}
WIDE_FACTS = ('Best for', 'Key benefit', 'Available formats', 'Configurations', 'Plaque materials')


def hero_shape(f):
    prod, setting = media_list(f)
    lead_setting = bool(setting) and bool(f['hero']) and setting[0]['src'] == f['hero']['src']
    m = (setting if lead_setting else prod or setting or [None])[0]
    if m and m.get('w') and m.get('h') and m['w'] / m['h'] > 1.25:
        return ' wide'
    return ''


def tm(s):
    """Escape and shrink trademark marks in product names."""
    return re.sub(r'([®™])', r'<sup class="tm">\1</sup>', esc(s))


def first_sentence(t):
    t = clean(t or '')
    m = re.match(r'(.{25,220}?[.!?])(\s|$)', t)
    return m.group(1) if m else cut_sentences(t, 200)


STOP = set('a an the and or for of with to in on at by its their your from as is are that this'.split())


def _words(t):
    return {re.sub(r'(s|ing|ed)$', '', w) for w in re.findall(r'[a-z]+', t.lower()) if w not in STOP and len(w) > 2}


def overlaps(a, b):
    wa, wb = _words(a), _words(b)
    return bool(wa) and len(wa & wb) / len(wa) >= 0.5


def cat_in_name(f):
    c = re.sub(r's$', '', f['cat'].lower().split()[0])
    return c in f['name'].lower()


def jump_nav(f, om, nm):
    items = [('fit', 'Overview')]
    if nm:
        items.append(('models', 'Models &amp; specs' if om or any(m.get('specs') for m in f['models']) else 'Models'))
    if option_images(f):
        items.append(('finishes', 'Finishes'))
    if not nm and ((f.get('facts') or {}).get('colors') or (f.get('facts') or {}).get('sizes')):
        items.append(('models', 'Shapes &amp; colors' if (f.get('facts') or {}).get('colors') else 'Details'))
    have = {x['type'] for x in f['downloads']}
    items += [('resources', f'Downloads ({len(f["downloads"])})' if f['downloads'] else 'Request specs')]
    items = [x for x in items if x[0] not in ('fit', 'faq')]
    links = ''.join(f'<a href="#{a}">{b}</a>' for a, b in items)
    return f'<nav class="pp-short" aria-label="Jump to">{links}</nav>'


def family_page(f, fams):
    depth = 2
    om = f['makerSlug'] == 'om-seating'
    title = f'{f["name"]} · {f["maker"]} · Cal Ergonomics'
    if len(title) > 62:
        title = f'{f["name"]} · {f["maker"]}'
    desc = meta_desc(f)
    stage, n_prod, n_set, glb = stage_html(f)
    faq_html, faq_ld = faq(f)
    models = f['models']
    nm = len(models)
    # quick facts
    facts = []
    if nm and not model_chips(f):
        facts.append((unit(f).split(' ', 1)[1].capitalize(), str(nm)))
    if om and f.get('warranty'):
        facts.append(('Warranty', re.sub(r'^(\d+)\s+year', r'\1-year', f['warranty'])))
    ratings = [int(x) for x in re.findall(r'(\d{3})\s*lbs?\b', ' '.join(f.get('features', [])))]
    if ratings:
        lo, hi = min(ratings), max(ratings)
        # keep the maker's own scope ("350 lbs. rated OM5 Series work chairs") next to the number
        sc = next((m for m in (re.match(r'\s*\d{3}\s*lbs?\s*\.?\s*rated\s+(.{3,90})$', x.strip()) for x in f.get('features', [])) if m), None)
        scope = re.sub(r'\s+', ' ', re.sub(r'\s*®\s*', '® ', sc.group(1)).replace(' ,', ',').replace(' /', '/')).strip(' .') if sc else ''
        facts.append(('Weight rating', (f'{hi} lb' if lo == hi else f'{lo}–{hi} lb, by model') + (f' · {scope}, as rated by {f["maker"]}' if scope and lo == hi else '')))
    alltext = ' '.join(f.get('features', []) + [(f.get('facts') or {}).get('intro', '')])
    nrc = re.search(r'NRC[^0-9]{0,20}(0?\.\d+)', alltext)
    if nrc:
        facts.append(('Acoustic rating', f'NRC {nrc.group(1)}, per {f["maker"]}’s test data'))
    ncol = len((f.get('facts') or {}).get('colors', []))
    nsz = len((f.get('facts') or {}).get('sizes', []))
    if False and ncol:
        facts.append(('Options', (f'{nsz} {"sizes" if any(re.search(r"\d", x) for x in f["facts"]["sizes"]) else "shapes"} · ' if nsz else '') + f'{ncol} colors'))
    if re.search(r'made in (the )?usa', alltext, re.I):
        facts.append(('Made in', 'USA'))
    if f.get('certs'):
        facts.append(('Certifications', ', '.join(c.replace(' ', '\u00a0') if len(c) < 18 else c for c in f['certs'])))
    if any(x['type'] in ('CAD', 'Revit') for x in f['downloads']):
        pass
    if not (_words(f['need']) & _words(re.sub(r'[®™]', '', f['name']))):
        facts.insert(0, ('Best for', f['need'].rstrip('.')))
    if not overlaps(benefit(f['choose']), LEDES.get(f['id']) or ''):
        facts.insert(1, ('Available formats' if f['makerSlug'] == 'people-signs' else 'Key benefit', benefit(f['choose']).rstrip('.')))
    # a few families read better with a named fact than with "Key benefit"; wording from the maker's own page
    if f['id'] in NAMED_FACTS:
        facts = [x for x in facts if x[0] != 'Key benefit'] + NAMED_FACTS[f['id']]
    facts_html = ''.join(f'<div{" class=" + chr(34) + "f-wide" + chr(34) if x[0] in WIDE_FACTS else ""}><dt>{esc(x[0])}</dt><dd>{f"<a href={chr(34)}{x[2]}{chr(34)}>{x[1]}</a>" if len(x) > 2 else esc(x[1])}</dd></div>' for x in facts)
    _fl = [feat_clean(x) for x in f.get('features', []) if not NAV_BULLET.match(x.strip())][:8]
    _fl = [x for x in _fl if x]
    _top = [x for x in _fl if not re.match(r'(?i)designed by', x)][:3]
    _rest = [x for x in _fl if x not in _top]
    feats = ''.join(f'<li>{esc(x)}</li>' for x in _fl)
    _ph = fit_photo(f) if _top else None
    _phim = (f'<figure class="hl-photo">{img_tag(_ph, f"{f["maker"]} {f["name"]} in use", "hl-img", "(max-width:700px) 92vw, 34rem")}</figure>' if _ph else '')
    _hl = []
    for x in _top:
        _sent = re.split(r'(?<=[.!?])\s+(?=[A-Z“"])', x)
        _hl.append(feat_head(_sent[0]))
        _rest += _sent[1:]
    fit_html = (f'<section class="block fit{" has-photo" if _ph else ""}" id="fit" aria-labelledby="fit-title">{_phim}<div class="hl-text"><h2 id="fit-title">Why specify it</h2><ul class="feats hl">'
                + ''.join(f'<li>{"<h3>" + esc(h) + "</h3>" if h else ""}{esc(b)}</li>' for h, b in _hl) + '</ul>'
                + (f'<p class="hl-note">{esc(_rest[0])}</p>' if len(_rest) == 1 else '')
                + (f'<details class="fit-feats"><summary>More details <span class="count">({len(_rest)})</span></summary><ul class="feats">' + ''.join(f'<li>{esc(x)}</li>' for x in _rest) + '</ul></details>' if len(_rest) > 1 else '') + '</div></section>') if _top else ''
    if f['id'] in WHY:
        # structured reasons: benefit heading, one sentence, the manufacturer source, and the family's own supporting files
        def _why_links(types):
            out = []
            for t in types:
                for d in [d for d in f['downloads'] if d['type'] == t][:2]:
                    nm = {'Certificate': re.sub(r'(?i)[_\s]*certificate.*$', '', d['label']).replace('_', ' ').strip() + ' certificate', 'Price list': 'Price list', 'Brochure': 'Brochure', 'CAD': 'CAD (DWG)', 'Revit': 'Revit', 'Spec sheet': pretty_doc(d['label']) if len(d['label']) < 40 else 'Spec sheet', 'Acoustic test': 'NRC chart' if 'chart' in d['url'].lower() else 'NRC test results', 'Materials': 'Approved materials'}.get(t, t)
                    out.append(f'<a class="textlink" href="{esc(d["url"])}" rel="noopener" target="_blank">{esc(nm)}<span class="vh"> ({file_fmt(d["url"])}, opens {esc(host(d["url"]))})</span></a>')
            return out
        _w = WHY[f['id']]
        # OM's bullets are the maker's own wording; the other lines' were scraped from page furniture, so they stay out
        _raw = [x for x in _fl if not re.match(r'(?i)designed by', x)] if om else []
        _srcs = list(dict.fromkeys(w['src'] for w in _w))
        _ph = _ph or fit_photo(f)
        _phim = (f'<figure class="hl-photo">{img_tag(_ph, f"{f["maker"]} {f["name"]} in use", "hl-img", "(max-width:700px) 92vw, 34rem")}</figure>' if _ph else '')
        _files = ' '.join(dict.fromkeys(x for w in _w for x in _why_links(w.get('links', []))))
        _src = ('' if len(_srcs) == 1 and not _raw else
                '<details class="fit-feats"><summary>Manufacturer notes &amp; sources</summary><ul class="feats">' + ''.join(f'<li>{esc(x)}</li>' for x in _raw) + '</ul>'
                + '<p class="why-src">Sources: ' + '; '.join(esc(x) for x in _srcs) + '</p></details>')
        fit_html = (f'<section class="block fit{" has-photo" if _ph else ""}" id="fit" aria-labelledby="fit-title">{_phim}<div class="hl-text"><h2 id="fit-title">Why specify it</h2><ol class="feats hl why">'
                    + ''.join(f'<li><h3>{esc(w["h"])}</h3><p>{esc(w["p"])}</p></li>' for w in _w) + '</ol>'
                    + (f'<p class="why-files"><span>Supporting files</span> {_files}</p>' if _files else '') + _src + '</div></section>')
    spaces = ''.join(f'<li><a href="{SPACE_LINKS[s]}">{esc(SPACE_NAMES[s])}</a></li>' for s in f['spaces'])
    truly_cta = ''
    if f['id'] == 'truly':
        truly_cta = '''<div class="truly-cta"><a class="textlink" href="../../catalogue/index.html#truly/tour">Take the 3D adjustment tour <span aria-hidden="true">→</span></a></div>'''
    # models section
    if om:
        models_html = om_models(f)
    else:
        models_html = other_models(f)
    gallery = ''
    gal = media_list(f)[1][:8]
    if gal:
        items = ''.join(f'<li><button type="button" class="gal-open" data-open-setting="{i}" aria-label="Open photo {i + 1} full screen">{img_tag(g, f"{f["maker"]} {f["name"]} in a setting, photo {i + 1}", "gal-img", "(max-width:700px) 90vw, 45vw")}</button></li>' for i, g in enumerate(gal))
        gallery = f'''<section class="block" id="gallery" aria-labelledby="gal-title"><h2 id="gal-title">In a setting</h2>
      <p class="fine">{esc(f["maker"])}’s photography; other pieces shown may be from other makers.</p>
      <ul class="gallery">{items}</ul></section>'''
    related = [x for x in fams if x['id'] != f['id'] and (x['makerSlug'] == f['makerSlug'] or x['cat'] == f['cat'])]
    related.sort(key=lambda x: (x['cat'] != f['cat'], x['makerSlug'] != f['makerSlug']))
    rr = related[:4]
    same_mk = bool(rr) and all(x['makerSlug'] == f['makerSlug'] for x in rr)
    same_cat = bool(rr) and all(x['cat'] == f['cat'] for x in rr)
    rel = ''.join(card(x, '../', maker=not same_mk, cat=not same_cat) for x in rr)
    rel_title = f'More from {esc(f["maker"])}' if same_mk else 'Related products'
    sources = [f['source'], f['calUrl']]
    src_html = ''.join(f'<li><a href="{esc(u)}" rel="noopener" target="_blank">{esc(u)}</a></li>' for u in dict.fromkeys([s for s in sources if s]))
    jsdata = ''
    if om:
        f['_spec'] = json.dumps({'id': f['id'], 'name': f['name'], 'maker': f['maker'], 'source': f['source'], 'models': [
            {'code': m['code'], 'group': m['group'], 'label': om_name(m), 'dims': m['dims'], 'options': m['options'], 'url': m['url'], 'fab': m.get('fab', [])} for m in models],
            'fabrics': f.get('fabrics', [])}, ensure_ascii=False, separators=(',', ':'))
        jsdata = f'<script type="application/json" id="family-data" data-src="spec.json?v={hashlib.md5(f["_spec"].encode()).hexdigest()[:8]}"></script>'
    ld = json.dumps({'@context': 'https://schema.org', '@type': 'ProductGroup', 'name': f['name'], 'brand': {'@type': 'Brand', 'name': f['maker']},
                     'description': desc, 'url': f'https://momentum408.github.io/cal-ergonomics-studio/products/{f["id"]}/',
                     **({'image': f'https://momentum408.github.io/cal-ergonomics-studio/products/{f["hero"]["src"]}'} if f['hero'] else {})}, ensure_ascii=False)
    return head(title, desc, depth) + f'''  <main id="main" class="pp" data-family="{esc(f["id"])}">
    {crumbs([("Products", "../index.html"), (f["maker"], f"../../manufacturers/{f['makerSlug']}/index.html"), (f["name"], None)])}
    <section class="pp-hero" aria-labelledby="pp-title" data-hero>
      <div class="pp-hero-media{hero_shape(f)}">{stage}</div>
      <div class="pp-hero-text">
        <h1 id="pp-title">{tm(f["name"])}</h1>
        <p class="lede">{esc(LEDES.get(f["id"]) or first_sentence(f.get("summary") or f["choose"]))}</p>
        {f'<dl class="facts">{facts_html}</dl>' if facts_html else ''}
        {model_chips(f)}
        <div class="hero-actions">{'<a class="btn" href="#builder">Configure</a>' if om else ''}<button class="btn{' ghost' if om else ''}" type="button" data-add="{esc(f["id"])}">Save to project board</button><a class="btn ghost" href="mailto:support@omcal.com?subject={esc('Quote request: ' + f['maker'] + ' ' + f['name'])}" data-quote>Request a quote</a></div>
        <div class="hero-tools{' odd' if jump_nav(f, om, nm).count('<a ') % 2 == 0 else ''}">{jump_nav(f, om, nm)}
          <details class="more-menu"><summary><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12M7 8l5-5 5 5M5 14v6h14v-6"/></svg> <span class="mm-t">Share &amp; print</span></summary><ul class="hero-links">
          <li><a class="textlink" href="mailto:support@omcal.com?subject={esc('Sample request: ' + f['maker'] + ' ' + f['name'])}">Request samples</a></li>
          <li><button class="textlink" type="button" data-compare="{esc(f['id'])}" aria-pressed="false">Compare</button></li>
          <li><button class="textlink" type="button" data-share>Share link</button></li>
          <li><button class="textlink" type="button" data-print>Print spec page</button></li>
          </ul></details></div>
        <p class="hero-msg" role="status" data-hero-msg></p>
        {truly_cta}
      </div>
    </section>
    <div class="pp-body">
      <div class="pp-main">
        {fit_html}
        {models_html}
        {option_images(f)}
        {docs_section(f, f'''<details class="fold sources-fold"><summary>Sources</summary>
          <p class="fine">Facts, files and photos come from these pages, checked {SOURCED_LABEL}. The advice above is Cal’s. If the manufacturer changes a specification, theirs counts.</p>
          <ul class="sources">{src_html}</ul></details>''')}
        {faq_html}
      </div>
    </div>
    <section class="related" aria-labelledby="rel-title"><h2 id="rel-title">{rel_title}</h2><ul class="grid">{rel}</ul></section>
    <section class="related recent" aria-labelledby="recent-title" data-recent hidden><h2 id="recent-title">Recently viewed</h2><ul class="grid" data-recent-list></ul></section>
  </main>
  <aside aria-label="Quick actions" class="sticky-buy{' has-cfg' if om else ''}" data-sticky hidden>
    <div><p>{esc(f["maker"])} · {esc(f["name"])}</p><strong data-sticky-model>{esc(("Selected: " + first_model_label(f)) if first_model_label(f) else f["name"])}</strong>{'<button type="button" class="sticky-chg" data-sticky-change>Change<span class="vh"> model</span></button>' if first_model_label(f) else ''}</div>
    {'<a class="btn sticky-cfg" href="#builder" data-cfg-name>Configure</a>' if om else ''}<button class="btn{' ghost' if om else ''}" type="button" data-add="{esc(f["id"])}"><span class="lg">Save to project board</span><span class="sm">Save</span></button>
    <a class="btn ghost" href="mailto:support@omcal.com?subject={esc('Quote request: ' + f['maker'] + ' ' + f['name'])}" data-quote><span class="lg">Request a quote</span><span class="sm">Quote</span></a>
  </aside>
  <dialog class="dimsbox" data-dims-dialog aria-labelledby="dims-title">
    <div class="lb-top"><p id="dims-title" data-dims-title>Dimensions</p><button type="button" class="lb-zoom" data-print-dims>Print</button><button type="button" class="lb-close" data-dims-close>Close</button></div>
    <div class="dims-frame" data-dims-frame></div>
    <p class="lb-caption">Outline drawn from OM’s CAD file for the base model; the numbers are OM’s published dimensions. Arms and options change the width.</p>
  </dialog>
  <dialog class="lightbox" data-lightbox-dialog aria-label="{esc(f['name'])} photos">
    <div class="lb-top"><p data-lb-count></p><button type="button" class="lb-zoom" data-lb-zoom aria-pressed="false">Zoom</button><button type="button" class="lb-close" data-lb-close>Close</button></div>
    <div class="lb-frame" data-lb-frame><img data-lb-img alt=""></div>
    <p class="lb-caption" data-lb-caption></p>
    <button type="button" class="lb-nav prev" data-lb-prev aria-label="Previous photo">‹</button><button type="button" class="lb-nav next" data-lb-next aria-label="Next photo">›</button>
  </dialog>
  {'' if not glb else ''}<dialog class="viewer3d" data-3d-dialog aria-label="{esc(f['name'])} in 3D">
    <div class="lb-top"><p>{esc(f['name'])} in 3D · drag to turn, scroll or pinch to zoom</p><button type="button" class="lb-close" data-3d-close>Close</button></div>
    <div class="v3d-bar"><label>Model <select data-3d-select>{v3d_options(glb)}</select></label><p class="fine" data-3d-note></p></div>
    <div class="v3d-frame" data-3d-frame></div>
    <p class="lb-caption">Geometry from {esc(f['maker'])}’s own 3D CAD file for each model. Upholstery is shown in a neutral dark finish and some files show the model without arms; colors, fabrics and arms are chosen in the spec. On a phone, “View in your space” places it in the room at full size.</p>
  </dialog>
  <script type="application/ld+json">{ld}</script>
  <script type="application/ld+json">{faq_ld}</script>
  {jsdata}
''' + foot(depth, '  <script src="../product.js?v=39" defer></script>\n')


DIM_LABEL = {'com': 'Customer’s own material (COM)', 'travel range (ht.)': 'Seat-height adjustment', 'travel range': 'Seat-height adjustment'}


# library cover photos that identify the product better than the first scraped image
HERO_OVERRIDE = {'lc-lighting': 'lightcorp-lighting/voyage-single-arm-desk-light-0.webp', 'erfi-connect': 'erfi-elneos-connect/page-0.webp', 'erfi-six': 'erfi-elneos-six/page-2.webp', 'glass-boards': 'glass-boards/page-0.webp', 'ab-respond': 'ab-respond/page-1.webp', 'ab-juce': 'ab-juce/page-1.webp'}


def tidy_dim(v):
    v = clean(v or '')
    v = re.sub(r'(?i)\bN/?A\s*\((?:back|seat|arm)s?\)\s*[,/;]?\s*', '', v).strip(' ,;/')
    if re.fullmatch(r'(?i)n/?a|-|—', v):
        return ''
    v = re.sub(r'(?i)\s*\((seat)\)$', '', v) if v.count('(') == 1 else v
    v = re.sub(r'(\d)\s*(?:”|"|″)+', r'\1″', v)
    v = re.sub(r'(\d+(?:\.\d+)?)″?\s*[–-]\s*(\d+(?:\.\d+)?)″', r'\1–\2″', v)
    v = re.sub(r'″\(', '″ (', v)
    return v


def cond_dim(v):
    """'27″ (w/ GSP) 28″ (w/ Turn-lock)' -> [('GSP', '27″'), ('Turn-lock', '28″')], else None."""
    parts = re.findall(r'\s*([^()]+?)\s*\(w/\s*([^)]+?)\s*\)', v or '')
    if len(parts) < 2 or re.sub(r'\s', '', ''.join(f'{x}(w/{o})' for x, o in parts)) != re.sub(r'\s', '', v):
        return None
    return [(o, x) for x, o in parts]


def first_model_label(f):
    ms = f['models']
    if len(ms) < 2:
        return ''
    return om_name(ms[0]) if ms[0].get('code') else ms[0].get('name', '')


def cmp_cell(v):
    c = cond_dim(v)
    if c:
        return '<td>' + '<br>'.join(f'<span data-dim="{esc(x)}">{esc(x)}</span> <small>{esc(o)}</small>' for o, x in c) + '</td>'
    return f'<td data-dim="{esc(v)}">{esc(v or "–")}</td>'


def om_title(m, shared=(), grouped=False):
    n = om_name(m)
    if ' — ' in n:
        code, d = n.split(' — ', 1)
        if grouped:
            norm = lambda t: re.sub(r'[^a-z]', '', t.lower())
            if norm(d) == norm(m.get('group') or ''):
                return f'{esc(code)}<span class="vh"> — {esc(d)}</span>'
            return f'{esc(code)}<small class="mcode">{esc(d[:1].upper() + d[1:])}</small>'
        lab = code
        return f'{esc(d[:1].upper() + d[1:])}<small class="mcode">{esc(lab)}</small>'
    return esc(n)


def om_name(m):
    code, grp = m['code'], m.get('group') or ''
    base = re.sub(r'\s*\(.*?\)\s*$', '', code).strip()
    paren = re.search(r'\((.*?)\)', code)
    desc = (paren.group(1) if paren else grp) or ''
    desc = re.sub(r'(?i)\b(mid|high|low)back\b', r'\1-back', desc)
    if grp and paren and len(grp) > len(desc) and desc.lower().replace('-', '').replace(' ', '') in grp.lower().replace(' ', ''):
        desc = re.sub(r'(?i)\b(mid|high|low)back\b', r'\1-back', grp)
    if m.get('label'):
        desc = m['label']
    desc = desc[:1].upper() + desc[1:].lower() if desc else ''
    return f'{base} — {desc}' if desc else base


def om_models(f):
    _codes = [om_name(m).split(' — ')[0] for m in f['models']]
    _g = {}
    for m in f['models']:
        _g.setdefault(m['group'], []).append(m)
    grouped = len(_g) > 1 and all(len(v) > 1 for v in _g.values()) and len(set(_codes)) == len(_codes)
    shared = {c for c in _codes if _codes.count(c) > 1}
    ip = os.path.join(ROOT, 'products', f['id'], '3d', 'index.json')
    dp = os.path.join(ROOT, 'products', f['id'], 'dims', 'index.json')
    g3 = load(ip) if os.path.exists(ip) else {}
    gd = load(dp) if os.path.exists(dp) else {}
    groups = {}
    for m in f['models']:
        groups.setdefault(m['group'], []).append(m)
    tabs = []
    cmp_rows = []
    for g, ms in groups.items():
        items = []
        for m in ms:
            _dl = [(a, tidy_dim(b)) for a, b in m['dims'] if tidy_dim(b)]
            _dd = {a.lower(): b for a, b in _dl}
            if any(k in _dd for k in ('overall width', 'overall height', 'seat height')):
                cmp_rows.append(f'<tr><th scope="row">{esc(om_name(m))}</th>' + ''.join(cmp_cell(_dd.get(k, '')) for k in ('overall width', 'overall depth', 'overall height', 'seat height')) + '</tr>')
            dl = [(a, tidy_dim(b)) for a, b in m['dims'] if a.lower() not in ('carton weight', 'fedex weight', 'warranty') and tidy_dim(b)]
            dd = {a.lower(): b for a, b in dl}
            key = []
            if all(k in dd for k in ('overall width', 'overall depth', 'overall height')):
                key.append(('W × D × H', f"{dd['overall width']} × {dd['overall depth']} × {dd['overall height']}"))
            for k in ('seat height',):
                if k in dd:
                    key.append(('Seat height', dd[k]))
            if not key:
                key = dl[:3]
            used = {'overall width', 'overall depth', 'overall height', 'seat height'} if len(key) > 1 or 'overall' in key[0][0].lower() else set()
            rest = [(DIM_LABEL.get(a.lower(), a), b) for a, b in dl if a.lower() not in used]
            row = lambda a, b: f'<div><dt>{"<span aria-hidden=" + chr(34) + "true" + chr(34) + ">W × D × H</span><span class=" + chr(34) + "vh" + chr(34) + ">Width × depth × height</span>" if a == "W × D × H" else esc(a)}</dt><dd data-dim="{esc(b)}">{esc(b)}</dd></div>'
            dims = ''.join(row(a, b) for a, b in key)
            _cd = [(lab, cond_dim(dd.get(k, ''))) for lab, k in (('Width', 'overall width'), ('Depth', 'overall depth'), ('Height', 'overall height'), ('Seat height', 'seat height'))]
            if any(c for _, c in _cd):
                _opts = []
                for _, c in _cd:
                    for o, _x in (c or []):
                        if o not in _opts:
                            _opts.append(o)
                _rows = ''
                for lab, c in _cd:
                    if not c and not dd.get(dict(Width='overall width', Depth='overall depth', Height='overall height').get(lab, 'seat height')):
                        continue
                    cm = dict(c) if c else {}
                    plain = dd.get(dict(Width='overall width', Depth='overall depth', Height='overall height').get(lab, 'seat height'), '')
                    _rows += f'<tr><th scope="row">{lab}</th>' + ''.join(f'<td data-dim="{esc(cm.get(o, plain))}">{esc(cm.get(o, plain))}</td>' for o in _opts) + '</tr>'
                dims = ''
                key_tbl = f'<table class="cdims"><caption class="vh">{esc(m["code"])} dimensions by base option</caption><thead><tr><th scope="col"><span class="vh">Dimension</span></th>' + ''.join(f'<th scope="col">With {esc(o)}</th>' for o in _opts) + f'</tr></thead><tbody>{_rows}</tbody></table>'
            else:
                key_tbl = ''
            _files = (f'<button class="textlink" type="button" data-dims="dims/{esc(gd[m["code"]]["file"])}" data-code="{esc(m["code"])}">Dimension drawing<span class="vh"> for {esc(m["code"])}</span></button>' if m['code'] in gd else '') + (f'<button class="textlink" type="button" data-3d data-code="{esc(m["code"])}">View in 3D<span class="vh">: {esc(m["code"])}</span></button>' if m['code'] in g3 else '')
            _lab = 'Specs &amp; files' if _files and rest else ('Files' if _files else 'Specs')
            more_dims = f'<details class="mdesc"><summary>{_lab}<span class="vh"> for {esc(m["code"])}</span></summary>{f"<dl class={chr(34)}dims{chr(34)}>" + "".join(row(a, b) for a, b in rest) + "</dl>" if rest else ""}{f"<p class={chr(34)}model-files{chr(34)}>{_files}</p>" if _files else ""}</details>' if (rest or _files) else ''
            _wide = not dims and key_tbl
            items.append(f'''<li class="model{' wide-spec' if _wide else ''}" id="m-{esc(slug(m['code']))}">
          <div class="model-img">{img_tag(m['img'], f"{f['maker']} {f['name']} {m['code']}", 'm-img', '(max-width:700px) 40vw, 14rem')}</div>
          <div class="model-text"><h3 class="model-name">{om_title(m, shared, grouped)}</h3>{'</div><div class="model-spec">' if _wide else ''}{f'<dl class="dims">{dims}</dl>' if dims else key_tbl}{more_dims}
          <p class="model-links"><button class="btn small ghost" type="button" data-pick="{esc(m['code'])}" aria-label="Select &amp; configure {esc(om_name(m))}">Select &amp; configure</button><span class="sel-state" aria-hidden="true">✓ Selected</span></p></div></li>''')
        tabs.append(f'<h3>{esc(re.sub(r"(?i)\b(mid|high|low)back\b", lambda x: x.group(1).capitalize() + "-back", g))} <span class="count">({len(ms)})</span></h3><ul class="models">{"".join(items)}</ul>')
    first = f['models'][0]
    fabrics = ''
    if first.get('fabrics'):
        fl = ''.join(f'<li>{esc(k)} <span>{v} colors</span></li>' for k, v in list(first['fabrics'].items())[:40])
        fabrics = f'''<details class="fabrics"><summary>Fabrics and materials ({len(first['fabrics'])} OM collections, grades {esc(', '.join(first.get('grades', [])))})</summary>
        <p class="muted">OM’s standard textiles for {esc(first['code'])}. Color names and swatches are on <a href="https://www.omseating.com/fabrics/" rel="noopener" target="_blank">OM’s fabric library</a>; Cal sends physical samples.</p><ul class="fablist">{fl}</ul></details>'''
    return f'''<section class="block" id="models" aria-labelledby="models-title">
      <div class="block-head"><h2 id="models-title">Models &amp; specs <span class="count">({len(f['models'])})</span></h2>
      <div class="units" role="group" aria-label="Units"><button type="button" aria-pressed="true" data-unit="in">in</button><button type="button" aria-pressed="false" data-unit="cm">cm</button></div></div>
      {f'<details class="fold cmp-specs"><summary>Compare specs</summary><div class="cmp-wrap"><table class="cmp-table"><caption class="vh">{esc(f["name"])} model dimensions</caption><thead><tr><th scope="col">Model</th><th scope="col">Width</th><th scope="col">Depth</th><th scope="col">Height</th><th scope="col">Seat height</th></tr></thead><tbody>{"".join(cmp_rows)}</tbody></table></div></details>' if len(cmp_rows) > 2 else ''}
      {''.join(tabs) if grouped else '<ul class="models">' + ''.join(t.split('<ul class="models">', 1)[1].rsplit('</ul>', 1)[0] for t in tabs) + '</ul>'}
      {fabrics}
    </section>
    <section class="block builder" id="builder" aria-labelledby="builder-title">
      <h2 id="builder-title">Configure</h2>
      <div class="builder-ui" data-builder><p class="muted">Loading the option list…</p></div>
      <noscript><p>Turn on JavaScript to build a spec, or use <a href="{esc(f['configurator'] or f['source'])}">OM’s Figure tool</a>.</p></noscript>
      {f'<p class="fine">Prefer OM’s own configurator? <a href="{esc(f["configurator"])}" rel="noopener" target="_blank">Open the Figure tool on omseating.com</a>.</p>' if f.get('configurator') else ''}
    </section>'''


def sw_label(label):
    m = re.match(r'^(.*?)[\s,]+([A-Z]{1,4}-?\d{2,5}[A-Z]?)$', label)
    if m and m.group(1):
        return f'{esc(m.group(1))} <small>{esc(m.group(2))}</small>'
    return esc(label)


def option_images(f):
    """Option groups with the maker's own images (data/option-images.json), shown as swatch grids."""
    out = ''
    mk = OPT_IMGS.get('_maker:' + f['makerSlug'])
    groups = list(OPT_IMGS.get(f['id'], []))
    if mk:
        groups += [dict(g, sub=True) for g in mk['groups']]
    opened = False
    for g in groups:
        lis = ''
        for k, it in enumerate(g['items']):
            hide = ' class="sw-x"' if k >= 12 else ''
            if it.get('img'):
                ph = f' data-photo="{it["photo"]}"' if it.get('photo') else ''
                lis += (f'<li{hide}><button type="button" class="swatch" data-swatch="{esc(it["label"])}"{ph} aria-label="{esc(it["label"])}, view larger">'
                        f'<img src="{it["img"]}" alt="" width="120" height="120" loading="lazy" decoding="async"><span>{sw_label(it["label"])}</span></button></li>')
            else:
                lis += f'<li class="swatch-text"><span>{esc(it["label"])}</span></li>'
        note = f'<p class="muted">{esc(g["note"])}</p>' if g.get('note') else ''
        if g.get('sub') and g is groups[len(groups) - len(mk['groups'])]:
            out += f'<h3 class="opt-lib">{esc(mk["title"])}</h3><p class="muted">{esc(mk["note"])}</p>'
        hx = 'h4' if g.get('sub') else 'h3'
        gname = g['group']
        if re.search(r'powder', gname, re.I):
            gname = 'Powder coat · ' + ('Upcharge' if re.search(r'upcharge|premium', gname, re.I) else 'Standard')
        noun = 'colors' if re.search(r'colou?r|powder', g['group'], re.I) else 'finishes'
        more = f'<button type="button" class="opt-more" data-sw-more>Show {len(g["items"]) - 12} more {noun}</button>' if len(g['items']) > 12 else ''
        out += f'<details class="opt-group"{" open" if not opened else ""}><summary><{hx}>{esc(gname)} <span class="count">({len(g["items"])})</span></{hx}></summary>{note}<ul class="swatches">{lis}</ul>{more}</details>'
        opened = True
    if out:
        out = f'<section class="block opt-images" id="finishes" aria-labelledby="fin-title"><h2 id="fin-title">Finishes &amp; options <span class="count">({sum(len(g["items"]) for g in groups)})</span></h2>{'<label class="fin-find"><span>Find a finish</span><input type="search" data-fin-find placeholder="Name or code" autocomplete="off"></label><p class="fine" data-fin-msg aria-live="polite"></p>' if sum(len(g['items']) for g in groups) > 30 else ''}<p class="fine">Colors vary by screen. <a class="textlink" href="mailto:support@omcal.com?subject={esc("Sample request: " + f["maker"] + " " + f["name"])}">Request samples</a></p>{out}</section>'
    return out


def common_suffix(names):
    # e.g. "Conference Table" shared by most model names in a conference-table family
    from collections import Counter
    if len(names) < 4:
        return ''
    c = Counter(' '.join(re.sub(r'[®™]', '', n).split()[-2:]) for n in names if len(n.split()) > 2)
    sfx, k = c.most_common(1)[0] if c else ('', 0)
    return sfx if k >= 3 else ''


def short_title(name, sfx):
    plain = re.sub(r'[®™]', '', name)
    if sfx and plain.endswith(' ' + sfx) and len(plain.split()) > len(sfx.split()) + 1 - 1:
        head = name[:len(name) - len(sfx)].rstrip()
        return f'{tm(head)}<span class="vh"> {esc(sfx)}</span>'
    return tm(name)


def other_models(f):
    if not f['models']:
        specs = f.get('specs') or []
        sp = ''.join(f'<div><dt>{esc(a)}</dt><dd>{esc(b)}</dd></div>' for a, b in specs)
        body = f'<dl class="dims wide">{sp}</dl>' if sp else ''
        note = ''
        if f['makerSlug'] == 'sunline':
            note = ''  # Sunline: the 'Specifications on request' card below carries the request
        fx = f.get('facts') or {}
        intro = fx.get('intro') or f.get('page_meta') or ''
        # drop the maker site's own shop instructions (cart, "click add to project", sample ordering)
        intro = ' '.join(x for x in re.split(r'(?<=[.!?])\s+', intro)
                         if not re.search(r'\b(click|add to (project|cart)|your cart|checkout|shipped out free|sign up|subscribe)\b', x, re.I))
        sw = SWATCHES.get(f['id'], {})

        fam_base = re.sub(r'[®™]', '', f['name']).split()[0].lower()

        def short(x):
            y = re.sub(r'^[^–\-|]{3,60}?\s[–\-|]\s+', '', x) if fam_base in re.sub(r'[®™]', '', x).lower() else x
            return y or x

        def chip(x, k=0):
            hide = ' class="sw-x"' if k >= 12 else ''
            if x in sw:
                return f'<li{hide}><button type="button" class="swatch" data-swatch="{esc(short(x))}" aria-label="{esc(short(x))}, view larger"><img src="{sw[x]}" alt="" width="120" height="98" loading="lazy" decoding="async"><span>{sw_label(short(x))}</span></button></li>'
            return f'<li{hide}>{esc(short(x))}</li>'
        szs, cols = fx.get('sizes', []), fx.get('colors', [])
        sizes = ''.join(chip(x) for x in szs)
        colors = ''.join(chip(x, k) for k, x in enumerate(cols))
        lst = lambda xs: 'swatches' if any(x in sw for x in xs) else 'chips plain'
        size_h = 'Sizes' if any(re.search(r'\d', short(x)) for x in szs) else 'Shapes'
        more = f'<button type="button" class="opt-more" data-sw-more>Show {len(cols) - 12} more colors</button>' if len(cols) > 12 else ''
        samples = f'<a class="textlink" href="mailto:support@omcal.com?subject={esc("Sample request: " + f["maker"] + " " + f["name"])}">Request samples</a>'
        extra = (f'<h3>{size_h} <span class="count">({len(szs)})</span></h3><ul class="{lst(szs)}">{sizes}</ul>' if sizes else '') + (f'<h3>Colors <span class="count">({len(cols)})</span></h3>{'<label class="fin-find"><span>Find a color</span><input type="search" data-fin-find placeholder="Name or code" autocomplete="off"></label><p class="fine" data-fin-msg aria-live="polite"></p>' if len(cols) > 30 else ''}<p class="fine sample-note">Colors vary by screen. {samples}</p><ul class="{lst(cols)}">{colors}</ul>{more}' if colors else '')
        if not (note or body or extra):
            return ''  # nothing to show: no empty "Details" heading
        return f'''<section class="block" id="models" aria-labelledby="models-title"><h2 id="models-title">{'Shapes &amp; colors' if fx.get('colors') else 'Planning information' if f['makerSlug'] == 'sunline' else 'Details'}</h2>{note}{body}
        {extra}</section>'''
    sfx = common_suffix([m['name'] for m in f['models']])
    items = []
    for m in f['models']:
        desc = re.sub(r'^Home\s*/\s*(?:[^/]{1,60}/\s*)*' + re.escape(m['name']) + r'\s*', '', ' '.join(m['desc'][:2]).strip())
        desc = re.sub(r'^Home\s*/\s*(?:[^/]{1,40}/\s*){1,4}', '', desc)
        desc = cut_sentences(desc, 300)
        specs = ''.join(f'<div><dt>{esc(a)}</dt><dd data-dim="{esc(b)}">{esc(b)}</dd></div>' for a, b in m['specs'][:6])
        variants = ''
        if m['variants']:
            vrows = ''.join(f'<tr><td>{esc(v["title"])}</td><td>{("$" + format(float(v["price"]), ",.0f")) if v.get("price") else "—"}</td></tr>' for v in m['variants'][:24])
            variants = f'''<details class="variants"><summary>{len(m['variants'])} sizes and public list prices</summary><table><thead><tr><th scope="col">Size / option</th><th scope="col">List price</th></tr></thead><tbody>{vrows}</tbody></table>
            <p class="fine">Public list price on {esc(host(m['url']))}, {SOURCED_LABEL}. Not a quote.</p></details>'''
        fin = ''
        if m['finishes']:
            fc = FINISH_COLORS.get(f['maker'], {})
            if any(x in fc for x in m['finishes']):
                def chip(x):
                    v = fc.get(x) or {}
                    dot = (f'<img src="{v["img"]}" alt="" width="28" height="28" loading="lazy">' if v.get('img')
                           else f'<i style="background:{esc(v["hex"])}"></i>' if v.get('hex') else '')
                    return f'<li>{dot}<span>{esc(x)}</span></li>'
                fin = f'<div class="finishes"><span>Finishes <small>({len(m["finishes"])}, colors as {esc(f["maker"])} shows them)</small></span><ul class="fin-chips">{"".join(chip(x) for x in m["finishes"][:40])}</ul></div>'
            else:
                fin = f'<p class="finishes"><span>Finishes</span> {esc(", ".join(m["finishes"][:40]))}</p>'
        items.append(f'''<li class="model" id="m-{esc(slug(m['name']))}">
          <div class="model-img">{img_tag(m['img'], f"{f['maker']} {m['name']}", 'm-img', '(max-width:700px) 40vw, 14rem')}</div>
          <div class="model-text"><h3 class="model-name">{short_title(m['name'], sfx)}</h3>{f'<dl class="dims key">{"".join(chr(60) + "div>" + chr(60) + "dt>" + esc(a) + chr(60) + "/dt>" + chr(60) + "dd data-dim=" + chr(34) + esc(b) + chr(34) + ">" + esc(b) + chr(60) + "/dd>" + chr(60) + "/div>" for a, b in m["specs"][:2])}</dl>' if m['specs'] else ''}
          <details class="mrow"><summary>About this model</summary>
          {f'<p>{esc(desc)}</p>' if desc else ''}{f'<dl class="dims">{specs}</dl>' if specs else ''}{fin}{variants}
          <p class="model-links">{'' if f['id'] in UNIT else f'<button class="textlink" type="button" data-add="{esc(f["id"])}" data-model="{esc(m["name"])}">Save {esc(m["name"])} to board</button>'}<a class="textlink" href="{esc(m['url'])}" rel="noopener" target="_blank">Manufacturer specs<span class="vh"> for {esc(m['name'])} (opens on {esc(host(m['url']))})</span> ↗</a></p></details>{f'<button class="btn small ghost mpick" type="button" data-select-model="{esc(m["name"])}" aria-label="Select model: {esc(m["name"])}">Select model</button><span class="sel-state"><span aria-hidden="true">✓ Selected</span><button type="button" class="textlink" data-view-photo>View photo <span aria-hidden="true">↑</span></button></span>' if len(f['models']) > 1 and f['id'] not in UNIT else ''}</div></li>''')
    return f'''<section class="block" id="models" aria-labelledby="models-title">
      <div class="block-head"><h2 id="models-title">{'Models &amp; specs' if any(m['specs'] for m in f['models']) else 'Models'} <span class="count">({len(f['models'])})</span></h2>
      {'<div class="units" role="group" aria-label="Units"><button type="button" aria-pressed="true" data-unit="in">in</button><button type="button" aria-pressed="false" data-unit="cm">cm</button></div>' if any(m['specs'] for m in f['models']) else ''}</div>
      {'<p class="fine">Parts of one system, specified together with your Cal rep.</p>' if f['id'] in UNIT else ''}
      <ul class="models mlist">{''.join(items)}</ul>{f'<button type="button" class="opt-more" data-models-more>Show {len(items) - 6} more models</button>' if len(items) > 6 else ''}</section>'''


def card(f, prefix, h='h3', maker=True, cat=True):
    im = img_tag(f['hero'], f'{f["maker"]} {f["name"]}', 'card-img', '(max-width:700px) 45vw, 18rem', prefix=prefix)
    if not f['hero']:
        # no photo: the card leads with the family's verified one-line fact instead of an empty placeholder
        im = f'<div class="card-fact"><p>{esc(LEDES.get(f["id"]) or f["cat"])}</p><span>Photos on request</span></div>'
    ncol = len((f.get('facts') or {}).get('colors', []))
    meta = unit(f) if f['models'] else (f'{ncol} colors' if ncol else '')
    cat = '' if not cat else f['cat']
    if cat and cat.endswith(' seating') and cat != 'Lounge & soft seating' and cat.split()[0].lower() not in f['name'].lower():
        cat = re.sub(r'\s+seating$', '', cat)
    cat = {'Guest & multi-purpose': 'Multipurpose', 'Guest & stacking': 'Stacking'}.get(cat, cat)
    if cat and cat.lower() in f['name'].lower():
        cat = ''
    meta = ' · '.join(x.replace(' models', '\u00a0models').replace(' colors', '\u00a0colors') for x in (cat, meta) if x)
    return f'''<li class="card" data-id="{esc(f['id'])}" data-cat="{esc(f['cat'])}"><a href="{prefix}{esc(f['id'])}/index.html">
      <div class="card-media">{im}</div>
      {f'<p class="card-maker">{esc(f["maker"])}</p>' if maker else ''}<{h} class="card-name">{tm(f['name'])}</{h}>{f'<p class="card-meta">{esc(meta)}</p>' if meta else ''}</a></li>'''


def library_page(fams):
    cats = sorted({f['cat'] for f in fams})
    makers = sorted({(f['makerSlug'], f['maker']) for f in fams}, key=lambda x: x[1])
    copt = ''.join(f'<option value="{esc(c)}">{esc(c)}</option>' for c in cats)
    mopt = ''.join(f'<option value="{esc(s)}">{esc(n)}</option>' for s, n in makers)
    sopt = ''.join(f'<option value="{esc(s)}">{esc(n)}</option>' for s, n in SPACE_NAMES.items())
    # Recommended: take turns across manufacturers (lead family of each line first)
    queues = {}
    for f in sorted(fams, key=lambda x: 'noimg' in img_tag(x['hero'], '', prefix='')):
        queues.setdefault(f['makerSlug'], []).append(f)
    mixed, later = [], []
    noimg = lambda x: 'noimg' in img_tag(x['hero'], '', prefix='')
    while any(queues.values()):
        for k in list(queues):
            if queues[k]:
                x = queues[k].pop(0)
                (later if noimg(x) else mixed).append(x)
    mixed += later
    cards = ''.join(card(f, '', 'h2') for f in mixed)
    total_models = sum(len(f['models']) for f in fams)
    import sections as _sec
    present = {f['cat'] for f in fams}
    genres = [(sl, nm, [c for c in cats if c in present]) for sl, nm, _d, cats in _sec.SECTIONS]
    genres = [g for g in genres if g[2]]
    gcount = {sl: sum(1 for f in fams if f['cat'] in cats) for sl, _n, cats in genres}
    gchips = ''.join(f'<a href="#g-{sl}" data-gchip="{sl}">{esc(nm)} <span>{gcount[sl]}</span></a>' for sl, nm, _c in genres)
    gjson = json.dumps([[sl, nm, cats] for sl, nm, cats in genres])
    return head('Products · Cal Ergonomics', f'Every product family Cal Ergonomics represents: {len(fams)} families and {total_models} models from 14 manufacturers, with specs, CAD and pricing sources.', 1) + f'''  <main id="main" class="lib">
    <section class="lib-head" aria-labelledby="lib-title">
      <h1 id="lib-title">Product library</h1>
      <a class="view-link" href="sections/index.html">View catalogs <span aria-hidden="true">→</span></a>
    </section>
    <form class="filters" role="search" aria-label="Filter products" data-filters>
      <label class="f-search"><span>Search</span><input type="search" name="q" placeholder="Name or model code" autocomplete="off"></label>
      <details class="f-more" data-fmore><summary>Filters <span data-fcount></span></summary><div class="f-body">
      <label><span>Space</span><select name="space"><option value="">All spaces</option>{sopt}</select></label>
      <label><span>Type</span><select name="cat"><option value="">All types</option>{copt}</select></label>
      <label><span>Manufacturer</span><select name="maker"><option value="">All manufacturers</option>{mopt}</select></label>
      <fieldset class="f-avail"><legend>Resources</legend><label class="f-check"><input type="checkbox" name="cad"> <span>CAD/Revit</span></label>
      <label class="f-check"><input type="checkbox" name="price"> <span>Published pricing</span></label></fieldset>
      </div></details>
      <button class="textlink f-clear" type="reset" hidden>Clear filters</button>
    </form>
    <div class="lib-bar"><p class="count" aria-live="polite" data-count>{len(fams)} families</p><div class="lib-tools"><button type="button" class="cmp-toggle" data-cmp-mode aria-pressed="false">Compare</button><label class="sort"><span class="vh">Sort products</span><select data-sort><option value="">By type</option><option value="featured">Featured</option><option value="az">A–Z</option><option value="maker">Manufacturer</option></select></label></div></div>
    <nav class="lib-genres" aria-label="Jump to a product type" data-genres>{gchips}</nav>
    <script>window.calGenres={gjson};</script>
    <ul class="grid lib-grid" data-grid>{cards}</ul>
    <div class="compare-bar" data-compare hidden><p><strong data-compare-n>0</strong> selected to compare</p><button class="btn" type="button" data-compare-open>Compare</button><button class="textlink" type="button" data-compare-clear>Clear</button></div>
    <dialog class="compare-dialog" aria-labelledby="cmp-title"><div class="dialog-title"><h2 id="cmp-title">Compare</h2><button class="close" type="button" data-compare-close>Close</button></div><div data-compare-body></div></dialog>
  </main>
''' + foot(1, '  <script src="library.js?v=15" defer></script>\n')


MAKER_SHORT = {
    'om-seating': 'Task, conference and guest seating', 'mergeworks': 'Acoustic panels, dividers and boards',
    'sunline': 'Workstation systems and seating', 'erfi': 'Lab and technical workstations',
    'surfaceworks': 'Commercial tables and storage', 'simii': 'Training, meeting and café tables',
    'flexxform': 'Modular lounge seating', 'lone-star-ergo': 'Height-adjustable bases, monitor arms and power',
    'lightcorp': 'Task lighting, power and desk accessories', 'people-signs': 'Signage and wayfinding',
    'shadowspec': 'Outdoor umbrellas', 'august-berres': 'Battery-powered desks, tables and power',
    'studiowise': 'Tables and desks', 'contour-design': 'Ergonomic pointing devices',
}


RES_PLURAL = {'Document': 'Other files', 'Spec sheet': 'Spec sheets', 'Price list': 'Price lists', 'Acoustic test': 'Acoustic tests', 'Certificate': 'Certificates', 'Guide': 'Guides'}
RES_ORDER = ['CAD', 'Planning symbols', 'Revit', 'Spec sheet', 'Price list', 'Materials', 'Acoustic test', 'Assembly', 'Certificate', 'Warranty', 'Sustainability', 'Brochure', 'Guide', 'Document']


def res_title(label, t, fam_name):
    """Public title for a manufacturer file: decoded, no storage hashes, no file-size tails."""
    from urllib.parse import unquote
    x = unquote(pretty_doc(label))
    hashy = re.search(r'[0-9a-f]{6}[_\s]+[0-9a-f]{16,}', x, re.I)
    x = re.sub(r'\(\s*(PDF|ZIP|DWG)\s*[\d.,]+\s*[KMG]B\s*\)', '', x, flags=re.I)
    x = re.sub(r'\b[0-9a-f]{6}\s+[0-9a-f]{32}\b|\b[0-9a-f]{16,}\b', ' ', x, flags=re.I)
    x = re.sub(r'[_]+', ' ', x)
    x = re.sub(r'\s+-\s*$|\s{2,}', ' ', x).strip(' :-–')
    head, sep, tail = x.partition(': ')
    if sep and tail.strip():
        # "RollerMouse Pro: rollermouse pro product sheet" -> "RollerMouse Pro: Product sheet"
        tl = tail.strip()
        short = head.split(' – ')[0].strip()
        for w in sorted({short, re.sub(r'\d+$', '', short).strip()}, key=len, reverse=True):
            if w and tl.lower().startswith(w.lower()):
                tl = tl[len(w):].strip(' -–')
                break
        x = f'{short}: {tl[:1].upper() + tl[1:]}' if tl else short
    elif sep:
        x = f'{head.strip()}: {t}'
    if x.endswith(':') or not re.search(r'[A-Za-z]{3}', x.split(': ')[-1]):
        x = x.rstrip(': ') + (' ' if x else '') + t.lower()
    if hashy and ': ' not in x:
        x = f'{x.split(":")[0].strip()}: {t}'
    x = re.sub(r'\s+', ' ', x).strip().replace('Rollermouse', 'RollerMouse')
    return x[:1].upper() + x[1:]


def res_meta(title, t):
    """Split language, quarter/year and repeated names out of a file title into labels, and give
    generic 'Document' files the type their own title states (Product sheet, Certificate...)."""
    meta = []
    lang = re.search(r'(?i)\b(english|german|deutsch|french|spanish)\b', title)
    if lang:
        meta.append({'deutsch': 'German'}.get(lang.group(1).lower(), lang.group(1).capitalize()))
        title = re.sub(r'(?i)\s*\b(english|german|deutsch|french|spanish)\b', '', title)
    q = re.search(r'\b(20\d\d)\s*(Q[1-4])\b', title)
    if q:
        meta.append(f'{q.group(2)} {q.group(1)}')
        title = title.replace(q.group(0), '')
    y = re.search(r'\s*\((20\d\d)\)', title)
    if y:
        meta.append(y.group(1))
        title = title.replace(y.group(0), '')
    title = re.sub(r'(?i):\s*view pdf\b', '', title)
    cur = re.search(r'(?i)\s*(\(canadian dollars\)|-\s*USD\b)', title)
    if cur:
        meta.append('Canadian dollars' if 'canad' in cur.group(1).lower() else 'US dollars')
        title = title.replace(cur.group(0), '')
    title = re.sub(r'\bCUTSHEET\b|\bCutsheet\b', 'Cut sheet', title)
    title = re.sub(r'\bPrice List\b', 'Price list', title)
    title = re.sub(r'\s+', ' ', title).strip(' :-–')
    head, sep, tail = title.partition(': ')
    if sep and re.sub(r'[^a-z0-9]', '', tail.lower()) == re.sub(r'[^a-z0-9]', '', head.lower()):
        title = head
    words = title.split()
    if sum(w.isupper() and len(w) > 3 for w in words) >= max(1, len(words) // 2):
        title = ' '.join(w.capitalize() if w.isupper() and len(w) > 3 and w not in ('BIFMA', 'LEVEL®') else w for w in words)
    low = title.lower()
    if t == 'Document':
        for k, nt in (('product sheet', 'Spec sheet'), ('cutsheet', 'Spec sheet'), ('cut sheet', 'Spec sheet'), ('photometric', 'Spec sheet'), ('certificate', 'Certificate'),
                      ('katalog', 'Brochure'), ('catalog', 'Brochure'), ('stories', 'Brochure'), ('tutorial', 'Guide'), ('guide', 'Guide'), ('general information', 'Guide')):
            if k in low:
                t = nt
                break
    if ': ' not in title and t != 'Document' and not any(w in low for w in ('certificate', 'price list', 'sheet', 'guide', 'tutorial', 'stories', 'catalog', 'katalog')):
        title = f'{title}: {t}'
    if 'katalog' in low:
        title = re.sub(r'(?i)katalog', 'Catalog', title)
        if 'German' not in meta:
            meta.append('German')
    return title[:1].upper() + title[1:], t, meta


def file_fmt(url):
    ext = os.path.splitext(urlparse(url).path)[1].lower().lstrip('.')
    return {'pdf': 'PDF', 'zip': 'ZIP', 'dwg': 'DWG', 'dxf': 'DXF', 'rfa': 'RFA', 'rvt': 'RVT', 'skp': 'SKP', 'xlsx': 'XLSX', 'xls': 'XLS', 'glb': 'GLB'}.get(ext, 'Web page')


def resources_page(fams):
    rows, types, n_fam, warn_res = [], {}, 0, []
    for f in fams:
        ds = [d for d in f['downloads'] if d.get('url', '').startswith('http')]
        if ds:
            n_fam += 1
        seen = {}
        for d in ds:
            t = d['type'] if d['type'] in RES_ORDER else 'Document'
            ti, t, meta = res_meta(res_title(d['label'], t, f['name']), t)
            fx = RES_FIX.get(d['url'])
            if fx:
                ti, t = fx.get('title', ti), fx['type']
                meta = [m for m in meta if m not in fx.get('meta', [])] + fx.get('meta', [])
            if t == 'Document' and re.search(r': Document$', ti):
                ti = ti[:-len('Document')] + ('Download package' if file_fmt(d['url']) == 'ZIP' else 'Manufacturer file')
            if t == 'Document':
                warn_res.append(f"unknown type: {f['name']}: {ti} <{d['url']}>")
            if t == 'CAD' and file_fmt(d['url']) == 'PDF':
                warn_res.append(f"CAD labelled PDF: {f['name']}: {ti}")
            kk = (ti, tuple(meta))
            seen[kk] = seen.get(kk, 0) + 1
            types[t] = types.get(t, 0) + 1
            rows.append((f, d, t, ti, meta, seen[kk]))
    # the same title twice in one family: number them, so each line is distinguishable
    dup = {}
    for r in rows:
        dup[(r[0]['id'], r[3], tuple(r[4]))] = max(dup.get((r[0]['id'], r[3], tuple(r[4])), 0), r[5])
    rows = [(f, d, t, (ti + f' ({k})' if dup[(f['id'], ti, tuple(meta))] > 1 else ti), meta) for f, d, t, ti, meta, k in rows]
    rows.sort(key=lambda r: (r[0]['maker'].lower(), r[0]['name'].lower(), RES_ORDER.index(r[2]), re.sub(r'\d+', lambda m: m.group(0).zfill(4), r[3].lower()), 'Canadian dollars' in r[4]))
    makers = sorted({f['maker']: f['makerSlug'] for f in fams}.items(), key=lambda kv: kv[0].lower())
    cats = sorted({f['cat'] for f in fams})
    lis = []
    for f, d, t, ti, meta in rows:
        fmt = file_fmt(d['url'])
        lis.append(f'<li data-m="{f["makerSlug"]}" data-t="{esc(t)}" data-c="{esc(f["cat"])}" data-q="{esc((f["name"] + " " + f["maker"] + " " + d["label"] + " " + t).lower())}">'
                   f'<span class="rs-type">{esc("Other file" if t == "Document" else t)}</span>'
                   f'<span class="rs-main"><a class="rs-title" href="{esc(d["url"])}" rel="noopener" target="_blank">{esc(ti)}<span class="vh"> ({esc(fmt)}, opens {esc(host(d["url"]))})</span></a>'
                   f'<span class="rs-for"><a href="../products/{f["id"]}/index.html">{esc(f["name"])}</a> · {esc(f["maker"])}{"".join(f" · {esc(x)}" for x in meta)}</span></span>'
                   f'<span class="rs-fmt">{esc(fmt)} <span aria-hidden="true">↗</span></span></li>')
    for w in warn_res:
        print('resources warning:', w, file=sys.stderr)
    t_opts = ''.join(f'<option value="{esc(t)}">{esc("Other files" if t == "Document" else t)} ({types[t]})</option>' for t in RES_ORDER if t in types)
    m_opts = ''.join(f'<option value="{k}">{esc(n)}</option>' for n, k in makers)
    c_opts = ''.join(f'<option value="{esc(c)}">{esc(c)}</option>' for c in cats)
    no_cad = [f for f in fams if not any(d['type'] in ('CAD', 'Revit') for d in f['downloads'])]
    return head('Resources · Cal Ergonomics', f'CAD, Revit, spec sheets, price lists and material files for {n_fam} product families Cal Ergonomics represents, linked to each manufacturer\'s own source.', 1) + f'''  <main id="main" class="lib rs">
    <div class="lib-head"><div><h1>Resources</h1><p class="lib-meta">{len(rows)} files for {n_fam} of {len(fams)} product families, linked to each manufacturer’s official source.</p></div>
      <a class="btn ghost" href="mailto:support@omcal.com?subject=CAD%20%2F%20spec%20request">Request files from a rep</a></div>
    <form class="rs-filters" data-rs role="search" aria-label="Filter resources">
      <label class="rs-q"><span class="vh">Search resources</span><input type="search" name="q" placeholder="Search by product, maker or file" autocomplete="off"></label>
      <div class="rs-quick" role="group" aria-label="File types">{''.join(f'<button type="button" data-rs-type="{esc(t)}" aria-pressed="false"{" class=" + chr(34) + "rs-x" + chr(34) if t not in ('CAD', 'Revit', 'Spec sheet', 'Price list') else ""}>{esc(RES_PLURAL.get(t, t))} <span>{types[t]}</span></button>' for t in RES_ORDER if t in types and t not in ('Document',))}<button type="button" class="rs-all" data-rs-all aria-expanded="false">More file types</button></div>
      <details class="rs-more" data-rs-more><summary>Filters</summary><div class="rs-sel">
      <label><span>File type</span><select name="t"><option value="">All types</option>{t_opts}</select></label>
      <label><span>Manufacturer</span><select name="m"><option value="">All manufacturers</option>{m_opts}</select></label>
      <label><span>Category</span><select name="c"><option value="">All categories</option>{c_opts}</select></label></div></details>
      <p class="rs-count" data-rs-count aria-live="polite">{len(rows)} files</p>
    </form>
    <ul class="rs-list" data-rs-list>{''.join(lis)}</ul>
    <div class="rs-empty" data-rs-empty hidden><p>No public files match. Many files are shared on request.</p><ul data-rs-ask></ul><p><a class="textlink" href="mailto:support@omcal.com?subject=CAD%20%2F%20spec%20request">Ask your Cal rep</a> · <a class="textlink" href="tel:+14082530985">(408) 253-0985</a></p></div>
    <script type="application/json" id="rs-fams">{json.dumps([[f['name'], f['maker'], f['makerSlug'], f['cat']] for f in fams], ensure_ascii=False).replace('</', '<\\/')}</script>
    <section class="rs-note" aria-labelledby="rs-note-h"><h2 id="rs-note-h">On request</h2>
      <p>{len(no_cad)} families have no public CAD or Revit download. Your Cal rep can request them from the manufacturer.</p>
      <details class="rs-req"><summary>Ask about files for a family</summary><ul>{''.join(f'<li><a href="mailto:support@omcal.com?subject={quote("CAD / spec request: " + f["maker"] + " " + f["name"])}&amp;body={quote("Hello Cal Ergonomics," + chr(10) + chr(10) + "Could you check whether CAD, Revit or spec files are available for " + f["maker"] + " " + f["name"] + "?" + chr(10) + "File types needed:" + chr(10) + "Project:" + chr(10))}">{esc(f["name"])}</a> <span>{esc(f["maker"])}</span></li>' for f in sorted(no_cad, key=lambda x: (x['maker'], x['name'])))}</ul></details></section>
  </main>
''' + foot(1, '''  <script>
(() => {
  const form = document.querySelector('[data-rs]'), items = [...document.querySelectorAll('[data-rs-list] li')];
  const count = document.querySelector('[data-rs-count]'), empty = document.querySelector('[data-rs-empty]');
  const ask = document.querySelector('[data-rs-ask]'), fams = JSON.parse(document.getElementById('rs-fams').textContent);
  const p = new URLSearchParams(location.search);
  for (const el of form.elements) if (el.name && p.has(el.name)) el.value = p.get(el.name);
  function apply() {
    const fd = new FormData(form), q = String(fd.get('q') || '').toLowerCase().trim().split(/\\s+/).filter(Boolean);
    let n = 0;
    for (const li of items) {
      const ok = (!fd.get('t') || li.dataset.t === fd.get('t')) && (!fd.get('m') || li.dataset.m === fd.get('m')) && (!fd.get('c') || li.dataset.c === fd.get('c')) && q.every(w => li.dataset.q.includes(w));
      li.hidden = !ok; if (ok) n++;
    }
    count.textContent = n === items.length ? `${n} files` : `${n} of ${items.length} files`;
    empty.hidden = n > 0;
    document.querySelector('.rs-note').hidden = !n; // one request path at a time: the empty state already offers it
    if (!n) {
      // name the families the visitor was looking for, each with a pre-filled request (nothing is sent automatically)
      const t = fd.get('t'), want = t ? (t === 'Document' ? 'files' : t + ' files') : 'CAD, Revit or spec files';
      const hits = fams.filter(([nm, mk, ms, ct]) => (!fd.get('m') || ms === fd.get('m')) && (!fd.get('c') || ct === fd.get('c')) && q.every(w => (nm + ' ' + mk).toLowerCase().includes(w))).slice(0, 4);
      ask.innerHTML = hits.map(([nm, mk]) => (mk = nm.startsWith(mk) ? '' : mk + ' ', `<li><a class="btn small ghost" href="mailto:support@omcal.com?subject=${encodeURIComponent('File question: ' + mk + nm)}&body=${encodeURIComponent('Hello Cal Ergonomics,\\n\\nCould you check whether ' + want + ' are available for ' + mk + nm + '?\\nProject:\\n')}">Ask about ${want.replace(/&/g, '&amp;').replace(/</g, '&lt;')} for ${nm.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</a></li>`)).join('');
    }
    const u = new URLSearchParams(); for (const [k, v] of fd) if (v) u.set(k, v);
    history.replaceState(null, '', location.pathname + (u.size ? '?' + u : ''));
  }
  const more = document.querySelector('[data-rs-more]'), all = document.querySelector('[data-rs-all]');
  if (more && (matchMedia('(min-width:701px)').matches || p.has('m') || p.has('c'))) more.open = true;
  all?.addEventListener('click', () => { const on = all.getAttribute('aria-expanded') !== 'true'; all.setAttribute('aria-expanded', String(on)); all.parentElement.classList.toggle('show-all', on); all.textContent = on ? 'Fewer file types' : 'More file types'; });
  const quick = [...document.querySelectorAll('[data-rs-type]')];
  const paint = () => { quick.forEach(b => b.setAttribute('aria-pressed', String(form.elements.t.value === b.dataset.rsType)));
    if (quick.some(b => b.classList.contains('rs-x') && b.getAttribute('aria-pressed') === 'true') && all?.getAttribute('aria-expanded') !== 'true') all.click(); };
  quick.forEach(b => b.addEventListener('click', () => { form.elements.t.value = form.elements.t.value === b.dataset.rsType ? '' : b.dataset.rsType; apply(); paint(); }));
  form.addEventListener('input', () => { apply(); paint(); }); form.addEventListener('submit', e => e.preventDefault()); apply(); paint();
})();
  </script>
''')


# Brand accent and soft card tint per line, taken from each manufacturer's own logo colours.
MK_COLORS = {
    'august-berres': ('#6d6e71', '#f1f1ef'), 'contour-design': ('#1b1b1b', '#eef0f2'),
    'erfi': ('#8ab833', '#f2f7e7'), 'flexxform': ('#3a4750', '#ecf0f2'),
    'lightcorp': ('#2b3a55', '#edf0f6'), 'lone-star-ergo': ('#d71920', '#fdeceb'),
    'mergeworks': ('#1a8fb0', '#e7f4f8'), 'om-seating': ('#6db33f', '#eff7e8'),
    'people-signs': ('#1c2a4a', '#eceff6'), 'shadowspec': ('#8e3fa0', '#f5ecf7'),
    'simii': ('#f26a21', '#fff0e6'), 'studiowise': ('#1b1b1b', '#f1f1ee'),
    'sunline': ('#ec9b2e', '#fdf3e4'), 'surfaceworks': ('#c8203a', '#f9eaed'),
}


MK_FLIP_JS = '''  <script>
// Touch screens have no hover: the corner button turns a card over, tapping the card still opens the line.
document.querySelectorAll('.mk-turn').forEach(b => b.addEventListener('click', () => b.closest('.mk-card').classList.toggle('flipped')));
  </script>
'''


def makers_page(fams):
    lis = []
    for mk, m in sorted(MAKERS.items(), key=lambda kv: kv[1]['name'].lower()):
        fs = [f for f in fams if f['makerSlug'] == mk]
        nm = sum(len(f['models']) for f in fs)
        th = next((f['hero'] for f in fs if f.get('hero')), None)
        im = img_tag(th, '', 'mk-img', '(max-width:700px) 40vw, 12rem', prefix='../products/') if th else ''
        c1, c2 = MK_COLORS.get(mk, ('#19392d', '#eef2ee'))
        nm_ = esc(m["name"])
        lis.append(f'<li class="mk-card" style="--mk:{c1};--mk-bg:{c2}"><a class="mk-flip" href="{mk}/index.html">'
                   f'<div class="mk-face mk-front"><div class="mk-media">{im}</div><div class="mk-text"><h2 class="line-name">{nm_}</h2><p class="mk-desc">{esc(MAKER_SHORT.get(mk, m["kind"]))}</p><p class="card-meta">{plural(len(fs), "family", "families")}</p></div></div>'
                   f'<div class="mk-face mk-back" aria-hidden="true"><div class="mk-plate"><img class="mk-logo" src="logos/{mk}.webp?v=c1" alt="" loading="lazy" decoding="async"></div><p class="mk-kind">{esc(m["kind"])}</p><p class="mk-open">View products <span>→</span></p></div></a>'
                   f'<button class="mk-turn" type="button" aria-hidden="true" tabindex="-1" title="Flip card"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 4 0 0 1 14-2.6M20 12a8 4 0 0 1-14 2.6M18 5v4.5h-4.5M6 19v-4.5h4.5"/></svg><span>Flip</span></button></li>')
    return head('The lines we represent · Cal Ergonomics', 'The 14 commercial furniture manufacturers Cal Ergonomics represents in Northern California and Nevada.', 1) + f'''  <main id="main">
    <section class="firm" aria-labelledby="mk-title">
      <p class="eyebrow">14 manufacturers, one rep</p>
      <h1 id="mk-title" class="h1-serif">The lines we <em>represent.</em></h1>
      <p class="lede">Explore each manufacturer’s product families and specifications.</p>
      <ul class="lines mk-grid">{''.join(lis)}</ul>
    </section>
  </main>
''' + foot(1, MK_FLIP_JS)


MK_FILTER_JS = '''  <script>
(() => {
  const pills = [...document.querySelectorAll('[data-mk-cat]')], cards = [...document.querySelectorAll('[data-mk-grid] > li')];
  const set = c => { pills.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mkCat === c))); cards.forEach(li => { li.hidden = !!c && li.dataset.cat !== c; });
    const u = new URL(location.href); c ? u.searchParams.set('c', c) : u.searchParams.delete('c'); history.replaceState(null, '', u); };
  pills.forEach(b => b.addEventListener('click', () => set(b.dataset.mkCat)));
  const c0 = new URLSearchParams(location.search).get('c'); if (c0 && pills.some(b => b.dataset.mkCat === c0)) set(c0);
})();
  </script>
'''


def maker_page(mk, fams):
    m = MAKERS[mk]
    fs = [f for f in fams if f['makerSlug'] == mk]
    cards = ''.join(card(f, '../../products/', 'h2', maker=False, cat=False) for f in fs)
    gcls = ' g3' if len(fs) in (3, 5, 6, 9) else ''
    nm = sum(len(f['models']) for f in fs)
    docs = sum(len(f['downloads']) for f in fs)
    cats = {}
    for f in fs:
        cats[f['cat']] = cats.get(f['cat'], 0) + 1
    pills = ''
    if len(cats) > 1 and len(fs) >= 5:
        pills = ('<nav class="mk-cats" aria-label="Filter by category"><button type="button" data-mk-cat="" aria-pressed="true">All <span>' + str(len(fs)) + '</span></button>'
                 + ''.join(f'<button type="button" data-mk-cat="{esc(c)}" aria-pressed="false">{esc(c)} <span>{n}</span></button>' for c, n in cats.items()) + '</nav>')
    return head(f'{m["name"]} · Manufacturers · Cal Ergonomics', m['blurb'], 2) + f'''  <main id="main" class="lib">
    {crumbs([("Manufacturers", "../index.html"), (m["name"], None)])}
    <section class="lib-head" aria-labelledby="mk-title">
      <div class="mk-id"><h1 id="mk-title">{esc(m["name"])}</h1>
      <p class="mk-sub">{esc(MAKER_SHORT.get(mk, m["kind"]))}</p>
      <p class="lib-meta mk-meta">{plural(len(fs), "family", "families")}{f" · {plural(nm, 'model')}" if nm else ""}{" · Northern California &amp; Nevada" if m['cal'] in TERRITORY else ""}</p></div>
      <p class="hero-actions"><a class="btn" href="mailto:support@omcal.com?subject={esc("Project inquiry: " + m["name"])}" aria-label="Contact a rep about {esc(m["name"])}">Contact a rep</a><a class="btn ghost" href="../../products/sections/{mk}/index.html">Scroll catalog</a>{'<a class="btn ghost" href="../../catalogue/index.html">3D Studio</a>' if mk == 'om-seating' else ''}{f'<a class="btn ghost" href="../../resources/index.html?m={mk}">Files &amp; specs · {docs}</a>' if docs else ''}<a class="textlink" href="{esc(m["site"])}" rel="noopener" target="_blank">Manufacturer website ↗</a></p>
    </section>
    {pills}
    <ul class="grid lib-grid{gcls}" data-mk-grid>{cards}</ul>
  </main>
''' + foot(2, MK_FILTER_JS if pills else '')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--media', default='/tmp/media')
    build(ap.parse_args())
