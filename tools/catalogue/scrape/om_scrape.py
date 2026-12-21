import json,re,html,sys,os,time,subprocess
from bs4 import BeautifulSoup
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
OUT='/tmp/src/om/data'; os.makedirs(OUT,exist_ok=True)
def get(u):
    for i in range(3):
        r=subprocess.run(['curl','-s','-A',UA,'--max-time','60',u],capture_output=True)
        if r.returncode==0 and r.stdout: return r.stdout.decode('utf-8','replace')
        time.sleep(2)
    return ''
def txt(el): return re.sub(r'\s+',' ',el.get_text(' ',strip=True)).strip() if el else ''
SERIES={'om5-evolved':'om5','yes':'yes-series','lorien':'lorien-collection','truly':'truly','om5-active':'om5-active','affirm':'affirm-af','pt-paramount':'pt-paramount','pt-247':'pt-intensive-use-24-seven','pt-heavy-duty':'pt-intensive-use-heavy-duty','pac-lab-stools':'pac-lab-stools','ce2':'ce2','werksy':'werksy-wy','plot-twist':'plot-twist','tibidi':'tibidi-stacker','ginny':'ginny'}
def parse_chair(cid):
    raw=get(f'https://www.omseating.com/wp-json/options/chair/{cid}')
    try: s=json.loads(raw)
    except Exception: return None
    soup=BeautifulSoup(s,'lxml')
    d={'id':cid}
    dim=soup.select_one('.chair-dimensions')
    if dim:
        d['code']=txt(dim.find('h4'))
        p=dim.find('p'); lines=[l.strip() for l in p.get_text('\n').split('\n') if ':' in l] if p else []
        d['dims']=[[a.strip(),b.strip()] for a,b in (l.split(':',1) for l in lines)]
    d['gallery']=[]
    for im in soup.select('.col-gallery .gallery_thumnail img'):
        if im['src'] not in d['gallery']: d['gallery'].append(im['src'])
    groups=[]
    for row in soup.select('.options-row'):
        g=row.get('data-option-group'); h=row.find('h6',recursive=False) or row.find('h6')
        name=txt(h)
        if g in ('dimensions','gallery','fabrics') : continue
        opts=[]
        for o in row.find_all('div',class_='chair-option',recursive=True):
            if o.find_parent('div',class_='options-row') is not row: continue
            t=txt(o.select_one('.chair-option-content'))
            im=o.select_one('.chair-option-thumb img')
            desc=o.select_one('.chairoption_description')
            code=txt(desc.find('strong')) if desc and desc.find('strong') else ''
            bullets=[txt(li) for li in desc.find_all('li')] if desc else []
            opts.append({'label':t,'code':code,'img':im['src'] if im else '','notes':bullets})
        if opts or name: groups.append({'group':name,'options':opts})
    d['options']=groups
    # fabrics: collection -> grade, colors
    fab={}
    fr=soup.select_one('.options-row[data-option-group="fabrics"]')
    if fr:
        cur=None
        for el in fr.find_all(['h3','h5','h6','strong','span','p','div']):
            pass
        for h3 in fr.find_all('h3'):
            t=txt(h3)
            if ',' in t:
                coll,color=t.split(',',1); fab.setdefault(coll.strip(),set()).add(color.strip())
        grades=re.findall(r'Grade\s*(\d+)',txt(fr))
        d['fabric_collections']={k:sorted(v) for k,v in fab.items()}
        d['fabric_grades']=sorted(set(grades))
    return d
def series(key,slug):
    u=f'https://www.omseating.com/series/{slug}/'
    s=get(u); soup=BeautifulSoup(s,'lxml')
    r={'key':key,'url':u}
    r['title']=txt(soup.find('title'))
    feats=soup.select_one('#features') or soup.find(id=re.compile('features'))
    # features: text between "Features" and "Models"
    full=soup.get_text('\n')
    m=re.search(r'Jump to\.\.\.\s*Features\s*Models & Options\s*Downloads & Links\s*Features\s*(.*?)\s*Models & Options',full,re.S)
    r['features_raw']=re.sub(r'\n\s*',' ',m.group(1)).strip() if m else ''
    # tagline
    m2=re.search(r'\n([^\n]+)\n\s*Jump to\.\.\.',full); r['tagline']=m2.group(1).strip() if m2 else ''
    models=[]
    for row in soup.select('.choose-style-row'):
        grp=txt(row.select_one('.choose-style-title'))
        for b in row.select('.choose-model-block'):
            im=b.find('img'); models.append({'group':grp,'code':txt(b.find('span')),'cid':b.get('data-chair-id'),'thumb':im['src'] if im else ''})
    r['models']=models
    dl=[]
    for a in soup.find_all('a',href=True):
        h=a['href']
        if re.search(r'/wp-content/uploads/.*\.(pdf|zip|dwg|rfa|rvt|skp)$',h,re.I):
            dl.append([txt(a) or os.path.basename(h),h])
    seen=set(); r['downloads']=[x for x in dl if not (x[1] in seen or seen.add(x[1]))]
    # links to revit/3d etc
    r['ext_links']=[[txt(a),a['href']] for a in soup.find_all('a',href=True) if re.search(r'bimobject|bimsmith|cet|3dwarehouse|revit|sketchup|configura',a['href'],re.I)]
    rec=soup.find(string=re.compile('We also recommend'))
    r['recommend']=[]
    if rec:
        par=rec.find_parent(['div','section'])
        for _ in range(3):
            if par and len(par.find_all('a'))<2: par=par.parent
        if par: r['recommend']=[txt(a) for a in par.find_all('a') if txt(a)][:6]
    r['chairs']=[]
    for mdl in models:
        if mdl['cid']:
            c=parse_chair(mdl['cid'])
            if c: c['group']=mdl['group']; r['chairs'].append(c)
    json.dump(r,open(f'{OUT}/{key}.json','w'),indent=1)
    print(key,len(models),len(r['downloads']),len(r['chairs']),flush=True)
keys=sys.argv[1:] or list(SERIES)
for k in keys: series(k,SERIES[k])
