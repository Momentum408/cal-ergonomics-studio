"""Space-name titles in the Rosnoc style of the Corporate & Technology heading.

We only have corporate/rosnoc-heading.webp (an image of the purchased Rosnoc
face), not the font. Letters that appear in it are cut from it; the others
(B D I M S U V /) are drawn to the same geometry: cap 154 px, 22 px stroke,
flat ends, 34 px letter gap. Output: assets/titles/<slug>.webp (one line) and
<slug>-stacked.webp (two lines for long names), alpha masks used by CSS.

Run from the repo root: python3 tools/titles/make_titles.py
Needs Playwright with /usr/bin/google-chrome.
"""
import base64, io, json, asyncio
import numpy as np
from PIL import Image
from playwright.async_api import async_playwright

SRC = 'corporate/rosnoc-heading.webp'
H, GAP, SPACE, LINE_GAP = 159, 34, 124, 40
a = np.array(Image.open(SRC).convert('RGBA'))[:, :, 3]
cols = a.max(0) > 8
spans, s = [], None
for x, v in enumerate(list(cols) + [False]):
    if v and s is None: s = x
    if not v and s is not None: spans.append((s, x)); s = None
order = 'CORPORATE&TECHNOLOGY'
crops = {}
for ch, (x0, x1) in zip(order, spans):
    crops.setdefault(ch, a[:, x0:x1])
crops['U'] = crops['N'][::-1, ::-1]
crops['V'] = crops['A'][::-1, ::-1]
C = crops['C']; crops['D_bowl'] = C[:, ::-1]

def png64(m):
    b = io.BytesIO(); Image.fromarray(m.astype(np.uint8), 'L').save(b, 'PNG'); return base64.b64encode(b.getvalue()).decode()

S = 'fill="none" stroke="#000" stroke-width="22" stroke-linecap="butt" stroke-linejoin="miter"'
drawn = {  # width, svg body (centerline top y=15, mid 81, bottom 147)
    'I': (22, f'<path {S} d="M11,4V158"/>'),
    'S': (106, f'<path {S} d="M106,15H44A33,33 0 0 0 44,81H62A33,33 0 0 1 62,147H0"/>'),
    'B': (100, f'<path {S} d="M11,4V158M0,15H52A33,33 0 0 1 52,81H0M0,81H56A33,33 0 0 1 56,147H0"/>'),
    'D': (124, f'<path {S} d="M11,4V158M0,15H47A66,66 0 0 1 47,147H0"/>'),
    'M': (200, f'<path {S} d="M11,158V59.5A44.5,44.5 0 0 1 100,59.5V158M100,59.5A44.5,44.5 0 0 1 189,59.5V158"/>'),
    '/': (90, '<path fill="#000" d="M0,158L64,4H90L26,158Z"/>'),
}

def line_svg(text):
    parts, x = [], 0
    for i, ch in enumerate(text):
        if ch == ' ':
            x += SPACE - GAP; continue
        if ch in drawn:
            w, body = drawn[ch]; parts.append(f'<g transform="translate({x},0)">{body}</g>')
        else:
            m = crops[ch]; w = m.shape[1]
            parts.append(f'<image x="{x}" y="0" width="{w}" height="{H}" href="data:image/png;base64,{png64(m)}" style="filter:url(#a)"/>')
        x += w + GAP
    return parts, x - GAP

def svg(lines):
    rows, width = [], 0
    for i, t in enumerate(lines):
        p, w = line_svg(t); width = max(width, w)
        rows.append(f'<g transform="translate(0,{i * (H + LINE_GAP)})">{"".join(p)}</g>')
    height = len(lines) * H + (len(lines) - 1) * LINE_GAP
    # crops are luminance masks (white = ink): turn them into black ink with that alpha
    filt = '<filter id="a"><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0"/></filter>'
    return width, height, f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}"><defs>{filt}</defs>{"".join(rows)}</svg>'

def split(name):
    words = name.split(' ')
    if len(name) <= 12 or len(words) < 2: return [name]
    if '&' in words:  # like the Corporate title: "CORPORATE &" / "TECHNOLOGY"
        k = words.index('&') + 1
        return [' '.join(words[:k]), ' '.join(words[k:])]
    best = min(range(1, len(words)), key=lambda k: abs(len(' '.join(words[:k])) - len(' '.join(words[k:]))))
    return [' '.join(words[:best]), ' '.join(words[best:])]

async def main():
    rooms = json.load(open('tools/titles/names.json'))
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(device_scale_factor=1)
        for slug, name in rooms.items():
            for kind, lines in (('', [name.upper()]), ('-stacked', split(name.upper()))):
                w, h, s = svg(lines)
                await pg.set_viewport_size({'width': w, 'height': h})
                await pg.set_content(f'<style>html,body{{margin:0;background:transparent}}svg{{display:block}}</style>{s}')
                png = await pg.screenshot(omit_background=True, clip={'x': 0, 'y': 0, 'width': w, 'height': h})
                im = Image.open(io.BytesIO(png)).convert('RGBA')
                alpha = im.split()[3]
                mask = Image.merge('RGBA', (Image.new('L', im.size, 0),) * 3 + (alpha,))
                mask.save(f'assets/titles/{slug}{kind}.webp', 'WEBP', lossless=True)
                out[slug + kind] = [w, h, len(lines)]
        await b.close()
    print(json.dumps(out))

asyncio.run(main())
