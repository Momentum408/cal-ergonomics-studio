"""Build the colour templates a visitor can pick (assets/templates-*.css, office-surface/room-templates.css).

The site's stylesheets stay as they are: Deep Ocean & Coral, the original look.
This reads them, keeps only the colour declarations, turns every colour into a
variable, and writes one block of variables per template. Nothing applies until
assets/templates.js puts data-template on <html>.

Catalogue, product, maker and library pages never load templates.js, and the
product menus and project board keep their own light colours (KEEP below), so
no template can change them (Artur 2026-12-24).

Run after changing any stylesheet in SHEETS:
    python3 tools/theme/templates.py           write the files
    python3 tools/theme/templates.py --check   fail if they are out of date
"""
import colorsys, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import light_layer  # noqa: E402
from light_layer import blocks, scope  # noqa: E402

ROOT = os.path.join(HERE, '..', '..')
# One sheet per kind of page, each built only from the stylesheets that page loads, in the same order.
SHEETS = {
    'assets/templates-home.css': ['homepage.css', 'corporate/chapter.css', 'spaces/space-room.css', 'site.css'],
    'assets/templates-pages.css': ['products/bundle.css', 'showroom/showroom.css'],
}
ROOM = 'office-surface/room.css'   # lives in a shadow root, so it gets its own file

# hue/sat tint the grounds; lift moves dark grounds up; accent is buttons and highlights.
TEMPLATES = {
    'navy':      dict(mode='dark', hue=222, sat=.46, lift=.012, ink=.30, accent='#e8bd68'),
    'evergreen': dict(mode='dark', hue=152, sat=.34, lift=.012, ink=.18, accent='#e9a07c'),
    'graphite':  dict(mode='dark', hue=220, sat=.07, lift=.030, ink=.06, accent='#86c3f7'),
    'linen':     dict(mode='light', hue=36, sat=.55, paper=.935, ink=.30, accent='#a4432a', foot='#33211a'),
    'cloud':     dict(mode='light', hue=215, sat=.55, paper=.95, ink=.42, accent='#2350c8', foot='#14234d'),
}

KEEP = re.compile(r'\.board(?![\w-])|\.board-(?!fab)|\.sr-(drawer|card|add|facts|related)')
PROPS = re.compile(r'^(color|color-scheme|background(-[\w-]+)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?'
                   r'|box-shadow|outline(-color)?|fill|stroke|text-shadow|filter|accent-color|caret-color|text-decoration-color|scrollbar-color)$')
LITERAL = re.compile(r'#([0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b|rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)|\bwhite\b|\bblack\b')


def norm(m):
    t = m.group(0).lower()
    if t == 'white': return 'ffffff'
    if t == 'black': return '000000'
    if t[0] == '#':
        t = t[1:]
        t = ''.join(c * 2 for c in t) if len(t) < 5 else t
        return t[:6] if t[6:] == 'ff' else t
    r, g, b = (int(float(m.group(i))) for i in (2, 3, 4))
    a = m.group(5)
    return '%02x%02x%02x' % (r, g, b) + ('' if a is None or float(a) == 1 else '%02x' % round(float(a) * 255))


def tokenise(value, keep):
    def sub(m):
        k = norm(m)
        if keep or k[:6] == '000000':
            return m.group(0)
        return f'var(--k-{k})'
    return LITERAL.sub(sub, value)


def decls(body, keep):
    out = []
    for d in re.split(r';(?![^(]*\))', body):
        if ':' not in d: continue
        p, v = (x.strip() for x in d.split(':', 1))
        custom = p.startswith('--')
        if not (custom and LITERAL.search(v)) and not PROPS.match(p): continue
        if 'url(' in v: continue
        if p == 'filter' and 'drop-shadow' not in v and v != 'none': continue
        if p == 'color-scheme':
            v = v if keep else 'var(--k-scheme)'
        elif re.match(r'(border|outline)', p) and not p.endswith('-color'):
            c = LITERAL.search(v) or re.search(r'var\([^)]*\)|transparent|currentcolor', v, re.I)
            if not c: continue
            p, v = p + '-color', c.group(0)
        out.append(f'{p}:{tokenise(v, keep)}')
    return out


