import json,re,os,sys,subprocess,time,hashlib
from bs4 import BeautifulSoup
from urllib.parse import urljoin
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
CACHE='/tmp/src/pages'; os.makedirs(CACHE,exist_ok=True)
def get(u):
    f=CACHE+'/'+hashlib.md5(u.encode()).hexdigest()
    if os.path.exists(f): return open(f,errors='replace').read()
    for i in range(3):
        r=subprocess.run(['curl','-sL','-A',UA,'--max-time','60',u],capture_output=True)
        if r.returncode==0 and r.stdout:
            s=r.stdout.decode('utf-8','replace'); open(f,'w').write(s); return s
        time.sleep(2)
    return ''
def t(x): return re.sub(r'\s+',' ',x).strip()
def links(page,pat):
    s=get(page); out=[]
    for m in re.finditer(r'href="([^"]+)"',s):
        h=urljoin(page,m.group(1).replace('&amp;','&')).split('#')[0]
        if re.search(pat,h) and h not in out and h.rstrip('/')!=page.rstrip('/'): out.append(h)
    return out
def shopify(base,handle):
    s=get(f'{base}/products/{handle}.json')
    try: p=json.loads(s)['product']
    except Exception: return None
    body=BeautifulSoup(p.get('body_html') or '','lxml')
    return {'url':f'{base}/products/{handle}','name':p['title'],'desc':[t(x.get_text(' ')) for x in body.find_all(['p','li']) if t(x.get_text(' '))][:30],
            'images':[i['src'] for i in p.get('images',[])][:12],'variants':[[v['title'],v.get('sku'),v.get('price')] for v in p.get('variants',[])][:60],
            'options':[[o['name'],o['values']] for o in p.get('options',[])],'type':p.get('product_type'),'tags':p.get('tags')}
def page(u):
    s=get(u); soup=BeautifulSoup(s,'lxml')
    def meta(p):
        m=soup.find('meta',attrs={'property':p}) or soup.find('meta',attrs={'name':p}); return m['content'] if m and m.get('content') else ''
    for x in soup(['script','style','noscript','header','footer','nav']): x.decompose()
    h1=soup.find('h1')
    imgs=[]
    for im in soup.find_all('img'):
        src=im.get('data-src') or im.get('src') or ''
        if im.get('srcset'):
            c=[p.strip().split(' ')[0] for p in im['srcset'].split(',') if p.strip()]
            if c: src=c[-1]
        src=urljoin(u,src)
        if not src.startswith('http') or re.search(r'logo|icon|\.svg|data:image|1x1|placeholder|flag',src,re.I): continue
        if src not in imgs: imgs.append(src)
    og=meta('og:image')
    if og and og not in imgs: imgs.insert(0,og)
    pdfs=[]
    for a in soup.find_all('a',href=True):
        h=urljoin(u,a['href'])
        if re.search(r'\.(pdf|zip|dwg|rfa|skp)(\?|$)',h,re.I) and h not in [p[1] for p in pdfs]: pdfs.append([t(a.get_text(' ')) or os.path.basename(h.split('?')[0]),h])
    paras=[t(p.get_text(' ')) for p in soup.find_all(['p','li','h2','h3','h4','td','th']) if 3<len(t(p.get_text(' ')))<600]
    seen=set(); paras=[p for p in paras if not (p in seen or seen.add(p))]
    return {'url':u,'name':t(h1.get_text(' ')) if h1 else t(meta('og:title')),'ogtitle':meta('og:title'),'meta':meta('og:description') or meta('description'),'images':imgs[:24],'pdfs':pdfs[:30],'text':paras[:120]}
if __name__=='__main__':
    print(json.dumps(page(sys.argv[1]),indent=1)[:3000])
