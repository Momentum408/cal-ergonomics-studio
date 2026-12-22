"""Build assets/rosnoc-cal.woff2: a small caps-only web font in the Rosnoc style.

We have no Rosnoc font file, only corporate/rosnoc-heading.webp. This reuses the
glyphs of make_titles.py (letters cut from that image plus the drawn ones), adds
F, W and 3, renders each at 4x, traces it with potrace and writes a CFF font.
Lowercase maps to the same capitals. Used for the menu.

Run from the repo root: python3 tools/titles/make_font.py [--bold]
--bold thickens every stroke (about 1.4x) and writes assets/rosnoc-cal-bold.woff2.
Needs Playwright with /usr/bin/google-chrome, potracer and fonttools.
"""
import io, sys, asyncio, importlib.util
from scipy import ndimage
BOLD = '--bold' in sys.argv
import numpy as np, potrace
from PIL import Image
from playwright.async_api import async_playwright
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.ttLib import TTFont

sys.argv = ['x']
spec = importlib.util.spec_from_file_location('mt', 'tools/titles/make_titles.py')
src = open('tools/titles/make_titles.py').read().split('async def main')[0]
mt = {}
exec(compile(src, 'make_titles', 'exec'), mt)
S = mt['S']
mt['drawn'].update({
    'F': (96, f'<path {S} d="M11,4V158M0,15H96M0,81H80"/>'),
    'W': (200, f'<path {S} d="M11,4V101.5A44.5,44.5 0 0 0 100,101.5V4M100,101.5A44.5,44.5 0 0 0 189,101.5V4"/>'),
    '3': (92, f'<path {S} d="M0,15H52A33,33 0 0 1 52,81H14M14,81H56A33,33 0 0 1 56,147H0"/>'),
})
CHARS = 'ABCDEFGHILMNOPRSTUVWY3&/'
UPM, CAP_PX, BASE_PX, K = 1000, 154, 158, 4
SC = 700 / CAP_PX  # cap height 700 units

async def bitmaps():
    out = {}
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(device_scale_factor=K)
        for ch in CHARS:
            w, h, s = mt['svg']([ch])
            await pg.set_viewport_size({'width': w, 'height': h})
            await pg.set_content(f'<style>html,body{{margin:0;background:#fff}}svg{{display:block}}</style>{s}')
            png = await pg.screenshot(clip={'x': 0, 'y': 0, 'width': w, 'height': h})
            g = np.array(Image.open(io.BytesIO(png)).convert('L'))
            ink = g < 128
            if BOLD:  # grow each stroke by 4.5 px a side at 1x (22 px -> about 31 px)
                r = int(4.5 * K); yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
                ink = ndimage.binary_dilation(np.pad(ink, r), structure=xx * xx + yy * yy <= r * r)[r:-r, r:-r]
            out[ch] = (w, ~ink)  # potracer traces the False pixels
        await b.close()
    return out

def inside(pt, poly):
    x, y = pt; c = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i], poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: c = not c
    return c

def area(poly):
    return sum(poly[i - 1][0] * poly[i][1] - poly[i][0] * poly[i - 1][1] for i in range(len(poly))) / 2

def glyph(bits, adv):
    tr = potrace.Bitmap(bits).trace(turdsize=8, alphamax=1.0, opticurve=True, opttolerance=0.2)
    f = lambda pt: (round(pt[0] / K * SC), round((BASE_PX - pt[1] / K) * SC))
    curves = []
    for c in tr:
        segs, poly = [], [f((c.start_point.x, c.start_point.y))]
        for s in c.segments:
            if s.is_corner:
                segs.append(('l', f((s.c.x, s.c.y)))); segs.append(('l', f((s.end_point.x, s.end_point.y))))
                poly += [segs[-2][1], segs[-1][1]]
            else:
                segs.append(('c', f((s.c1.x, s.c1.y)), f((s.c2.x, s.c2.y)), f((s.end_point.x, s.end_point.y))))
                poly.append(segs[-1][3])
        curves.append((f((c.start_point.x, c.start_point.y)), segs, poly))
    pen = T2CharStringPen(adv, None)
    for i, (start, segs, poly) in enumerate(curves):
        depth = sum(inside(poly[0], o[2]) for j, o in enumerate(curves) if j != i)
        want_ccw = depth % 2 == 0
        if (area(poly) > 0) != want_ccw:  # reverse the contour
            pts = [start]; rev = []
            for s in segs: pts.append(s[-1])
            for k in range(len(segs) - 1, -1, -1):
                s = segs[k]; a = pts[k]
                rev.append(('l', a) if s[0] == 'l' else ('c', s[2], s[1], a))
            start, segs = pts[-1], rev
        pen.moveTo(start)
        for s in segs:
            if s[0] == 'l': pen.lineTo(s[1])
            else: pen.curveTo(s[1], s[2], s[3])
        pen.closePath()
    return pen.getCharString()

def main():
    bm = asyncio.run(bitmaps())
    gap = round(mt['GAP'] * SC)
    names = {ch: ('ampersand' if ch == '&' else 'slash' if ch == '/' else 'three' if ch == '3' else ch) for ch in CHARS}
    order = ['.notdef', 'space'] + [names[c] for c in CHARS]
    cs, metrics = {}, {}
    for ch in CHARS:
        w, bits = bm[ch]; adv = round(w * SC) + gap
        cs[names[ch]] = glyph(bits, adv); metrics[names[ch]] = (adv, 0)
    sp = round(60 * SC) + gap  # tighter than the titles' word space for short menu labels
    for n, adv in (('.notdef', 500), ('space', sp)):
        pen = T2CharStringPen(adv, None); cs[n] = pen.getCharString(); metrics[n] = (adv, 0)
    cmap = {32: 'space', 160: 'space'}
    for ch in CHARS:
        cmap[ord(ch)] = names[ch]
        if ch.isalpha(): cmap[ord(ch.lower())] = names[ch]
    fb = FontBuilder(UPM, isTTF=False)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap)
    fb.setupCFF('RosnocCal', {'FullName': 'Rosnoc Cal'}, cs, {})
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=800, descent=-200)
    fb.setupNameTable({'familyName': 'Rosnoc Cal', 'styleName': 'Bold' if BOLD else 'Regular'})
    fb.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200, sCapHeight=700)
    fb.setupPost()
    fb.font.flavor = 'woff2'
    fb.save('assets/rosnoc-cal-bold.woff2' if BOLD else 'assets/rosnoc-cal.woff2')
    print('glyphs', len(order), 'missing in menu:', sorted(set('SPACESPRODUCTCATALOGLIBRARYMANUFACTURERS3DSTUDIORESOURCESSHOWROOMABOUT') - set(CHARS)))

main()
