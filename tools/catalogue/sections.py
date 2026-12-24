import re
"""Scroll catalogues, one per product section (products/sections/<slug>/index.html).

Same idea as the Chairs/Booths catalogue in catalogue/index.html: a sticky stage, one product family
per stop, the maker's name behind the product, a rail of names and arrows. Page scroll moves the lineup.
Called from build.py after the family pages are written; uses only data build.py already has.
"""
import json
import os

SECTIONS = [
    ('seating', 'Seating', 'Task, executive, conference, guest and intensive-use chairs and stools.',
     ['Task seating', 'Executive seating', 'Conference seating', 'Collaborative seating', 'Guest & stacking seating',
      'Guest & multi-purpose seating', 'Intensive-use seating', 'Stools']),
    ('lounge', 'Lounge seating', 'Lounge chairs, sofas, benches, ottomans and modular soft seating.', ['Lounge & soft seating']),
    ('tables', 'Tables', 'Conference, café, training, media and occasional tables.', ['Tables']),
    ('desks', 'Desks & workstations', 'Height-adjustable desks, executive desks, workstation systems and storage.',
     ['Desks & height-adjustable', 'Workstations & systems', 'Storage']),
    ('acoustics', 'Acoustics & booths', 'Baffles, clouds, wall panels, tiles and private booths.', ['Acoustics', 'Booths & pods']),
    ('privacy', 'Privacy & boards', 'Desk dividers, panel extenders, room dividers, whiteboards and tackboards.',
     ['Privacy & division', 'Display boards']),
    ('power', 'Power & lighting', 'Desktop power, cable management, task lighting and ergonomic accessories.',
     ['Power & cable', 'Lighting', 'Ergonomic accessories']),
    ('lab', 'Lab & technical', 'ESD workstations, lab furniture, test systems and training benches.', ['Lab & technical']),
    ('signage', 'Signage', 'Wayfinding, ADA, donor recognition, branding and experiential graphics.', ['Signage']),
    ('outdoor', 'Outdoor', 'Outdoor tables, seating and site furniture.', ['Outdoor']),
]
# the 3D seating catalogue (Truly thread) keeps its own sections; link to them from the picker
CATALOGUE_3D = [('chairs', 'Chairs in 3D'), ('tables', 'Tables in 3D'), ('lounge', 'Lounge in 3D'),
                ('cubicles', 'Cubicles in 3D'), ('booths', 'Booths in 3D')]


def section_of(cat):
    for slug, _, _, cats in SECTIONS:
        if cat in cats:
            return slug
    return None


IX_PICK = {'tables': 'sw-conference', 'desks': 'ls-bases', 'power': 'ls-power', 'privacy': 'enclave-desk-dividers', 'signage': 'ps-wayfinding', 'lounge': 'ff-lounge'}


def short_text(f):
    import re
    ch = re.sub(r'^Choose\s+.{2,60}?\s+(?:for|when you want|when|if you need|to get|to)\s+(?:its\s+|their\s+)?', '', f.get('choose') or '')
    ch = ch[:1].upper() + ch[1:] if ch != (f.get('choose') or '') else ''
    if not ch and (f.get('choose') or '').startswith('Choose '):
        ch = re.sub(r'^Choose\s+' + re.escape(f['maker']) + r'\s*|^Choose\s+', '', f['choose'])
        ch = ch[:1].upper() + ch[1:]
    for t in (ch, f.get('summary'), f.get('need')):
        t = re.sub(r'\s+', ' ', t or '').strip()
        m = re.match(r'(.{20,170}?[.!?])(\s|$)', t)
        if m:
            return m.group(1)
    return (f.get('choose') or '').split('. ')[0][:170]


def best_image(f, media_list):
    prod, setting = media_list(f)
    if prod:
        return prod[0]  # the family's hero cut-out (media_list puts it first)
    return setting[0] if setting else None


def cat_order(f):
    for k, (_, _, _, cats) in enumerate(SECTIONS):
        if f['cat'] in cats:
            return (k, cats.index(f['cat']))
    return (99, 0)


# lead products for each maker catalogue (the OM one opens like the 3D catalogue: Truly first)
MAKER_LEAD = {'om-seating': ['truly', 'yes', 'om5-active', 'werksy', 'lorien']}


