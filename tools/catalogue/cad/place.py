"""Match converted OM CAD models to the model codes on each family page and copy them into products/<family>/3d/.
Writes products/<family>/3d/index.json: {model code: [{"file", "cad"}]}. Unmatched CAD files (other products, loose seat/back parts) are left out."""
import glob, json, os, re, shutil, sys
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/cad3d/out'
n = lambda s: re.sub(r'[^A-Z0-9]', '', s.upper())
ALIAS = [  # family, code pattern -> CAD key pattern (OM renamed these models; the CAD keeps the older names)
    ('pac-lab-stools', r'^PAC(\d+)-LS$', r'CLS\1'),
    ('pt-heavy-duty', r'^PT(\d+)(HD|PD)$', r'IU\1\2'),
]
total = 0
for d in sorted(glob.glob(os.path.join(OUT, '*'))):
    fid = os.path.basename(d)
    if not os.path.isdir(d):
        continue
    codes = [m['code'] for m in json.load(open(os.path.join(HERE, '..', 'data', 'om', fid + '.json')))['models']]
    keys = {os.path.splitext(os.path.basename(f))[0]: f for f in glob.glob(os.path.join(d, '*.glb'))}
    keys = {k: f for k, f in keys.items() if not re.search(r'(FLFB|STFB)$|gaming', k, re.I)}
    index = {}
    for code in codes:
        target = code
        for fam, pat, rep in ALIAS:
            if fam == fid and re.match(pat, code):
                target = re.sub(pat, rep, code)
        exact = [k for k in keys if n(k) == n(target)]
        variants = [k for k in keys if k not in exact and re.match(re.escape(target) + r'[-_ ]', k, re.I) and not any(n(k).startswith(n(c)) and len(n(c)) > len(n(target)) for c in codes)]
        hits = exact + sorted(variants)
        if hits:
            index[code] = [{'file': re.sub(r'[^A-Za-z0-9-]+', '-', k).strip('-') + '.glb', 'cad': k} for k in hits]
    if not index:
        continue
    dst = os.path.join(ROOT, 'products', fid, '3d')
    shutil.rmtree(dst, ignore_errors=True)
    os.makedirs(dst)
    for code, items in index.items():
        for it in items:
            shutil.copyfile(keys[it['cad']], os.path.join(dst, it['file']))
    json.dump(index, open(os.path.join(dst, 'index.json'), 'w'), indent=1)
    total += len({it['file'] for v in index.values() for it in v})
    print(fid, {c: [i['cad'] for i in v] for c, v in index.items()})
print('files', total)