def layer(css, scoped):
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out = []
    for pre, body in blocks(css):
        if pre.startswith(('@media print', '@media(forced', '@media (forced')): continue
        if pre.startswith(('@media', '@supports')):
            inner = layer(body, scoped)
            if inner: out.append(f'{pre}{{{inner}}}')
            continue
        if pre.startswith('@') or 'data-theme' in pre: continue
        parts = re.split(r',(?![^(]*\))', pre)
        for keep in (False, True):
            sel = ','.join(s.strip() for s in parts if bool(KEEP.search(s)) == keep)
            d = decls(body, keep) if sel else []
            if d: out.append(f'{scope(sel) if scoped else sel}{{{";".join(d)}}}')
    return '\n'.join(out)


def rgb(h): return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
def hls(h): return colorsys.rgb_to_hls(*(c / 255 for c in rgb(h)))
def mk(h, l, s): return '#%02x%02x%02x' % tuple(round(max(0, min(1, c)) * 255) for c in colorsys.hls_to_rgb(h % 1, max(0, min(1, l)), s))


def recolour(k, t):
    base, alpha = k[:6], k[6:]
    h, l, s = hls(base)
    H = t['hue'] / 360
    deg = h * 360
    if base == 'f08a6c':
        return t['accent'] + alpha
    if base == '081618':                                 # text on the accent
        return ('#ffffff' if t['mode'] == 'light' else mk(H, .06, t['sat'])) + alpha
    if s > .5 and not 165 <= deg <= 200 and .15 < l < .9:   # signal colours keep their own hue
        return '#' + k
    if (s > .5 and .4 < l < .85):                         # glass glow
        return '#' + k
    if l < .06 and alpha:                                 # photo scrims stay dark
        return mk(H, l, t['sat']) + alpha
    if t['mode'] == 'dark':
        if l < .45: return mk(H, l + t['lift'], t['sat'] * (s / .45 if s < .45 else 1)) + alpha
        return mk(H, l, min(s, t['ink'])) + alpha
    if l < .45:                                           # deep grounds become pale paper
        return mk(H, t['paper'] - (l - .085) * 1.05, t['sat'] * (.75 if l > .2 else 1)) + alpha
    return mk(H, max(.12, (.95 - l) / .45 * .80 + .06), t['ink']) + alpha


def build():
    read = lambda p: open(os.path.join(ROOT, p), encoding='utf-8').read()
    note = '/* Generated by tools/theme/templates.py. Edit that file or the site stylesheets, not this. */\n'
    room = layer(read(ROOM), False)
    extra = read('tools/theme/templates-extra.css')
    bodies = {out: '\n'.join(layer(read(p), True) for p in src) for out, src in SHEETS.items()}
    # The selection schedule is a product list, so it uses the light colours too.
    light = light_layer.build([os.path.join(HERE, 'light', f) for f in ('homepage.css', 'spaces_spaces.css', 'spaces_space-room.css')])
    files = {'spaces/spec-light.css': note + light, 'office-surface/room-templates.css': note + room + '\n'}
    for out, body in bodies.items():
        mine = sorted(set(re.findall(r'--k-([0-9a-f]+)', body + (room if 'home' in out else ''))))
        css = note
        for name, t in TEMPLATES.items():
            v = ';'.join(f'--k-{k}:{recolour(k, t)}' for k in mine)
            css += f'html[data-template={name}]{{--k-scheme:{t["mode"]};--k-accent:{t["accent"]};{"--k-foot:" + t["foot"] + ";" if "foot" in t else ""}--tpl-a:{t["accent"]};--tpl-b:{"#ffffff" if t["mode"] == "light" else mk(t["hue"] / 360, .3, t["sat"])};{v}}}\n'
        files[out] = css + 'html[data-template]{\n' + body + '\n}\n' + extra
    return files


if __name__ == '__main__':
    stale = []
    for path, text in build().items():
        full = os.path.join(ROOT, path)
        if '--check' in sys.argv:
            if not os.path.exists(full) or open(full, encoding='utf-8').read() != text: stale.append(path)
        else:
            open(full, 'w', encoding='utf-8').write(text)
            print(path, len(text))
    if stale: sys.exit('Out of date, run tools/theme/templates.py: ' + ', '.join(stale))