def build(fams, media_list, head, foot, esc, out_root, srcset, makers=None):
    makers = makers or {}
    mk_by = {mk: sorted([f for f in fams if f.get('makerSlug') == mk],
                        key=lambda f: ((MAKER_LEAD.get(mk, []).index(f['id']) if f['id'] in MAKER_LEAD.get(mk, []) else 99),) + cat_order(f) + (f['name'].lower(),))
             for mk in makers}
    mk_by = {k: v for k, v in mk_by.items() if v}
    global MAKER_LIST
    MAKER_LIST = [(mk, makers[mk]['name'], len(v)) for mk, v in sorted(mk_by.items(), key=lambda kv: makers[kv[0]]['name'].lower())]
    by = {s[0]: [] for s in SECTIONS}
    for f in fams:
        s = section_of(f['cat'])
        if s:
            by[s].append(f)
    missing = [f['id'] for f in fams if not section_of(f['cat'])]
    if missing:
        raise SystemExit(f'families with no section: {missing}')
    base = os.path.join(out_root, 'sections')
    os.makedirs(base, exist_ok=True)
    for slug, title, blurb, cats in SECTIONS:
        items = by[slug]
        items.sort(key=lambda f: (cats.index(f['cat']), f['maker'], f['name']))
        d = os.path.join(base, slug)
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as fh:
            fh.write(page(slug, title, blurb, items, by, media_list, head, foot, esc, srcset))
    for mk, items in mk_by.items():
        assert mk not in by, mk
        m = makers[mk]
        d = os.path.join(base, mk)
        os.makedirs(d, exist_ok=True)
        blurb = f'Every {m["name"]} product family Cal Ergonomics represents, one per stop.'
        with open(os.path.join(d, 'index.html'), 'w', encoding='utf-8') as fh:
            fh.write(page(mk, m['name'], blurb, items, by, media_list, head, foot, esc, srcset, maker=dict(m, slug=mk)))
    with open(os.path.join(base, 'index.html'), 'w', encoding='utf-8') as fh:
        fh.write(index_page(by, media_list, head, foot, esc, srcset, mk_by))
    return {**{k: len(v) for k, v in by.items()}, 'makers': len(mk_by)}


MAKER_LIST = []


def picker(current, by, esc):
    opts = ''.join(f'<option value="../{s}/index.html"{" selected" if s == current else ""}>{esc(t)}{"" if s == current else f" ({len(by[s])})"}</option>'
                   for s, t, _, _ in SECTIONS)
    optsm = ''.join(f'<option value="../{mk}/index.html"{" selected" if mk == current else ""}>{esc(nm)}{"" if mk == current else f" ({k})"}</option>'
                    for mk, nm, k in MAKER_LIST)
    opts3d = ''.join(f'<option value="../../../catalogue/index.html{"" if k == "chairs" else "?category=" + k}">{esc(t)}</option>' for k, t in CATALOGUE_3D)
    return (f'<label class="sc-pick"><span class="sc-pick-l">Catalog</span><select data-sc-pick aria-label="Choose a product catalog">'
            f'<optgroup label="Product sections">{opts}</optgroup><optgroup label="Manufacturers">{optsm}</optgroup><optgroup label="OM Seating 3D Studio">{opts3d}</optgroup></select></label>')


def cat_label(c):
    return re.sub(r' seating$', '', c)


