"""Recolour the site's stylesheets into the Deep Ocean & Coral dark theme.

Light grounds become deep sea tones, dark inks become pale text, warm
orange accents become coral. Near-black shadows and photo scrims stay dark.
Run once on the light stylesheets (git keeps the originals):
    python3 tools/theme/ocean.py file.css [...]
"""
import colorsys, re, sys

HUE = 186 / 360          # ocean hue of the grounds
CORAL = (240, 138, 108)  # #F08A6C

def lum(r, g, b):
    return colorsys.rgb_to_hls(r / 255, g / 255, b / 255)

def remap(r, g, b, a):
    h, l, s = lum(r, g, b)
    # shadows and photo scrims: keep dark, tint toward the ocean ground
    if l < 0.09:
        if a < 1 or (r, g, b) == (0, 0, 0):
            return (r, g, b) if (r, g, b) == (0, 0, 0) else (4, 14, 16)
    # saturated accents keep their role
    if s > 0.42 and 0.22 < l < 0.8:
        hd = h * 360
        if 8 <= hd <= 55:                      # orange / ochre -> coral
            return CORAL
        nl = max(l, 0.62)
        rr, gg, bb = colorsys.hls_to_rgb(h, nl, min(s, 0.75))
        return round(rr * 255), round(gg * 255), round(bb * 255)
    if l >= 0.5:   # light grounds, cards, lines -> deep ocean
        nl = 0.07 + (1 - l) * 0.55
        ns = 0.45
    else:          # inks -> pale text
        nl = 0.95 - 0.45 * l
        ns = 0.22
    rr, gg, bb = colorsys.hls_to_rgb(HUE, nl, ns)
    return round(rr * 255), round(gg * 255), round(bb * 255)

def hexsub(m):
    t = m.group(1)
    if len(t) in (3, 4):
        t = ''.join(c * 2 for c in t)
    r, g, b = (int(t[i:i + 2], 16) for i in (0, 2, 4))
    al = t[6:8]
    a = int(al, 16) / 255 if al else 1
    r, g, b = remap(r, g, b, a)
    return '#%02x%02x%02x%s' % (r, g, b, al)

def rgbsub(m):
    parts = [p.strip() for p in m.group(2).split(',')]
    r, g, b = (int(float(p)) for p in parts[:3])
    a = float(parts[3]) if len(parts) > 3 else 1
    r, g, b = remap(r, g, b, a)
    rest = (',' + parts[3]) if len(parts) > 3 else ''
    return '%s(%d,%d,%d%s)' % (m.group(1), r, g, b, rest)

HEX = re.compile(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b')
RGB = re.compile(r'(rgba?)\(\s*([0-9.]+\s*,\s*[0-9.]+\s*,\s*[0-9.]+(?:\s*,\s*[0-9.]+)?)\s*\)')

for path in sys.argv[1:]:
    src = open(path).read()
    out = RGB.sub(rgbsub, HEX.sub(hexsub, src))
    out = out.replace('color-scheme:light', 'color-scheme:dark')
    open(path, 'w').write(out)
    print(path)
