"""The parts every public page shares: the header, and what search engines and link previews read.

    python3 tools/site/shell.py            rewrite every page, sitemap.xml and robots.txt (safe to repeat)
    python3 tools/site/shell.py --check    change nothing, exit 1 if a page is out of date

The address of the site and whether it may be indexed come from tools/site/site.json. To launch: set "base" to the
production address, "index" to true, and run this once. A github.io or local address is refused for indexing, because
that copy would compete with the real site. tools/catalogue/build.py runs this after it writes its pages.
"""
import glob
import hashlib
import html
import json
import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
START = 'https://cal-ergonomics.com/start-a-project/'
# the dashboards; their server points this link at itself and shows "My projects" once someone is signed in
LOGIN = 'https://cal-portal-test.onrender.com/portal/login'
SHARE = 'assets/share/'

# Pages made to be opened from another page, or filled in by one person: never indexed, not in the sitemap.
PRIVATE = {'spaces/spec.html'}
EMBEDDED = ('catalogue/Catalogue/tours/', 'catalogue/Truly Chair Study/')

# Hand-written pages: title, description, the current menu entry.
PAGES = {
    'index.html': ('Commercial furniture by space · Cal Ergonomics',
                   'Walk through an office, clinic, lab or classroom, see the furniture in it and start a project with Cal Ergonomics, Cupertino reps for 14 manufacturers.'),
    'spaces/index.html': ('Business spaces · Cal Ergonomics',
                          'Furniture for offices, healthcare, labs, education, electronics, government and public spaces. Walk through each room and browse what is in it.'),
    'corporate/index.html': ('Corporate & technology offices · Cal Ergonomics',
                             'Scroll through a tech office and see its seating, tables, booths, cubicles and acoustic pieces, from the manufacturers Cal Ergonomics represents.'),
    'catalogue/index.html': ('3D Studio · Cal Ergonomics',
                             'Turn OM Seating chairs in 3D, choose the back, fabric, arms and base, and add the exact configuration to your project board.'),
    'spaces/spec.html': ('Selection schedule · Cal Ergonomics',
                         'A selection schedule for one space, ready to fill in and print.'),
}
STORE = {'@type': 'FurnitureStore', 'name': 'Cal Ergonomics', 'telephone': '+1-408-253-0985', 'email': 'support@omcal.com',
         'address': {'@type': 'PostalAddress', 'streetAddress': '21730 Stevens Creek Blvd, Suite 103', 'addressLocality': 'Cupertino',
                     'addressRegion': 'CA', 'postalCode': '95014', 'addressCountry': 'US'},
         'openingHours': 'Mo-Fr 09:00-17:00', 'areaServed': ['Northern California', 'Northern Nevada']}

def stamp(name):
    with open(os.path.join(ROOT, 'assets', name), 'rb') as fh:
        return hashlib.md5(fh.read()).hexdigest()[:8]


esc = lambda s: html.escape(s, quote=True)


def config():
    with open(os.path.join(ROOT, 'tools', 'site', 'site.json'), encoding='utf-8') as fh:
        c = json.load(fh)
    base, index = c['base'], c['index'] is True
    if not re.fullmatch(r'https://[a-z0-9.-]+(/[\w./-]*)?/', base):
        sys.exit(f'site.json: "base" must be an https address that ends with a slash, not {base!r}')
    if index and re.search(r'//(localhost|[\d.]+|[^/]*\.github\.io)/', base):
        sys.exit('site.json: this address is a working copy, so it must keep "index": false')
    return base, index


def pages():
    out = []
    for fp in glob.glob(os.path.join(glob.escape(ROOT), '**', '*.html'), recursive=True):
        rel = os.path.relpath(fp, ROOT).replace(os.sep, '/')
        if not rel.startswith(('portal/', 'tools/', 'docs/')):
            out.append(rel)
    return sorted(out)


# ---------- header ----------
MENU = [
    ('Products', [('products/index.html', 'Product Library'), ('products/sections/index.html', 'Product Catalog'),
                  ('catalogue/index.html#truly/tour', '3D Studio'), ('manufacturers/index.html', 'Manufacturers')]),
    ('Ideas and help', [('spaces/index.html', 'Spaces'), ('resources/index.html', 'Resources'),
                        ('showroom/index.html', 'Showroom'), ('about/index.html', 'About')]),
]


def section_of(rel):
    if rel.startswith('products/sections/'):
        return 'products/sections/index.html'
    if rel in ('corporate/index.html', 'spaces/spec.html'):
        return 'spaces/index.html'
    return rel.split('/')[0] + '/index.html' if '/' in rel else ''


