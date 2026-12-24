// Routes for interactive photos. The database checks every one again before it is kept or shown (migration 0023).
import {HttpError} from './backend.mjs';
import {ROOMS} from './room-photo.mjs';
import * as v from './slider-views.mjs';

const PHOTO = /^site-photos\/[0-9a-f]{64}\.(webp|jpg|png)$/, SAVED = new Set(['draft', 'published', 'hidden']);
const slugOf = s => { const t = s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 55).replace(/-+$/, ''); return t.length > 1 ? t : 'room'; };
const line = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const words = d => JSON.stringify([d.title, d.room, d.alt, d.img, d.people, d.spots.map(s => [s.label, s.products, s.poly])]);

export function sliderRoutes({base, editor, get, rpc, go, uuidOf, one, UUID, everything, attempt, changed}) {
  const S = `${base}/sliders`, ONE = `${S}/(${UUID})`, blank = {title: '', room: '', alt: '', img: '', w: 0, h: 0, people: '', spots: []};
  function read(form) {
    let d; try { d = JSON.parse(String(form.data || '{}')); } catch { d = null; }
    if (!d || typeof d !== 'object') throw new HttpError(422, 'That photo could not be read. Open the page again.');
    const n = x => Number.isFinite(+x) ? Math.round(+x) : 0, photo = x => PHOTO.test(x) ? x : '';
    return {title: line(form.title, 80), room: Object.hasOwn(ROOMS, form.room) ? form.room : '', alt: line(form.alt, 400), img: photo(d.img), w: n(d.w), h: n(d.h), people: photo(d.people),
      spots: (Array.isArray(d.spots) ? d.spots : []).slice(0, 41).map(s => ({label: line(s?.label, 60), products: (Array.isArray(s?.products) ? s.products : []).map(String).slice(0, 7), poly: (Array.isArray(s?.poly) ? s.poly : []).slice(0, 122).map(n)}))};
  }
  async function page(ctx, id, {error, d, form, saved, maker} = {}) {
    const [rows, products, versions] = await Promise.all([id ? get(ctx, `sliders?id=eq.${id}`) : [], everything(ctx), id ? get(ctx, `slider_versions?slider_id=eq.${id}&order=version.desc&limit=50&select=version,by_name,at,title:data->>title`) : []]), s = id ? one(rows) : null;
    return {title: s ? s.draft.title : 'Make a slider photo', scripts: ['sliders.js', 'room-photo.js'], body: v.edit({s, d: d || s?.draft || blank, products, versions, error, form, saved: SAVED.has(saved) ? saved : '', maker: products.find(p => p.slug === maker)?.maker})};
  }
  async function save(ctx, id, form) {
    const d = read(form);
    return attempt(async () => {
      const put = (p_id, p_version) => rpc(ctx, 'save_slider', {p_id, p_key: p_id ? null : uuidOf(form.key), p_version, p_slug: slugOf(d.title), p_data: d}), kept = await put(id, id ? +form.version || 0 : null);
      if (!id) { // the first form sent again, from the back button: what was typed since is kept too
        const [was] = await get(ctx, `sliders?id=eq.${kept}&select=version,draft`);
        if (words(was.draft) !== words(d)) { if (was.version > 1) throw new HttpError(409, 'This photo was already saved and has changed since. Open it from Slider photos.'); await put(kept, was.version); }
      }
      if (form.do !== 'publish') return go(`${S}/${kept}?saved=draft`);
      // the draft is safe from here on, so a refusal to publish is shown on its own page
      const [row] = await get(ctx, `sliders?id=eq.${kept}&select=version`);
      return attempt(async () => { await changed(ctx, () => rpc(ctx, 'publish_slider', {p_id: kept, p_version: row.version})); return go(`${S}/${kept}?saved=published`); }, error => page(ctx, kept, {error}));
    }, error => page(ctx, id, {error, d, form}));
  }
  return [
    [`GET ${S}`, async ({ctx}) => { editor(ctx); return {title: 'Slider photos', body: v.list({rows: await get(ctx, 'sliders?order=updated_at.desc&limit=200')})}; }],
    [`GET ${S}/new`, ({ctx, url}) => { editor(ctx); return page(ctx, null, {maker: url.searchParams.get('maker')}); }],
    [`POST ${S}/new`, ({ctx, form}) => { editor(ctx); return save(ctx, null, form); }],
    [`GET ${ONE}`, ({ctx, m, url}) => { editor(ctx); return page(ctx, m[1], {saved: url.searchParams.get('saved')}); }],
    [`POST ${ONE}`, ({ctx, m, form}) => { editor(ctx); return save(ctx, m[1], form); }],
    [`POST ${ONE}/hide`, ({ctx, m, form}) => { editor(ctx); return attempt(async () => { await changed(ctx, () => rpc(ctx, 'hide_slider', {p_id: m[1], p_version: +form.version || 0})); return go(`${S}/${m[1]}?saved=hidden`); }, error => page(ctx, m[1], {error})); }],
    [`POST ${ONE}/restore`, ({ctx, m, form}) => { editor(ctx); return attempt(async () => { await changed(ctx, () => rpc(ctx, 'restore_slider', {p_id: m[1], p_version: +form.version || 0, p_to: +form.to || 0})); return go(`${S}/${m[1]}?saved=published`); }, error => page(ctx, m[1], {error})); }],
  ];
}
