"""Sunline photos (Artur 2026-12-22: "update the sunline products, they don't have photos yet").

sunlineoffice.com sits behind a Cloudflare challenge, so the sources are
- Cal's own Sunline page (cal-ergonomics.com/manufactures/sunline/, wp page 3976): one photo per line
- the Sunline Select cubicle and Serenity booth cut-outs already in the 3D catalogue
  (catalogue/Catalogue/media/collection-{cubicles-sunline-select,booths-sunline-serenity}-*.webp)

Writes <media>/out/<cid>/page-N.webp (+ <media>/zoom/ when the source is larger) and
<media>/manifest-sunline.jsonl, which build.py reads as the family gallery.
Usage: python3 tools/catalogue/sunline_photos.py --media /tmp/media [--src folder-with-pngs]
"""
import argparse, glob, io, json, os, re, subprocess
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CAL = 'https://cal-ergonomics.com/wp-content/uploads/2026/08/'
CAT = os.path.join(ROOT, 'catalogue', 'Catalogue', 'media')
LINES = {  # family data id -> photos from Cal's Sunline page, then catalogue cut-outs
    'sunline-signature': ['Sunline_Signature_65_High_Multi_Color.png', 'sunlinesignature.png'],
    'sunline-select': ['sunlineselect.png'],
    'sunline-serenity': ['sunlinebooth.png'],
    'sunline-synergy': ['sunlineglasswall.png'],
    'sunline-seating': ['sunlineseating.png'],
    'sunline-accessories': ['sunlineaccessories.png'],
}
CUTS = {'sunline-select': ('collection-cubicles-sunline-select-*.webp', 'Select workstation {}'),
        'sunline-serenity': ('collection-booths-sunline-serenity-*.webp', 'Serenity booth {}')}


def num(p):
    m = re.search(r'-(\w+)\.webp$', p)
    return (0, int(m.group(1))) if m.group(1).isdigit() else (1, 0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--media', required=True)
    ap.add_argument('--src', help='folder already holding the PNGs from Cal\'s page (skips the download)')
    a = ap.parse_args()
    rows = []
    for cid, files in LINES.items():
        items = []
        for fn in files:
            local = os.path.join(a.src, fn) if a.src else ''
            raw = open(local, 'rb').read() if local and os.path.exists(local) else subprocess.run(['curl', '-sf', '--max-time', '60', CAL + fn], check=True, capture_output=True).stdout  # cal-ergonomics.com answers curl, not urllib
            items.append((Image.open(io.BytesIO(raw)).convert('RGB'), CAL + fn, 'photo', None))
        if cid in CUTS:
            pat, label = CUTS[cid]
            for p in sorted(glob.glob(os.path.join(CAT, pat)), key=num):
                code = re.search(r'-(\w+)\.webp$', p).group(1)
                items.append((Image.open(p).convert('RGBA'), 'catalogue/Catalogue/media/' + os.path.basename(p), 'cutout',
                              label.format('ADA' if code == 'ada' else code)))
        for i, (im, url, kind, label) in enumerate(items):
            key = f'{cid}/page-{i}'
            out = os.path.join(a.media, 'out', key + '.webp')
            os.makedirs(os.path.dirname(out), exist_ok=True)
            src_size = im.size
            if kind == 'photo':
                w = im.copy(); w.thumbnail((1400, 1400), Image.LANCZOS); w.save(out, 'WEBP', quality=84, method=5)
                if max(src_size) > 1500:
                    z = os.path.join(a.media, 'zoom', key + '.webp'); os.makedirs(os.path.dirname(z), exist_ok=True)
                    zz = im.copy(); zz.thumbnail((2000, 2000), Image.LANCZOS); zz.save(z, 'WEBP', quality=84, method=5)
            else:
                w = im; w.save(out, 'WEBP', quality=88, method=5)
            r = {'key': key, 'url': url, 'src_size': list(src_size), 'kind': kind, 'size': list(w.size), 'bytes': os.path.getsize(out)}
            if label:
                r['label'] = label
            rows.append(r)
    with open(os.path.join(a.media, 'manifest-sunline.jsonl'), 'w') as fh:
        fh.write('\n'.join(json.dumps(r) for r in rows) + '\n')
    print(len(rows), 'images')


if __name__ == '__main__':
    main()