def header(rel):
    up, here = '../' * rel.count('/'), section_of(rel)
    links = ''
    for title, items in MENU:
        links += f'\n      <span class="sh-group">{title}</span>'
        for to, label in items:
            path = to.split('#')[0]
            now = '' if path != here else ' aria-current="page"' if path == rel else ' aria-current="true"'
            ident = ' id="nav-model"' if rel == 'catalogue/index.html' and path == rel else ''
            href = '#' + to.split('#')[1] if ident else up + to
            links += f'\n      <a{ident} href="{href}"{now}>{label}</a>'
    extra = ' chapter-header' if rel == 'corporate/index.html' else ''
    heading = '<h1 class="catalogue-heading">3D Studio</h1>' if rel == 'catalogue/index.html' else ''
    return f'''<header class="site-head{extra}"{' data-home' if rel == 'index.html' else ''}>
    <a class="brand" href="{up}index.html">Cal <strong>Ergonomics</strong></a>{heading}
    <button class="sh-btn sh-menu" type="button" aria-expanded="false" aria-controls="main-nav">Menu</button>
    <nav aria-label="Main navigation" id="main-nav">{links}
      <a href="{LOGIN}" rel="nofollow" data-portal-link>Sign in</a>
      <a class="sh-btn sh-start" href="{START}">Start a Project</a>
    </nav>
    <a class="sh-btn sh-board" href="{up}products/index.html#project-board" aria-label="Project board"><span><span class="sh-long">Project </span>Board</span> <b>0</b></a>
  </header>'''


# ---------- what search engines and link previews read ----------
def meta(page, name):
    m = re.search(rf'<meta name="{name}" content="([^"]*)"', page)
    return html.unescape(m[1]) if m else ''


def sentence(text):
    """A description that was cut in the middle of a word ends at its last full sentence, or at a word."""
    text = re.sub(r'\s+', ' ', text).strip()
    if re.search(r'[.!?…”")]$', text):
        return text
    if len(text) < 150:
        return text + '.'
    end = max(text.rfind(c, 70) for c in ('. ', '! ', '? '))
    if end > 0:
        return text[:end + 1]
    text = text[:text.rfind(' ')]
    while re.search(r'[\s,;:–—-]$|\s(and|or|of|the|a|an|to|for|with|in|into|when|while|that|by|at|on|its|from)$', text):
        text = re.sub(r'\s*(\S+|[,;:–—-])$', '', text)
    return text + '…'


def page_url(rel, base):
    return base + re.sub(r'(^|/)index\.html$', r'\1', rel)


def ld_blocks(page):
    out = []
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
        if block.strip():
            out.append(json.loads(block))
    return out


def structured(rel, page, url, base, desc):
    """Facts that are also on the page. Never an offer, price, rating or stock level."""
    old = re.search(r'<link rel="canonical" href="([^"]*)"', page)
    was = old[1][:len(old[1]) - len(page_url(rel, ''))] if old and old[1].endswith(page_url(rel, '')) else ''
    keep, seen = [], set()
    for d in ld_blocks(page):
        kind = d.get('@type')
        if kind in ('Product', 'BreadcrumbList', 'FAQPage') and kind not in seen:
            if was:
                d = json.loads(json.dumps(d).replace(json.dumps(was)[1:-1], json.dumps(base)[1:-1]))
            if kind == 'Product':
                d['url'] = url
                if desc:
                    d['description'] = desc
            seen.add(kind)
            keep.append(d)
    ctx = {'@context': 'https://schema.org'}
    if rel in ('index.html', 'about/index.html', 'showroom/index.html'):
        keep = [{**ctx, **STORE, 'url': base}]
    if rel == 'index.html':
        keep.append({**ctx, '@type': 'WebSite', 'name': 'Cal Ergonomics', 'url': base})
    m = re.fullmatch(r'(manufacturers|products/sections)/([\w-]+)/index\.html', rel)
    if m:
        top = 'Manufacturers' if m[1] == 'manufacturers' else 'Product Catalog'
        name = html.unescape(re.search(r'<title>(.*?)</title>', page)[1]).split(' · ')[0]
        keep = [{**ctx, '@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': top, 'item': f'{base}{m[1]}/'},
            {'@type': 'ListItem', 'position': 2, 'name': name, 'item': url}]}]
    return keep


def share_image(rel):
    m = re.fullmatch(r'products/([\w-]+)/index\.html', rel)
    for name in ([f'product-{m[1]}'] if m and m[1] != 'sections' else []) + [rel.split('/')[0] if '/' in rel else 'home', 'home']:
        if os.path.exists(os.path.join(ROOT, SHARE, name + '.jpg')):
            return f'{SHARE}{name}.jpg'


OURS = re.compile(r'[ \t]*<(?:link rel="canonical"|meta (?:property="og:|name="(?:robots|twitter:)))[^>]*>[ \t]*\n?')
LD = re.compile(r'[ \t]*<script type="application/ld\+json">.*?</script>[ \t]*\n?', re.S)


