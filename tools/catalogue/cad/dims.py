"""Dimension drawings (front + side) per model from the OM CAD mesh, labelled only with OM's published numbers.
Usage: dims.py RAW_DIR FAMILY_ID OUT_DIR  (reads tools/catalogue/data/om/<family>.json and products/<family>/3d/index.json)"""
import sys, os, json, re, numpy as np, trimesh
from trimesh.path.polygons import projected
from trimesh.geometry import plane_transform
from shapely.geometry import Polygon, MultiPolygon
from shapely import affinity
raw, fid, out = sys.argv[1:4]
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.environ.get('ROOT', '/home/user/cal-ergonomics-studio')
om = json.load(open(f'{ROOT}/tools/catalogue/data/om/{fid}.json'))
chairs = {str(c['id']): c for c in om['chairs']}
idx = json.load(open(f'{ROOT}/products/{fid}/3d/index.json'))
os.makedirs(out, exist_ok=True)
IN = 1 / 0.0254

def raster_view(mesh, axis_h, axis_v):
    from PIL import Image, ImageDraw
    from skimage import measure
    V = mesh.vertices * IN
    P = np.c_[V[:, axis_h[0]] * axis_h[1], V[:, axis_v]]
    R = 12.0  # px per inch
    lo = P.min(0) - 1
    Q = (P - lo) * R
    w, h = (Q.max(0) + 2 * R).astype(int)
    im = Image.new('L', (w, h), 0); dr = ImageDraw.Draw(im)
    for f in mesh.faces:
        t = Q[f]
        dr.polygon([(x, h - y) for x, y in t], fill=255)
    a = np.array(im) > 0
    polys = []
    for c in measure.find_contours(np.pad(a, 1).astype(float), 0.5):
        pts = [((x - 1) / R + lo[0], (h - (y - 1)) / R + lo[1]) for y, x in c]
        if len(pts) > 3: polys.append(Polygon(pts).buffer(0))
    polys = [p for p in polys if p.area > 0.5]
    polys.sort(key=lambda p: -p.area)
    out = []
    for p in polys:  # holes: contours inside a bigger one
        host = next((o for o in out if o.contains(p.representative_point())), None)
        if host is not None:
            out[out.index(host)] = host.difference(p)
        else:
            out.append(p)
    g = MultiPolygon([x for o in out for x in (o.geoms if hasattr(o, 'geoms') else [o])])
    return g


def view(mesh, axis_h, axis_v, normal):
    try:
        return raster_view(mesh, axis_h, axis_v)
    except Exception as e:
        print('raster failed', e)
    p = projected(mesh, normal=normal, ignore_sign=True)
    T = plane_transform([0, 0, 0], normal)
    V = mesh.vertices
    src = trimesh.transform_points(V, T)[:, :2]
    dst = np.c_[V[:, axis_h[0]] * axis_h[1], V[:, axis_v]]
    A, *_ = np.linalg.lstsq(np.c_[src, np.ones(len(src))], dst, rcond=None)
    m = [A[0, 0], A[1, 0], A[0, 1], A[1, 1], A[2, 0], A[2, 1]]
    p = affinity.affine_transform(p, m)
    return affinity.scale(p, IN, IN, origin=(0, 0))

def path(geom, ox, oy, s):
    geoms = geom.geoms if isinstance(geom, MultiPolygon) else [geom]
    d = []
    for g in geoms:
        g = g.simplify(0.05)
        for ring in [g.exterior] + list(g.interiors):
            pts = [f'{ox + x * s:.1f},{oy - y * s:.1f}' for x, y in ring.coords]
            d.append('M' + ' L'.join(pts) + 'Z')
    return ' '.join(d)

def esc(t): return str(t).replace('&', '&amp;').replace('<', '&lt;')

