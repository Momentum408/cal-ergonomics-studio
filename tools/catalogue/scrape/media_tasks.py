import json,glob,re,os
T=[]
def slug(s): return re.sub(r'[^a-z0-9]+','-',s.lower()).strip('-')[:50]
def add(key,url,kind='auto'):
    if url and url.startswith('http'): T.append({'key':key,'url':url,'kind':kind})
for f in sorted(glob.glob('/tmp/src/om/data/*.json')):
    d=json.load(open(f)); k=d['key']
    for m in d['models']:
        add(f"{k}/{slug(m['code'])}",re.sub(r'-\d+x\d+(\.\w+)$',r'\1',m['thumb']),'cutout')
    if d['chairs']:
        for i,g in enumerate(d['chairs'][0]['gallery'][1:6]): add(f"{k}/g{i+1}",g,'cutout')
for f in sorted(glob.glob('/tmp/src/families/*.json')):
    d=json.load(open(f)); k=d['id']
    seen=set()
    for p in d['products']:
        if not p or p.get('name')=='Not Found': continue
        imgs=[u for u in p.get('images',[]) if not re.search(r'logo|favicon|badge|cert|icon',u,re.I)]
        for i,u in enumerate(imgs[:3]):
            if u in seen: continue
            seen.add(u); add(f"{k}/{slug(p['name'])}-{i}",u)
    pg=d.get('page') or {}
    for i,u in enumerate([u for u in pg.get('images',[]) if not re.search(r'logo|favicon|badge|icon',u,re.I)][:8]):
        if u not in seen: seen.add(u); add(f"{k}/page-{i}",u)
json.dump(T,open('/tmp/src/media_tasks.json','w'),indent=0)
print(len(T))