def head(rel, page, base, index):
    embedded, url = rel.startswith(EMBEDDED), page_url(rel, base)
    if embedded:
        tags = ['<meta name="robots" content="noindex">']
        page = OURS.sub('', page)
        return re.sub(r'(</title>)\n?', lambda m: m[1] + '\n' + '\n'.join(tags) + '\n', page, count=1)
    title = html.unescape(re.search(r'<title>(.*?)</title>', page)[1])
    desc = sentence(meta(page, 'description'))
    if rel in PAGES:
        title, desc = PAGES[rel]
    ld = structured(rel, page, url, base, desc)
    private = rel in PRIVATE
    image = share_image(rel)
    tags = [f'<title>{html.escape(title, quote=False)}</title>', f'<meta name="description" content="{esc(desc)}">']
    if private or not index:
        tags.append('<meta name="robots" content="noindex">')
    if not private:
        name = title.split(' · ')[0]
        tags += [f'<link rel="canonical" href="{url}">',
                 f'<meta property="og:type" content="{"product" if any(d["@type"] == "Product" for d in ld) else "website"}">',
                 '<meta property="og:site_name" content="Cal Ergonomics">', f'<meta property="og:title" content="{esc(title)}">',
                 f'<meta property="og:description" content="{esc(desc)}">', f'<meta property="og:url" content="{url}">']
        if image:
            alt = f'{name}, shown by Cal Ergonomics' if 'product-' in image else 'Cal Ergonomics, commercial furniture reps in Cupertino'
            tags += [f'<meta property="og:image" content="{base}{image}">', '<meta property="og:image:width" content="1200">',
                     '<meta property="og:image:height" content="630">', f'<meta property="og:image:alt" content="{esc(alt)}">',
                     '<meta name="twitter:card" content="summary_large_image">']
        tags += ['<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False).replace('</', '<\\/') + '</script>' for d in ld]
    page = LD.sub('', OURS.sub('', page))
    page = re.sub(r'[ \t]*<meta name="description" content="[^"]*">[ \t]*\n?', '', page)
    return re.sub(r'[ \t]*<title>.*?</title>[ \t]*\n?', lambda m: ('' if m.start() and page[m.start() - 1] == '\n' else '\n') + '  ' + '\n  '.join(tags) + '\n', page, count=1)


# ---------- one page ----------
def shell(rel, page, base, index):
    page = head(rel, page, base, index)
    if rel.startswith(EMBEDDED):
        return page
    up = '../' * rel.count('/')
    css, js = f'{up}assets/shell.css?v={stamp("shell.css")}', f'{up}assets/shell.js?v={stamp("shell.js")}'
    page, n = re.subn(r'<header\b.*?</header>', lambda m: header(rel), page, count=1, flags=re.S)
    if n != 1:
        sys.exit(f'{rel}: no header to replace')
    page = re.sub(r'[ \t]*<link rel="stylesheet" href="[^"]*assets/shell\.css[^"]*">\n?', '', page)
    page = re.sub(r'[ \t]*<script src="[^"]*(?:products/site-nav|products/nav-fx|assets/shell)\.js[^"]*" defer></script>\n?', '', page)
    page = re.sub(r'\s*</head>', lambda m: f'\n  <link rel="stylesheet" href="{css}">\n</head>', page, count=1)
    page = re.sub(r'\s*</body>(?![\s\S]*</body>)', lambda m: f'\n  <script src="{js}" defer></script>\n</body>', page, count=1)
    if rel == 'catalogue/index.html' and 'data-shell' not in page:
        page = page.replace('<html lang="en"', '<html lang="en" data-shell="light"', 1)
    return page


def main(check=False):
    base, index = config()
    stale, listed = [], []

    def put(rel, text):
        fp = os.path.join(ROOT, rel)
        was = open(fp, encoding='utf-8').read() if os.path.exists(fp) else None
        if was != text:
            stale.append(rel)
            if not check:
                with open(fp, 'w', encoding='utf-8') as fh:
                    fh.write(text)

    for rel in pages():
        with open(os.path.join(ROOT, rel), encoding='utf-8') as fh:
            page = fh.read()
        put(rel, shell(rel, page, base, index))
        if rel not in PRIVATE and not rel.startswith(EMBEDDED):
            listed.append(page_url(rel, base))
    put('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + ''.join(f'  <url><loc>{html.escape(u)}</loc></url>\n' for u in sorted(listed)) + '</urlset>\n')
    path = '/' + base.split('/', 3)[3]
    # a crawler must be able to open a page to see its "noindex", so a working copy is not blocked here
    put('robots.txt', ('' if index else '# Working copy: every page says noindex. tools/site/site.json switches this at launch.\n')
        + f'User-agent: *\nDisallow: {path}portal/\n' + (f'\nSitemap: {base}sitemap.xml\n' if index else ''))
    print(f'{len(listed)} public pages at {base}, {"indexed" if index else "not indexed"}; {len(stale)} {"out of date" if check else "written"}')
    return 1 if check and stale else 0


if __name__ == '__main__':
    sys.exit(main('--check' in sys.argv))
