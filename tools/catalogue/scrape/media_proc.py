import json,os,sys,subprocess,io,hashlib
import numpy as np
from PIL import Image
UA="Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
shard,n=int(sys.argv[1]),int(sys.argv[2])
T=json.load(open(os.environ.get('TASKS','/tmp/src/media_tasks.json')))
OUT='/tmp/media/out'; ORIG='/tmp/media/orig'; os.makedirs(OUT,exist_ok=True); os.makedirs(ORIG,exist_ok=True)
from rembg import remove,new_session
S=new_session('isnet-general-use')
man=open(f'/tmp/media/manifest-{os.environ.get("MTAG","")}{shard}.jsonl','a')
done={json.loads(l)['key'] for l in open(f'/tmp/media/manifest-{os.environ.get("MTAG","")}{shard}.jsonl')} if os.path.exists(f'/tmp/media/manifest-{os.environ.get("MTAG","")}{shard}.jsonl') else set()
for i,t in enumerate(T):
    if i%n!=shard or t['key'] in done: continue
    of=ORIG+'/'+hashlib.md5(t['url'].encode()).hexdigest()
    if not os.path.exists(of):
        subprocess.run(['curl','-sL','-A',UA,'--max-time','60','-o',of,t['url']])
    rec={'key':t['key'],'url':t['url']}
    try:
        im=Image.open(of); im.load()
        if getattr(im,'n_frames',1)>1: im.seek(0)
        im=im.convert('RGBA')
        w,h=im.size; rec['src_size']=[w,h]
        if w<200 or h<150: raise Exception('small')
        a=np.asarray(im.convert('RGB'))
        border=np.concatenate([a[:6].reshape(-1,3),a[-6:].reshape(-1,3),a[:,:6].reshape(-1,3),a[:,-6:].reshape(-1,3)])
        alpha_src=np.asarray(im)[...,3]
        transparent=(alpha_src<10).mean()>0.05
        studio=transparent or (border.mean()>232 and border.std()<14)
        im.thumbnail((1400,1400))
        if studio:
            o=im if transparent else remove(im.convert('RGB'),session=S)
            al=np.asarray(o)[...,3]
            ys,xs=np.where(al>8)
            if len(xs)==0: raise Exception('empty')
            pad=6; box=(max(0,xs.min()-pad),max(0,ys.min()-pad),min(o.width,xs.max()+pad+1),min(o.height,ys.max()+pad+1))
            o=o.crop(box); o.thumbnail((900,900))
            rec['kind']='cutout'; rec['fill']=float((al>8).mean())
        else:
            o=im.convert('RGB'); o.thumbnail((1400,1400)); rec['kind']='photo'
        p=f"{OUT}/{t['key']}.webp"; os.makedirs(os.path.dirname(p),exist_ok=True)
        o.save(p,'WEBP',quality=80,method=4); rec['size']=list(o.size); rec['bytes']=os.path.getsize(p)
    except Exception as e:
        rec['err']=str(e)[:100]
    man.write(json.dumps(rec)+'\n'); man.flush()
print('done',shard)
