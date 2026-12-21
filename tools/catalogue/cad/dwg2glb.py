"""OM 3D DWG (polyface meshes) -> GLB with materials by AIA layer suffix. Usage: dwg2glb.py in.dwg out.glb"""
import json, sys, os, subprocess, math, re
import numpy as np, trimesh
from trimesh.visual.material import PBRMaterial
src, dst = sys.argv[1:3]
MESH_BACK = '--mesh-back' in sys.argv
tmp = dst + '.json'
env = dict(os.environ, LD_LIBRARY_PATH='/tmp/ldwg/inst/lib')
subprocess.run(['/tmp/ldwg/inst/bin/dwgread', '-O', 'JSON', '-o', tmp, src], env=env, capture_output=True)
d = json.load(open(tmp)); os.remove(tmp)
O = d['OBJECTS']
H = lambda h: h[-1] if isinstance(h, list) else h
layers = {H(o['handle']): o['name'] for o in O if o.get('object') == 'LAYER'}
# block headers: handle -> name ; model space
bh = {H(o['handle']): o.get('name', '') for o in O if o.get('object') == 'BLOCK_HEADER'}
polys = {}
order = []
for o in O:
    e = o.get('entity')
    if e == 'POLYLINE_PFACE':
        polys[H(o['handle'])] = {'layer': layers.get(H(o['layer']), '0'), 'owner': H(o.get('ownerhandle', [0])), 'v': [], 'f': []}
        order.append(H(o['handle']))
    elif e == 'VERTEX_PFACE':
        p = polys.get(H(o['ownerhandle']))
        if p is not None: p['v'].append(o['point'])
    elif e == 'VERTEX_PFACE_FACE':
        p = polys.get(H(o['ownerhandle']))
        if p is not None:
            idx = [i if i < 32768 else i - 65536 for i in o['vertind']]
            idx = [abs(i) for i in idx if i != 0]
            if len(idx) >= 3: p['f'].append(idx)
inserts = [o for o in O if o.get('entity') == 'INSERT']
# which block each polyline belongs to: owner handle is the BLOCK_HEADER handle (or *Model_Space)
def mats_of(layer):
    code = re.sub(r'^AFUCH-3-', '', layer)
    if MESH_BACK and re.match(r'BKFB', code): return 'mesh'
    code = re.sub(r'\d+$', '', code)
    suf = code[-2:]
    if code in ('MSH',) : return 'mesh'
    if suf == 'FB': return 'fabric'
    if suf == 'CH': return 'chrome'
    if suf == 'AL': return 'aluminum'
    if suf == 'PT' or suf == 'MT': return 'painted'
    if suf == 'LM': return 'laminate'
    return 'plastic'
MATS = {
  'fabric': PBRMaterial(name='Upholstery (neutral)', baseColorFactor=[0.045, 0.046, 0.046, 1], metallicFactor=0, roughnessFactor=0.95, doubleSided=True),
  'mesh': PBRMaterial(name='Mesh', baseColorFactor=[0.03, 0.03, 0.03, 0.72], alphaMode='BLEND', metallicFactor=0, roughnessFactor=0.85, doubleSided=True),
  'plastic': PBRMaterial(name='Black plastic', baseColorFactor=[0.035, 0.036, 0.038, 1], metallicFactor=0, roughnessFactor=0.55, doubleSided=True),
  'painted': PBRMaterial(name='Black painted metal', baseColorFactor=[0.04, 0.04, 0.042, 1], metallicFactor=0.4, roughnessFactor=0.42, doubleSided=True),
  'chrome': PBRMaterial(name='Polished chrome', baseColorFactor=[0.9, 0.9, 0.92, 1], metallicFactor=1, roughnessFactor=0.12, doubleSided=True),
  'aluminum': PBRMaterial(name='Polished aluminum', baseColorFactor=[0.85, 0.85, 0.86, 1], metallicFactor=1, roughnessFactor=0.25, doubleSided=True),
  'laminate': PBRMaterial(name='Laminate (neutral)', baseColorFactor=[0.78, 0.75, 0.69, 1], metallicFactor=0, roughnessFactor=0.7, doubleSided=True),
}
def xform(ins):
    p = np.array(ins.get('ins_pt', [0, 0, 0]) + [0] * (3 - len(ins.get('ins_pt', [0, 0, 0]))), float)
    s = np.array(ins.get('scale', [1, 1, 1]), float)
    r = float(ins.get('rotation', 0))
    c, sn = math.cos(r), math.sin(r)
    M = np.eye(4); M[:3, :3] = np.array([[c, -sn, 0], [sn, c, 0], [0, 0, 1]]) @ np.diag(s); M[:3, 3] = p
    return M
# model space owner = most common owner among polylines not referenced by inserts
block_names = {H(o['handle']): o.get('name') for o in O if o.get('object') == 'BLOCK_HEADER'}
ins_by_block = {}
for ins in inserts:
    ins_by_block.setdefault(H(ins.get('block_header', [0])), []).append(ins)
groups = {}
for h in order:
    p = polys[h]
    if not p['v'] or not p['f']: continue
    V = np.array(p['v'], float)
    F = []
    for f in p['f']:
        f = [i - 1 for i in f if 0 < i <= len(V)]
        if len(f) == 3: F.append(f)
        elif len(f) == 4: F += [[f[0], f[1], f[2]], [f[0], f[2], f[3]]]
    if not F: continue
    owner = p['owner']
    Ms = [xform(i) for i in ins_by_block.get(owner, [])] or [np.eye(4)]
    for M in Ms:
        VV = (np.c_[V, np.ones(len(V))] @ M.T)[:, :3]
        groups.setdefault(mats_of(p['layer']), []).append((VV, np.array(F)))
scene = trimesh.Scene()
allv = []
for m, parts in groups.items():
    vs, fs, off = [], [], 0
    for V, F in parts:
        vs.append(V); fs.append(F + off); off += len(V)
    V = np.vstack(vs); F = np.vstack(fs)
    V = np.c_[V[:, 0], V[:, 2], -V[:, 1]] * 0.0254   # CAD z-up inches, front -y  ->  glTF y-up metres, front +z
    mesh = trimesh.Trimesh(V, F, process=True)
    mesh.merge_vertices(merge_tex=True, merge_norm=True)
    mesh.update_faces(mesh.nondegenerate_faces())
    sm = mesh.smooth_shaded if False else trimesh.graph.smooth_shade(mesh, angle=math.radians(float(os.environ.get("SMOOTH", "55"))))
    sm.visual = trimesh.visual.TextureVisuals(material=MATS[m])
    scene.add_geometry(sm, node_name=m, geom_name=m)
    allv.append(V)
V = np.vstack(allv)
lo, hi = V.min(0), V.max(0)
# centre on x/z, floor at y=0
T = np.eye(4); T[:3, 3] = [-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2]
scene.apply_transform(T)
scene.export(dst)
ext = (hi - lo) / 0.0254
print(json.dumps({'src': os.path.basename(src), 'mats': {k: len(v) for k, v in groups.items()}, 'size_in': [round(x, 1) for x in ext], 'faces': int(sum(len(F) for p in groups.values() for _, F in p))}))