def page(slug, title, blurb, items, by, media_list, head, foot, esc, srcset, maker=None):
    n = len(items)
    data, figs, rail, cards = [], [], [], []
    for i, f in enumerate(items):
        m = best_image(f, media_list)
        kind = m['kind'] if m else 'none'
        alt = f'{f["maker"]} {f["name"]}'
        if m:
            src = '../../' + m['src']
            ss = srcset(m, '../../', '(max-width:700px) 86vw, 46vw')
            # every stop sits in the viewport (stacked, moved by transform), so only the first ones load now;
            # sections.js fills in src/srcset as the lineup nears each product
            if i <= 1:
                img = (f'<img src="{src}"{ss} width="{m["w"]}" height="{m["h"]}" alt="{esc(alt)}"'
                       f'{" fetchpriority=\"high\"" if i == 0 else ""} decoding="async">')
            else:
                img = (f'<img data-src="{src}"{ss.replace(" srcset=", " data-srcset=")} width="{m["w"]}" height="{m["h"]}" alt="{esc(alt)}" decoding="async">')
        else:
            img = f'<span class="sc-noimg">{esc(f["name"])}<small>Photos on request from {esc(f["maker"])}</small></span>'
        figs.append(f'<figure class="sc-item {kind}" data-i="{i}" aria-hidden="{"false" if i == 0 else "true"}">{img}</figure>')
        rail.append(f'<button type="button" data-go="{i}" aria-current="{"true" if i == 0 else "false"}">{esc(f["name"])}</button>')
        facts = []
        if f['models']:
            facts.append(f'{len(f["models"])} {"models" if f["maker"] == "OM Seating" else "items"}')
        if any(x['type'] in ('CAD', 'Revit') for x in f['downloads']):
            facts.append('CAD/Revit')
        if os.path.exists(os.path.join(os.path.dirname(__file__), '..', '..', 'products', f['id'], '3d', 'index.json')):
            facts.append('3D view')

        data.append({'id': f['id'], 'name': f['name'], 'maker': f['maker'], 'cat': f['cat'], 'src': f.get('source') or '',
                     'text': re.sub(r'(\d) (lb|lbs|in|mm|cm|ft|year)\b', '\\1\u00a0\\2', short_text(f)), 'facts': facts[:3]})
        cimg = (f'<img src="{src}" alt="" width="{m["w"]}" height="{m["h"]}" loading="lazy" decoding="async">' if m else '')
        cards.append(f'<li><a href="../../{f["id"]}/index.html"><span class="sc-c-img">{cimg}</span><span class="sc-c-maker">{esc(f["maker"])}</span>'
                     f'<span class="sc-c-name">{esc(f["name"])}</span></a></li>')
    first = data[0]
    others = ''.join(f'<li><a href="../{s}/index.html">{esc(t)} <span>{len(by[s])}</span></a></li>' for s, t, _, _ in SECTIONS if s != slug)
    if maker:
        others = ''.join(f'<li><a href="../{mk}/index.html">{esc(nm)} <span>{k}</span></a></li>' for mk, nm, k in MAKER_LIST if mk != slug) + others
    cats = []
    for d in data:
        if d['cat'] not in cats:
            cats.append(d['cat'])
    if maker:
        pills = ''.join(f'<button type="button" data-sc-cat-go="{esc(c)}" aria-pressed="{"true" if c == first["cat"] else "false"}">{esc(cat_label(c))}</button>' for c in cats) if len(cats) > 1 else ''
        bar_right = (f'<div class="sc-mk"><span class="sc-mk-name">{esc(maker["name"])}</span>'
                     + (f'<nav class="sc-cats" aria-label="Jump to a category">{pills}</nav>' if pills else '') + '</div>')
        backdrop = f'<div class="sc-backdrop" aria-hidden="true" style="--ch:{max(6, len(maker["name"]))}">{esc(maker["name"])}</div>'
        kicker = esc(first['cat'])
        pre = f'{esc(maker["name"])} catalog: '
        count = f'1 / {n}'
        src_link = (f'<a class="textlink sc-src" data-sc-src href="{esc(first["src"])}" rel="noopener" target="_blank">{esc(maker["name"])} product page ↗</a>'
                    if first['src'] else '')
        extra3d = ('<a class="textlink sc-src" href="../../../catalogue/index.html">Open the OM Seating 3D Studio →</a>' if slug == 'om-seating' else '')
    else:
        bar_right = backdrop = src_link = extra3d = ''
        kicker = f"{esc(first['maker'])} · {esc(cat_label(first['cat']))}"
        pre = f'{esc(title)}: '
        count = f'1 of {n}'
    js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    desc = (f'{title} catalog: {n} product famil{"y" if n == 1 else "ies"} from Cal Ergonomics, Northern California. {blurb}' if maker else
            f'{title} Cal Ergonomics represents: {n} product families from {len({f["maker"] for f in items})} manufacturers. {blurb}')
    return head(f'{title} catalog · Cal Ergonomics', desc, 3) + f'''  <main id="main" class="sc{" sc-m" if maker else ""}">
    <section class="sc-journey" style="--n:{n}" aria-label="{esc(title)} catalog" data-sc{" data-mode=\"maker\"" if maker else ""}>
      <div class="sc-stage">
        <div class="sc-bar">{picker(slug, by, esc)}{bar_right}<a class="sc-grid-link" href="#all"><span aria-hidden="true">▦</span> View grid</a></div>
        <div class="sc-exhibit">
          <div class="sc-scene">{backdrop}<div class="sc-lineup">{''.join(figs)}</div></div>
          <div class="sc-story" aria-live="polite">
            <p class="kicker" data-sc-cat>{kicker}</p>
            <h1 class="sc-name"><span class="sc-h1-pre">{pre}</span><span data-sc-name>{re.sub(r'([®™])', r'<sup class="tm">\1</sup>', esc(first['name']))}</span></h1>
            <p class="sc-text" data-sc-text>{esc(first['text'])}</p>
            <ul class="sc-facts" data-sc-facts>{''.join(f'<li>{esc(x)}</li>' for x in first['facts'])}</ul>
            <div class="sc-actions">
              <a class="btn" data-sc-link href="../../{first['id']}/index.html">View product <span aria-hidden="true">→</span></a>
              <button class="btn ghost" type="button" data-sc-add="{first['id']}">Save to board</button>
            </div>{f'<p class="sc-links">{src_link}{extra3d}</p>' if src_link or extra3d else ''}
          </div>
        </div>
        <div class="sc-rail">
          <div class="sc-progress"><span data-sc-count>{count}</span><span class="sc-line"><i data-sc-line></i></span></div>
          <label class="sc-jump"><span class="vh">Jump to product</span><select data-sc-jump>{''.join(f'<option value="{i}">{esc(f["name"])}</option>' for i, f in enumerate(items))}</select></label>
          <nav class="sc-names" aria-label="Choose a product">{''.join(rail)}</nav>
          <div class="sc-arrows"><button type="button" data-sc-step="-1" aria-label="Previous product">←</button><button type="button" data-sc-step="1" aria-label="Next product">→</button></div>
        </div>
      </div>
      <script type="application/json" data-sc-data>{js}</script>
    </section>
    <section class="sc-after">
      <div class="sc-intro">
        <h2>Need help choosing?</h2>
        <p>Cal Ergonomics represents these lines in Northern California. See many of them in our Cupertino showroom.</p>
        <p><a class="btn" href="https://cal-ergonomics.com/start-a-project/">Request a quote</a> <a class="btn ghost" href="../../../showroom/index.html">Visit the showroom</a></p>
      </div>
      <h2 class="sc-all-title" id="all">All {n} {esc(title if maker else title.lower())} families</h2>
      <ul class="sc-cards">{''.join(cards)}</ul>
      <h2 class="sc-all-title">Other catalogs</h2>
      <ul class="sc-others">{others}<li><a href="../../../catalogue/index.html">OM Seating 3D Studio</a></li><li><a href="../../index.html">Full product library</a></li></ul>{f'<p class="sc-mk-more"><a class="textlink" href="../../../manufacturers/{slug}/index.html">About {esc(title)} at Cal Ergonomics →</a></p>' if maker else ''}
    </section>
  </main>
''' + foot(3, '<script src="../../sections.js?v=11" defer></script>')


