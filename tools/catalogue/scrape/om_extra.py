import json,glob,re,sys
sys.path.insert(0,'/tmp/scripts')
from crawl import get,t
from bs4 import BeautifulSoup
extra=[]
for f in sorted(glob.glob('/tmp/src/om/data/*.json')):
    d=json.load(open(f)); s=get(d['url']); soup=BeautifulSoup(s,'lxml')
    fe=soup.select_one('.series-features')
    d['features']=[t(li.get_text(' ')) for li in fe.find_all('li')] if fe else []
    d['lifestyle']=[a['href'] for a in soup.select('.features-gallery-slider a[href]')]
    # revit / bim links anywhere
    d['bim']=[[t(a.get_text(' ')),a['href']] for a in soup.find_all('a',href=True) if re.search(r'revit|bim|\.rfa|cet|sketchup|3d model',a.get_text(' ')+a['href'],re.I)]
    json.dump(d,open(f,'w'),indent=1)
    for i,u in enumerate(d['lifestyle'][:6]): extra.append({'key':f"{d['key']}/life-{i}",'url':u,'kind':'photo'})
    print(d['key'],len(d['features']),len(d['lifestyle']),d['bim'][:3])
json.dump(extra,open('/tmp/src/media_tasks_extra.json','w'))
