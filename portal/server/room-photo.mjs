// The interactive photo: a photo of a room with a slider. Left of the handle every piece of furniture is outlined and
// numbered, and each one opens its product in the catalogue. The website and the editor's preview use this same markup.
// It holds no style attributes, because the dashboard refuses them; public/room-photo.js places the numbers.
import {esc} from './html.mjs';

export const ROOMS = {corporate: 'Corporate & technology', healthcare: 'Healthcare', labs: 'Laboratories', education: 'Education', esd: 'Electronics & ESD', government: 'Government', publicspaces: 'Public spaces & hospitality', other: 'Another room'};

// where the number sits: the middle of the outline, or its widest inside stretch when the middle falls outside
export function middle(poly) {
  const pts = []; for (let i = 0; i + 1 < poly.length; i += 2) pts.push([poly[i], poly[i + 1]]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const cuts = pts.flatMap(([x1, y1], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return y1 <= mid[1] !== y2 <= mid[1] ? [x1 + (mid[1] - y1) * (x2 - x1) / (y2 - y1)] : []; }).sort((a, b) => a - b);
  let best = null; for (let i = 0; i + 1 < cuts.length; i += 2) if (!best || cuts[i + 1] - cuts[i] > best[1] - best[0]) best = [cuts[i], cuts[i + 1]];
  return best && !(best[0] <= mid[0] && mid[0] <= best[1]) ? [(best[0] + best[1]) / 2, mid[1]] : mid;
}

// find(id) gives a product that is on the website now, or nothing; photo, image and link turn what is stored into addresses
export function roomPhoto(d, {key, find, photo, image, link}) {
  const pieces = d.spots.map(s => ({...s, items: s.products.map(find).filter(Boolean)})).filter(s => s.items.length), pct = (n, of) => Math.round(n / of * 10000) / 100;
  if (!pieces.length) return '';
  const to = (s, i) => s.items.length === 1 ? link(s.items[0]) : `#${key}-${i + 1}`, size = `width="${d.w}" height="${d.h}"`;
  return `<div class="rp" data-room-photo><div class="rp-stage"><img class="rp-base" src="${esc(photo(d.img))}" ${size} alt="${esc(d.alt)}">${d.people ? `<img class="rp-people" src="${esc(photo(d.people))}" ${size} alt="">` : ''}
<div class="rp-map"><svg viewBox="0 0 ${d.w} ${d.h}" preserveAspectRatio="none" aria-hidden="true">${pieces.map((s, i) => `<a href="${esc(to(s, i))}" tabindex="-1" data-piece="${i}"><polygon points="${s.poly.join(' ')}" vector-effect="non-scaling-stroke"/></a>`).join('')}</svg>
${pieces.map((s, i) => { const [x, y] = middle(s.poly); return `<a class="rp-pin" href="${esc(to(s, i))}" data-piece="${i}" data-x="${pct(x, d.w)}" data-y="${pct(y, d.h)}"><b aria-hidden="true">${i + 1}</b><span>${esc(s.label)}</span></a>`; }).join('')}</div>
<input class="rp-range" type="range" min="0" max="100" value="60" step="1" aria-label="Slide to show or hide the furniture outlines" hidden></div>
<ol class="rp-list">${pieces.map((s, i) => `<li id="${key}-${i + 1}"><h3><b>${i + 1}</b> ${esc(s.label)}</h3><ul>${s.items.map(p => `<li><a href="${esc(link(p))}">${p.img ? `<img src="${esc(image(p.img))}" alt="" width="${p.w || 900}" height="${p.h || 900}" loading="lazy" decoding="async">` : '<i>Photos on request</i>'}<span><small>${esc(p.maker)}</small>${esc(p.name)}</span></a></li>`).join('')}</ul></li>`).join('')}</ol></div>`;
}
