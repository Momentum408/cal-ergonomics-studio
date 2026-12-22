// Link preview pictures, 1200 x 630: one per product family and one per kind of page, from the site's own photos.
// node tools/site/share-cards.mjs   (needs Playwright; then run tools/site/shell.py)
import {createRequire} from 'node:module';
import {existsSync, mkdirSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {serve} from './serve.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url)), out = join(root, 'assets/share'), {chromium} = createRequire(import.meta.url)('playwright');
mkdirSync(out, {recursive: true});
const {url, close} = await serve(), esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const cards = [['home', 'tech-office-film-v19/entrance.webp', 'Commercial furniture by space'], ['spaces', 'assets/healthcare-room.webp', 'Business spaces'], ['corporate', 'tech-office-film-v19/office.webp', 'Corporate & technology'],
  ['showroom', 'about/media/showroom.webp', 'Cupertino showroom'], ['about', 'about/media/design.webp', 'The right rep in the room']].map(([name, photo, title]) => ({name, photo, title, room: true}));
for (const id of readdirSync(join(root, 'products'))) {
  const file = join(root, 'products', id, 'index.html'); if (id === 'sections' || !existsSync(file)) continue;
  const page = readFileSync(file, 'utf8'), ld = [...page.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].filter(m => m[1].trim()).map(m => JSON.parse(m[1])).find(d => d['@type'] === 'Product');
  if (ld?.image) cards.push({name: 'product-' + id, photo: 'products/media/' + ld.image.split('/products/media/')[1], title: ld.name, maker: ld.brand.name});
}
const html = c => `<!doctype html><meta charset="utf-8"><base href="${url}"><style>@font-face{font-family:S;src:url(assets/saira.woff2);font-weight:100 900}@font-face{font-family:I;src:url(assets/instrument-serif.woff2)}
*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;font-family:S;background:#0f2225;color:#e2efee;display:grid;grid-template-columns:${c.room ? '1fr' : '520px 1fr'};position:relative}
.t{padding:64px 40px 56px 64px;display:flex;flex-direction:column;justify-content:space-between;z-index:1}${c.room ? '.t{position:absolute;inset:0;background:linear-gradient(90deg,#081618e6,#08161899 45%,#08161800 80%)}' : ''}
.b{font-size:34px;letter-spacing:-.06em}h1{font:400 ${c.title.length > 26 ? 66 : 84}px/1 I;letter-spacing:-.02em;max-width:${c.room ? 620 : 430}px;overflow-wrap:anywhere}p{font-size:26px;margin-bottom:14px;color:#f08a6c;font-weight:600}
img{width:100%;height:630px;object-fit:${c.room ? 'cover' : 'contain'};background:#fff;${c.room ? '' : 'padding:36px'}}</style><div class="t"><div class="b">Cal <b>Ergonomics</b></div><div>${c.maker ? `<p>${esc(c.maker)}</p>` : ''}<h1>${esc(c.title)}</h1></div></div><img src="${c.photo}">`;
const browser = await chromium.launch(), list = cards.slice(), bad = [];
await Promise.all(Array.from({length: 4}, async () => {
  const page = await browser.newPage({viewport: {width: 1200, height: 630}});
  await page.route('**/__card', r => r.fulfill({contentType: 'text/html', body: page.card}));
  for (let c; (c = list.shift());) {
    page.card = html(c); await page.goto(url + '__card'); await page.evaluate(() => document.fonts.ready);
    if (!await page.evaluate(() => document.images[0].naturalWidth)) { bad.push(c.name + ' ' + c.photo); continue; }
    await page.screenshot({path: join(out, c.name + '.jpg'), type: 'jpeg', quality: 80});
  }
}));
await browser.close(); close(); console.log(cards.length - bad.length, 'cards', bad);
