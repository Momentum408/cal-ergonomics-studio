import glob, os, re, json, subprocess, sys
FAM = {  # family id -> CAD folder, mesh back?
 'yes': ('CAD_Yes_Series', True), 'affirm': ('CAD_Affirm_Series-1', False), 'werksy': ('CAD_Werksy_Series-1', False),
 'ce2': ('CAD_CE2_Series', False), 'pac-lab-stools': ('CAD_Classic_Lab_Stools', False), 'pt-247': ('CAD_Intensive_Use_Heavy_Duty_Series', False),
 'pt-heavy-duty': ('CAD_Intensive_Use_Heavy_Duty_Series-1', False), 'pt-paramount': ('CAD_Paramount_Value_Series', False),
 'plot-twist': ('CAD_Plot_Twist', False), 'om5-evolved': ('CAD_OM5', False), 'tibidi': ('CAD_Tibidi_Series', False)}
only = sys.argv[1:] or list(FAM)
res = {}
for fid in only:
    folder, mesh = FAM[fid]
    os.makedirs(f'/tmp/cad3d/out/{fid}', exist_ok=True)
    for f in sorted(glob.glob(f'/tmp/omcad/{folder}/**/*.dwg', recursive=True)):
        b = os.path.basename(f)
        if not re.search(r'3D', b, re.I): continue
        key = re.sub(r'[-_ ]?3D.*$', '', os.path.splitext(b)[0], flags=re.I)
        out = f'/tmp/cad3d/out/{fid}/{re.sub(r"[^A-Za-z0-9-]+", "-", key).strip("-")}.glb'
        r = subprocess.run(['python3', '/tmp/cad3d/dwg2glb.py', f, out + '.raw.glb'] + (['--mesh-back'] if mesh else []), capture_output=True, text=True)
        if r.returncode or not os.path.exists(out + '.raw.glb'):
            print('FAIL', fid, b, r.stderr[-200:]); continue
        info = json.loads(r.stdout.strip().splitlines()[-1])
        subprocess.run(['/tmp/cad3d/node_modules/.bin/gltfpack', '-i', out + '.raw.glb', '-o', out, '-cc', '-kn', '-km'], capture_output=True)
        os.makedirs(f'/tmp/cad3d/raw/{fid}', exist_ok=True); os.replace(out + '.raw.glb', f'/tmp/cad3d/raw/{fid}/' + os.path.basename(out))
        info['key'] = key; info['kb'] = os.path.getsize(out) // 1024
        res.setdefault(fid, []).append(info)
        print(fid, key, info['size_in'], info['faces'], info['kb'], 'KB', info['mats'])
json.dump(res, open('/tmp/cad3d/out/index-%s.json' % '-'.join(only) if sys.argv[1:] else '/tmp/cad3d/out/index.json', 'w'), indent=1)
