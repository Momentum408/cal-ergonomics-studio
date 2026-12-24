// Finds the words and photos on the website's own pages that staff may change, and lays published changes over them.
// Only plain pieces are offered: a heading, text, list item or caption holding nothing but words, bold, slanted words
// and line breaks. Links, counts, menus and anything a script fills in stay as they were built. A piece is known by a
// fingerprint of its original words, so a change never lands on the wrong piece if the page itself is rebuilt later.
import {createHash} from 'node:crypto';
import {esc} from './html.mjs';

export const PAGES = [
  {id: 'home', name: 'Homepage', path: '/', about: 'The headline, the introduction and how Cal can help.'},
  {id: 'about', name: 'About', path: '/about/', about: 'What Cal does, the team, and their photos.', photos: true},
  {id: 'showroom', name: 'Showroom', path: '/showroom/', about: 'The invitation and opening hours.', skip: /chair-(title|description)|class="end-title"/},
  {id: 'spaces', name: 'Spaces', path: '/spaces/', about: 'The seven kinds of space, with their photos.', photos: true},
  {id: 'manufacturers', name: 'Manufacturers', path: '/manufacturers/', about: 'The introduction above the list of lines.', until: 'mk-flip'},
];
export const pageAt = path => PAGES.find(p => p.path === path);
const SHUT = /<(script|style|noscript|nav|dialog|form|button|template|svg|select)\b[\s\S]*?<\/\1>|<!--[\s\S]*?-->/g, SKIP = /\s(hidden|aria-live|data-(?!reveal\b)[\w-]+)\b|class="[^"]*\b(sr-only|vh|card-meta|maker)\b/;
const TEXT = /<(h1|h2|h3|p|li|figcaption|span(?= class="ab-(?:role|sub)"))\b([^>]*)>((?:[^<]|<\/?(?:em|strong)>|<sup class="tm">[®™]<\/sup>|<br\s*\/?>)+)<\/\1>/g, IMG = /<img\b[^>]*>/g;
const NAMED = {amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ', rsquo: '’', lsquo: '‘', mdash: '—', ndash: '–', middot: '·'};
const plain = s => s.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (a, d, x, n) => d ? String.fromCodePoint(+d) : x ? String.fromCodePoint(parseInt(x, 16)) : NAMED[n] ?? a);
// *slanted* and **bold**, and a new line for a line break
export const toWords = html => plain(html.replace(/\s+/g, ' ').replace(/ ?<br\s*\/?> ?/g, '\n').replace(/<\/?strong>/g, '**').replace(/<\/?em>/g, '*').replace(/<[^>]+>/g, '')).trim();
export const toHtml = words => esc(words.trim()).replace(/&#39;/g, "'").replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*\n]+)\*/g, '<em>$1</em>').replace(/[®™]/g, c => `<sup class="tm">${c}</sup>`).replace(/\s*\n\s*/g, ' <br>'); // the space keeps words apart where a phone hides the line break
const attr = (tag, name) => plain(new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] || '');

export function pieces(page, html) {
  const from = html.indexOf('<main'), end = html.indexOf('</main>'), stop = page.until ? html.indexOf(page.until, from) : -1, to = stop < 0 ? end : stop, out = [], seen = new Map();
  if (from < 0 || to < 0) return out;
  const body = (html.slice(0, from).replace(/[^\n]/g, ' ') + html.slice(from, to)).replace(SHUT, m => ' '.repeat(m.length));
  const key = (tag, was) => { const k = `${tag}-${createHash('sha256').update(was).digest('hex').slice(0, 10)}`, n = seen.get(k) || 0; seen.set(k, n + 1); return `${k}-${n}`; };
  for (const m of body.matchAll(TEXT)) {
    const was = toWords(m[3]); if (!was || SKIP.test(m[2]) || page.skip?.test(m[2]) || /^\d+ (famil|file|model|product)/.test(was)) continue;
    const start = m.index + m[0].indexOf('>') + 1; out.push({key: key(m[1], was), tag: m[1], was, lead: /eyebrow/.test(m[2]), start, end: start + m[3].length});
  }
  if (page.photos) for (const m of body.matchAll(IMG)) { const src = attr(m[0], 'src'); if (!src || /\/logos\/|^data:/.test(src)) continue; out.push({key: key('img', src), tag: 'img', was: src, alt: attr(m[0], 'alt'), start: m.index, end: m.index + m[0].length}); }
  return out.sort((a, b) => a.start - b.start);
}
export function rewrite(page, html, data) {
  if (!data || !Object.keys(data).length) return html;
  const up = page.path === '/' ? '' : '../';
  for (const p of pieces(page, html).reverse()) {
    const c = Object.hasOwn(data, p.key) && data[p.key]; if (!c) continue;
    const now = p.tag === 'img' ? html.slice(p.start, p.end).replace(/\s(?:srcset|sizes|width|height|alt|src)="[^"]*"/g, '').replace(/^<img/, () => `<img src="${up}products/${esc(c.img)}" width="${+c.w}" height="${+c.h}" alt="${esc(c.alt)}"`) : toHtml(c.text);
    html = html.slice(0, p.start) + now + html.slice(p.end);
  }
  return html;
}
