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


def build(fams, media_list, head, foot, esc, out_root, srcset):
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
    with open(os.path.join(base, 'index.html'), 'w', encoding='utf-8') as fh:
        fh.write(index_page(by, media_list, head, foot, esc, srcset))
    return {k: len(v) for k, v in by.items()}


def picker(current, by, esc):
    opts = ''.join(f'<option value="../{s}/index.html"{" selected" if s == current else ""}>{esc(t)} ({len(by[s])})</option>'
                   for s, t, _, _ in SECTIONS)
    opts3d = ''.join(f'<option value="../../../catalogue/index.html{"" if k == "chairs" else "?category=" + k}">{esc(t)}</option>' for k, t in CATALOGUE_3D)
    return (f'<label class="sc-pick"><span class="vh">Catalogue</span><select data-sc-pick aria-label="Choose a product catalogue">'
            f'<optgroup label="Product sections">{opts}</optgroup><optgroup label="OM Seating 3D catalogue">{opts3d}</optgroup></select></label>')


def page(slug, title, blurb, items, by, media_list, head, foot, esc, srcset):
    n = len(items)
    data, figs, rail, cards = [], [], [], []
    for i, f in enumerate(items):
        m = best_image(f, media_list)
        kind = m['kind'] if m else 'none'
        alt = f'{f["maker"]} {f["name"]}'
        if m:
            src = '../../' + m['src']
            ss = srcset(m, '../../', '(max-width:700px) 86vw, 46vw')
            img = (f'<img src="{src}"{ss} width="{m["w"]}" height="{m["h"]}" alt="{esc(alt)}"'
                   f'{" loading=\"lazy\"" if i > 1 else " fetchpriority=\"high\""} decoding="async">')
        else:
            img = f'<span class="sc-noimg">{esc(f["name"])}<small>Photos on request from {esc(f["maker"])}</small></span>'
        figs.append(f'<figure class="sc-item {kind}" data-i="{i}" aria-hidden="{"false" if i == 0 else "true"}">{img}</figure>')
        rail.append(f'<button type="button" data-go="{i}" aria-current="{"true" if i == 0 else "false"}">{esc(f["name"])}</button>')
        facts = []
        if f['models']:
            facts.append(f'{len(f["models"])} {"models" if f["maker"] == "OM Seating" else "items"}')
        if any(x['type'] in ('CAD', 'Revit') for x in f['downloads']):
            facts.append('CAD / Revit')
        if os.path.exists(os.path.join(os.path.dirname(__file__), '..', '..', 'products', f['id'], '3d', 'index.json')):
            facts.append('3D view')

        data.append({'id': f['id'], 'name': f['name'], 'maker': f['maker'], 'cat': f['cat'],
                     'text': re.sub(r'(\d) (lb|lbs|in|mm|cm|ft|year)\b', '\\1\u00a0\\2', short_text(f)), 'facts': facts[:3]})
        cimg = (f'<img src="{src}" alt="" width="{m["w"]}" height="{m["h"]}" loading="lazy" decoding="async">' if m else '')
        cards.append(f'<li><a href="../../{f["id"]}/index.html"><span class="sc-c-img">{cimg}</span><span class="sc-c-maker">{esc(f["maker"])}</span>'
                     f'<span class="sc-c-name">{esc(f["name"])}</span></a></li>')
    first = data[0]
    others = ''.join(f'<li><a href="../{s}/index.html">{esc(t)} <span>{len(by[s])}</span></a></li>' for s, t, _, _ in SECTIONS if s != slug)
    js = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    desc = f'{title} Cal Ergonomics represents: {n} product families from {len({f["maker"] for f in items})} manufacturers. {blurb}'
    return head(f'{title} catalogue · Cal Ergonomics', desc, 3) + f'''  <main id="main" class="sc">
    <section class="sc-journey" style="--n:{n}" aria-label="{esc(title)} catalogue" data-sc>
      <div class="sc-stage">
        <div class="sc-bar">{picker(slug, by, esc)}<a class="sc-grid-link" href="#all"><span aria-hidden="true">▦</span> View grid</a></div>
        <div class="sc-exhibit">
          <div class="sc-scene"><div class="sc-lineup">{''.join(figs)}</div></div>
          <div class="sc-story" aria-live="polite">
            <p class="kicker" data-sc-cat>{esc(first['maker'])} · {esc(re.sub(r' seating$', '', first['cat']))}</p>
            <h1 class="sc-name"><span class="sc-h1-pre">{esc(title)}: </span><span data-sc-name>{re.sub(r'([®™])', r'<sup class="tm">\1</sup>', esc(first['name']))}</span></h1>
            <p class="sc-text" data-sc-text>{esc(first['text'])}</p>
            <ul class="sc-facts" data-sc-facts>{''.join(f'<li>{esc(x)}</li>' for x in first['facts'])}</ul>
            <div class="sc-actions">
              <a class="btn" data-sc-link href="../../{first['id']}/index.html">View product <span aria-hidden="true">→</span></a>
              <button class="btn ghost" type="button" data-sc-add="{first['id']}">Save to board</button>
            </div>
          </div>
        </div>
        <div class="sc-rail">
          <div class="sc-progress"><span data-sc-count>1 of {n}</span><span class="sc-line"><i data-sc-line></i></span></div>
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
        <p><a class="btn" href="https://cal-ergonomics.com/start-a-project/">Request quote</a> <a class="btn ghost" href="../../../showroom/index.html">Visit the showroom</a></p>
      </div>
      <h2 class="sc-all-title" id="all">All {n} {esc(title.lower())} families</h2>
      <ul class="sc-cards">{''.join(cards)}</ul>
      <h2 class="sc-all-title">Other catalogues</h2>
      <ul class="sc-others">{others}<li><a href="../../../catalogue/index.html">OM Seating 3D catalogue</a></li><li><a href="../../index.html">Full product library</a></li></ul>
    </section>
  </main>
''' + foot(3, '<script src="../../sections.js?v=7" defer></script>')


def index_page(by, media_list, head, foot, esc, srcset):
    rows = []
    for s, t, blurb, _ in SECTIONS:
        f = next((x for x in by[s] if x['id'] == IX_PICK.get(s)), by[s][0])
        m = best_image(f, media_list)
        img = (f'<img src="../{m["src"]}"{srcset(m, "../", "(max-width:700px) 44vw, 22vw")} width="{m["w"]}" height="{m["h"]}" alt="" loading="lazy" decoding="async" class="{m["kind"]}">' if m else '')
        rows.append(f'<li><a href="{s}/index.html"><span class="sc-ix-img">{img}</span><span class="sc-ix-name">{esc(t)}</span>'
                    f'<span class="sc-ix-n">{len(by[s])} families</span></a></li>')
    return head('Product catalogues · Cal Ergonomics', 'Scroll catalogues for every product section Cal Ergonomics represents.', 2) + f'''  <main id="main" class="lib sc-ix">
    <div class="lib-head"><h1>Catalogues</h1><nav class="view-switch" aria-label="View"><a href="../index.html">All products</a><a aria-current="page" href="index.html">Catalogues</a></nav></div>
    <ul class="sc-ix-grid">{''.join(rows)}</ul>

  </main>
''' + foot(2)