done = {}
for m in om['models']:
    items = idx.get(m['code'])
    if not items: continue
    f = os.path.join(raw, items[0]['cad'].replace(' ', '-').replace('_', '-') + '.glb')
    cands = [os.path.join(raw, x) for x in os.listdir(raw) if re.sub(r'[^A-Z0-9]', '', x.upper()) == re.sub(r'[^A-Z0-9]', '', items[0]['cad'].upper()) + 'GLB']
    if not cands: print('no raw', m['code']); continue
    scene = trimesh.load(cands[0])
    parts = scene.dump() if hasattr(scene, 'dump') else [scene]
    mesh = trimesh.util.concatenate(parts)
    seat_top = None
    fab = [m for m in parts if 'fabric' in str(m.metadata.get('name', '')) + str(m.metadata.get('node', ''))]
    if fab:
        fv = np.vstack([m.vertices for m in fab])
        ymax = mesh.vertices[:, 1].max()
        low = fv[fv[:, 1] < ymax * 0.62]
        if len(low): seat_top = low[:, 1].max() * IN
    front = view(mesh, (0, 1), 1, [0, 0, 1])        # x right, y up
    side = view(mesh, (2, -1), 1, [1, 0, 0])        # front (+z) to the left
    dims = {a.lower(): b for a, b in chairs.get(str(m['cid']), {}).get('dims', [])}
    fb, sb = front.bounds, side.bounds
    s = 7.0  # px per inch
    pad, gap = 150, 90
    fw, fh = (fb[2] - fb[0]) * s, (fb[3] - fb[1]) * s
    sw, sh = (sb[2] - sb[0]) * s, (sb[3] - sb[1]) * s
    H = max(fh, sh) + pad * 2 + 40
    W = pad + fw + gap + sw + pad + 170
    oy = pad + max(fh, sh) + 10
    ox1 = pad - fb[0] * s
    ox2 = pad + fw + gap - sb[0] * s
    seat = None
    # seat top: highest point of the fabric-ish band near the middle is hard; use OM seat height only as a label, not a measured line
    out_l = []
    def hdim(x0, x1, y, label):
        out_l.append(f'<line x1="{x0:.1f}" y1="{y:.1f}" x2="{x1:.1f}" y2="{y:.1f}" class="d"/><line x1="{x0:.1f}" y1="{y-6:.1f}" x2="{x0:.1f}" y2="{y+6:.1f}" class="d"/><line x1="{x1:.1f}" y1="{y-6:.1f}" x2="{x1:.1f}" y2="{y+6:.1f}" class="d"/><text x="{(x0+x1)/2:.1f}" y="{y+22:.1f}" class="t" text-anchor="middle">{esc(label)}</text>')
    def vdim(x, y0, y1, label, anchor='end', dx=-10):
        out_l.append(f'<line x1="{x:.1f}" y1="{y0:.1f}" x2="{x:.1f}" y2="{y1:.1f}" class="d"/><line x1="{x-6:.1f}" y1="{y0:.1f}" x2="{x+6:.1f}" y2="{y0:.1f}" class="d"/><line x1="{x-6:.1f}" y1="{y1:.1f}" x2="{x+6:.1f}" y2="{y1:.1f}" class="d"/>{vtext(x+dx, (y0+y1)/2, label, anchor)}')
    def vtext(x, y, label, anchor):
        # stack long labels: prefix line, then one line per "/"-separated value
        if len(label) <= 14:
            return f'<text x="{x:.1f}" y="{y:.1f}" class="t" text-anchor="{anchor}" dominant-baseline="middle">{esc(label)}</text>'
        head, _, rest = label.partition(' ') if not label.startswith('Seat H ') else ('Seat H', ' ', label[7:])
        lines = [head] + [v.strip() for v in rest.split('/')]
        y0 = y - (len(lines) - 1) * 12
        sp = ''.join(f'<tspan x="{x:.1f}" y="{y0 + i * 24:.1f}">{esc(t)}</tspan>' for i, t in enumerate(lines))
        return f'<text class="t" text-anchor="{anchor}" dominant-baseline="middle">{sp}</text>'
    if dims.get('overall width'):
        hdim(ox1 + fb[0] * s, ox1 + fb[2] * s, oy + 18, 'W ' + dims['overall width'])
    if dims.get('overall height'):
        vdim(ox1 + fb[0] * s - 22, oy - fb[3] * s, oy - fb[1] * s, 'H ' + dims['overall height'])
    if seat_top and dims.get('seat height'):
        vdim(ox2 + sb[2] * s + 26, oy - seat_top * s, oy, 'Seat H ' + dims['seat height'], anchor='start', dx=10)
    if dims.get('overall depth'):
        hdim(ox2 + sb[0] * s, ox2 + sb[2] * s, oy + 18, 'D ' + dims['overall depth'])
    notes = [f'{k.title()}: {dims[k]}' for k in ('seat height', 'seat', 'back', 'arms', 'travel range (ht.)') if dims.get(k)]
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W:.0f} {H + 28 * len(notes) + 40:.0f}" role="img" aria-labelledby="t-{esc(m['code'])}">
<title id="t-{esc(m['code'])}">{esc(om.get('name', fid))} {esc(m['code'])} dimensions, front and side</title>
<style>.s{{fill:#e6e9e1;stroke:#19392d;stroke-width:1.2;fill-rule:evenodd}}.d{{stroke:#c87d38;stroke-width:1.2}}.t{{font:20px "DM Sans",system-ui,sans-serif;fill:#19392d}}.l{{font:15px "DM Sans",system-ui,sans-serif;fill:#58705f;letter-spacing:.08em}}</style>
<text x="{pad}" y="28" class="l">FRONT</text><text x="{pad + fw + gap:.0f}" y="28" class="l">SIDE</text>
<path class="s" d="{path(front, ox1, oy, s)}"/>
<path class="s" d="{path(side, ox2, oy, s)}"/>
<line x1="20" y1="{oy:.1f}" x2="{W-20:.1f}" y2="{oy:.1f}" stroke="#b9c4b9"/>
{''.join(out_l)}
{''.join(f'<text x="{pad}" y="{H + 14 + i * 28:.0f}" class="t">{esc(n)}</text>' for i, n in enumerate(notes))}
</svg>'''
    fn = re.sub(r'[^A-Za-z0-9-]+', '-', m['code']) + '.svg'
    open(os.path.join(out, fn), 'w').write(svg)
    done[m['code']] = {'file': fn, 'cad': items[0]['cad']}
json.dump(done, open(os.path.join(out, 'index.json'), 'w'), indent=1)
print(fid, len(done))