def cover(key, m, srcset):
    """Catalog covers are art-directed in data/catalog-covers.json (one in-use photo per cover, its own
    focal point); covers without a suitable manufacturer photo fall back to the family's full cut-out."""
    c = COVERS.get(key)
    if c:
        m = dict(c, kind='photo')
    if not m:
        return '<span class="sc-ix-ph">Factory photos on request</span>'
    pos = f' style="object-position:{c["pos"]}"' if c and c.get('pos', '50% 50%') != '50% 50%' else ''
    return f'<img src="../{m["src"]}"{srcset(m, "../", "(max-width:700px) 44vw, 22vw")} width="{m["w"]}" height="{m["h"]}" alt="" loading="lazy" decoding="async" class="{m["kind"]}"{pos}>'


COVERS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'catalog-covers.json')))


def index_page(by, media_list, head, foot, esc, srcset, mk_by=None):
    rows, mrows = [], []
    for mk, nm, k in MAKER_LIST:
        f = next((x for x in mk_by[mk] if best_image(x, media_list)), mk_by[mk][0])
        m = best_image(f, media_list)
        img = cover('m:' + mk, m, srcset)
        mrows.append(f'<li><a href="{mk}/index.html"><span class="sc-ix-img">{img}</span><span class="sc-ix-name">{esc(nm)}</span>'
                     f'<span class="sc-ix-n">{k} {"family" if k == 1 else "families"}</span></a></li>')
    for s, t, blurb, _ in SECTIONS:
        f = next((x for x in by[s] if x['id'] == IX_PICK.get(s)), by[s][0])
        m = best_image(f, media_list)
        img = cover('s:' + s, m, srcset)
        rows.append(f'<li><a href="{s}/index.html"><span class="sc-ix-img">{img}</span><span class="sc-ix-name">{esc(t)}</span>'
                    f'<span class="sc-ix-n">{len(by[s])} families</span></a></li>')
    return head('Product Catalog · Cal Ergonomics', 'Scroll catalogs for every product section and each of the 14 manufacturers Cal Ergonomics represents.', 2) + f'''  <main id="main" class="lib sc-ix">
    <div class="lib-head"><h1>Product Catalog</h1><a class="view-link" href="../index.html">Product Library <span aria-hidden="true">→</span></a></div>
    <h2 class="sc-ix-h">By product type</h2>
    <ul class="sc-ix-grid">{''.join(rows)}</ul>
    <h2 class="sc-ix-h" id="manufacturers">By manufacturer</h2>
    <ul class="sc-ix-grid">{''.join(mrows)}</ul>

  </main>
''' + foot(2)
