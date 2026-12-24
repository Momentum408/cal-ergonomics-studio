"""Build assets/cal-logo.svg, the sharp vector of Cal's own logo used at the end of the homepage film.

    pip install fonttools potracer pillow numpy
    python3 tools/titles/make_logo.py title.png sun.png fraunces.ttf

title.png    cal-ergonomics.com/wp-content/uploads/2024/03/Cal-Ergonomics-Title-1.png (650x140, sets the layout)
sun.png      .../2024/03/TransparentSun.png (the same sun, larger, traced for its shape)
fraunces.ttf Google Fonts ofl/fraunces variable font; the logo's lettering is Fraunces Bold at optical size 9

The three parts (#sun, #cal, #ergonomics) carry no colour. corporate/chapter.css colours them.
"""
import os, sys
import numpy as np, potrace
from PIL import Image, ImageFilter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

title, sun, font = sys.argv[1:4]
alpha = np.asarray(Image.open(title).convert('RGBA'))[..., 3] > 40


def box(mask):
    ys, xs = np.where(mask)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


cols = np.where(alpha.any(0))[0]
split = cols[np.where(np.diff(cols) > 12)[0][-1] + 1]      # the gap between the sun and the words
sx0, sy0, sx1, sy1 = box(alpha[:, :split])
tx0, ty0, tx1, ty1 = box(alpha[:, split:])
tx0, tx1 = tx0 + split, tx1 + split

# Sun: trace the larger picture, smoothed, and set it where the logo has it.
UP = 8
a = Image.open(sun).convert('RGBA').getchannel('A')
a = np.asarray(a.resize((a.width * UP, a.height * UP), 3).filter(ImageFilter.GaussianBlur(UP * .7))) > 128
bx0, by0, bx1, by1 = box(a)
kx, ky = (sx1 - sx0) / (bx1 - bx0), (sy1 - sy0) / (by1 - by0)
pt = lambda p: f'{sx0 + (p.x - bx0) * kx:.2f} {sy0 + (p.y - by0) * ky:.2f}'
d = ''
for curve in potrace.Bitmap(Image.fromarray(np.where(a, 0, 255).astype('uint8'))).trace(turdsize=200, alphamax=1.15, opttolerance=1.2):
    d += 'M' + pt(curve.start_point)
    for s in curve.segments:
        d += f'L{pt(s.c)}L{pt(s.end_point)}' if s.is_corner else f'C{pt(s.c1)} {pt(s.c2)} {pt(s.end_point)}'
    d += 'Z'

# Words: real font outlines, spaced to the logo's own width.
f = instantiateVariableFont(TTFont(font), {'opsz': 9, 'wght': 700, 'SOFT': 0, 'WONK': 0})
glyphs, cmap, text = f.getGlyphSet(), f.getBestCmap(), 'CalErgonomics'


def bounds(ch):
    pen = BoundsPen(glyphs); glyphs[cmap[ord(ch)]].draw(pen); return pen.bounds


tops, lows = max(bounds(c)[3] for c in text), min(bounds(c)[1] for c in text)
k = (ty1 - ty0) / (tops - lows)
natural = sum(glyphs[cmap[ord(c)]].width for c in text[:-1]) + bounds(text[-1])[2] - bounds(text[0])[0]
track = ((tx1 - tx0) / k - natural) / (len(text) - 1)
x, words = -bounds(text[0])[0], []
for c in text:
    pen = SVGPathPen(glyphs, lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
    glyphs[cmap[ord(c)]].draw(TransformPen(pen, (k, 0, 0, -k, tx0 + x * k, ty0 + tops * k)))
    words.append(pen.getCommands())
    x += glyphs[cmap[ord(c)]].width + track
print('letter spacing', round(track, 1), 'units')

view = f'{sx0 - 2} {min(sy0, ty0) - 2} {tx1 - sx0 + 4} {max(sy1, ty1) - min(sy0, ty0) + 4}'
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'cal-logo.svg')
with open(out, 'w', encoding='utf-8') as fh:
    fh.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}"><path id="sun" d="{d}"/>'
             f'<path id="cal" d="{"".join(words[:3])}"/><path id="ergonomics" d="{"".join(words[3:])}"/></svg>\n')
print('viewBox', view, os.path.getsize(out), 'bytes')
