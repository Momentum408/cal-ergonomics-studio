"""Light colour layer for product, library, catalogue and maker pages.

Artur (2026-12-22): the site is Deep Ocean & Coral, but every product, item and
catalogue page keeps its original light colours. tools/theme/light/ holds the
pre-theme stylesheets; this keeps only their colour declarations and nests them
under html[data-theme=light], which build.py sets on those pages.
"""
import re

COLOR_PROPS = re.compile(r'^(--[\w-]+|color|background(-color|-image)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|box-shadow|outline(-color)?|fill|stroke|text-shadow|accent-color|caret-color|text-decoration(-color)?|column-rule(-color)?|color-scheme|scrollbar-color)$')
HAS_COLOR = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(|\b(white|black|transparent|currentColor)\b|var\(--|color-mix|gradient\(|\b(light|dark)\b')


def blocks(css):
    """Yield (prelude, body) for top-level blocks; body may contain nested blocks."""
    i, n = 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0:
            return
        prelude = css[i:j].strip()
        depth, k = 1, j + 1
        while k < n and depth:
            if css[k] == '{': depth += 1
            elif css[k] == '}': depth -= 1
            k += 1
        yield prelude, css[j + 1:k - 1]
        i = k


def decls(body):
    out = []
    for d in re.split(r';(?![^(]*\))', body):
        if ':' not in d:
            continue
        p, v = d.split(':', 1)
        p = p.strip()
        if COLOR_PROPS.match(p) and HAS_COLOR.search(v):
            out.append(f'{p}:{v.strip()}')
    return out


def scope(sel):
    parts = []
    for s in re.split(r',(?![^(]*\))', sel):
        s = re.sub(r'/\*.*?\*/', '', s, flags=re.S).strip()
        if not s:
            continue
        if s.startswith(':root'):
            s = '&' + s[5:]
        elif re.match(r'html\b', s):
            s = '&' + s[4:]
        else:
            s = '& ' + s
        parts.append(s)
    return ','.join(parts)


def layer(css):
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out = []
    for pre, body in blocks(css):
        if pre.startswith(('@font-face', '@keyframes', '@import', '@supports not', '@page')):
            continue
        if pre.startswith('@media') or pre.startswith('@supports'):
            inner = layer(body)
            if inner:
                out.append(f'{pre}{{{inner}}}')
            continue
        if pre.startswith('@'):
            continue
        d = decls(body)
        if d:
            out.append(f'{scope(pre)}{{{";".join(d)}}}')
    return '\n'.join(out)


def build(paths):
    body = '\n'.join(layer(open(p, encoding='utf-8').read()) for p in paths)
    return 'html[data-theme=light]{\n' + body + '\n}\n'
