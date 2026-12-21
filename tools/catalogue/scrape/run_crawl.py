import json,os,sys,re
sys.path.insert(0,'/tmp/scripts')
from crawl import *
from families import F
OUT='/tmp/src/families'; os.makedirs(OUT,exist_ok=True)
only=sys.argv[1:]
for f in F:
    if only and f['id'] not in only: continue
    r=dict(f); r['products']=[]
    find=f.get('find')
    if f['maker']!='Sunline' and 'cal-ergonomics' not in f['src']:
        r['page']=page(f['src'])
    urls=[]
    if find and find.startswith('shopify'):
        base='https://simiidesign.com' if f['maker']=='Simii' else 'https://www.shadowspec.com'
        if find.startswith('shopify1:'):
            p=shopify(base,find.split(':',1)[1]); r['products']=[p] if p else []
        else:
            hs=[]
            for c in find.split(':',1)[1].split(','):
                try: hs+= [p['handle'] for p in json.loads(get(f'{base}/collections/{c}/products.json?limit=250'))['products']]
                except Exception as e: print('ERR',c,e)
            for h in dict.fromkeys(hs):
                p=shopify(base,h)
                if p: r['products'].append(p)
    elif find and find.startswith('contourpages:'):
        urls=['https://www.contourdesign.com/products/'+h for h in find.split(':',1)[1].split(',')]
    elif find:
        urls=links(f['src'],find)
    urls+= f.get('sub') or []
    for u in urls: r['products'].append(page(u))
    json.dump(r,open(f"{OUT}/{f['id']}.json",'w'),indent=1)
    print(f['id'],len(r['products']),[p['name'][:30] for p in r['products']][:12],flush=True)
