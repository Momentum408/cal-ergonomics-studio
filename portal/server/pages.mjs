// Routes for changing the website's own pages (migration 0031). What can be changed is decided by site-pages.mjs from the
// page itself, so a form can't add, move or remove anything; it only fills in pieces that are really there.
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {HttpError} from './backend.mjs';
import {coloured} from './site-colors.mjs';
import {PAGES, pieces, rewrite} from './site-pages.mjs';
import * as v from './page-views.mjs';

const PHOTO = /^site-photos\/[0-9a-f]{64}\.(webp|jpg|png)$/, SAVED = new Set(['draft', 'published']);

export function pageRoutes({base, editor, get, rpc, go, one, attempt, changed, record, siteRoot}) {
  const P = `${base}/pages`, ONE = `${P}/([a-z][a-z-]{1,39})`, pageOf = m => one(PAGES.filter(p => p.id === m[1])), source = p => readFile(join(siteRoot, p.path, 'index.html'), 'utf8');
  const rowOf = async (ctx, p) => (await get(ctx, `site_pages?id=eq.${p.id}`))[0] || {id: p.id, draft: {}, live: {}, published: 0, version: 0};
  // only what differs from the page as it was built is kept
  function read(list, form) {
    const d = {};
    for (const x of list) {
      if (x.tag === 'img') { const img = String(form[`${x.key}_img`] || ''); if (PHOTO.test(img)) d[x.key] = {was: x.was, img, w: Math.min(Math.max(Math.round(+form[`${x.key}_w`]) || 0, 0), 20000), h: Math.min(Math.max(Math.round(+form[`${x.key}_h`]) || 0, 0), 20000), alt: String(form[`${x.key}_alt`] ?? '').replace(/\s+/g, ' ').trim()}; continue; }
      if (form[x.key] === undefined) continue;
      const text = String(form[x.key]).replace(/\r/g, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
      if (text !== x.was) d[x.key] = {was: x.was, text};
    }
    return d;
  }
  async function edit(ctx, p, {error, d, form, saved} = {}) {
    const [html, row, versions] = await Promise.all([source(p), rowOf(ctx, p), get(ctx, `site_page_versions?page_id=eq.${p.id}&order=version.desc&limit=50&select=version,by_name,at`)]), list = pieces(p, html), keys = new Set(list.map(x => x.key));
    return {title: p.name, scripts: ['website.js'], body: v.edit({p, row, list, d: d || row.draft, lost: Object.entries(row.draft).filter(([k]) => !keys.has(k)).map(([, x]) => x), versions, error, version: form?.version, saved: SAVED.has(saved) ? saved : ''})};
  }
  return [
    [`GET ${P}`, async ({ctx}) => { editor(ctx); const rows = await get(ctx, 'site_pages'); return {title: 'Pages', body: v.list({pages: PAGES, rows: new Map(rows.map(r => [r.id, r]))})}; }],
    [`GET ${ONE}`, ({ctx, m, url}) => { editor(ctx); return edit(ctx, pageOf(m), {saved: url.searchParams.get('saved')}); }],
    [`POST ${ONE}`, async ({ctx, m, form}) => { editor(ctx); const p = pageOf(m), d = read(pieces(p, await source(p)), form); return attempt(async () => {
      const version = await rpc(ctx, 'save_site_page', {p_id: p.id, p_version: +form.version || 0, p_data: d});
      if (form.do === 'preview') return go(`${P}/${p.id}/preview`);
      if (form.do !== 'publish') return go(`${P}/${p.id}?saved=draft`);
      return attempt(async () => { await changed(ctx, () => rpc(ctx, 'publish_site_page', {p_id: p.id, p_version: version})); return go(`${P}/${p.id}?saved=published`); }, error => edit(ctx, p, {error}));
    }, error => edit(ctx, p, {error, d, form})); }],
    [`GET ${ONE}/preview`, async ({ctx, m}) => { editor(ctx); const p = pageOf(m), [html, row] = await Promise.all([source(p), rowOf(ctx, p)]);
      // the draft first, then everything else that is published, as a visitor would get it
      return {preview: v.preview(p, coloured(record.current().page(p.path, rewrite(p, html, row.draft), {draft: true}), record.template()))}; }],
    [`POST ${ONE}/restore`, ({ctx, m, form}) => { editor(ctx); const p = pageOf(m); return attempt(async () => { if (!/^\d{1,6}$/.test(form.to)) throw new HttpError(404, 'Not found.'); await changed(ctx, () => rpc(ctx, 'restore_site_page', {p_id: p.id, p_version: +form.version || 0, p_to: +form.to})); return go(`${P}/${p.id}?saved=published`); }, error => edit(ctx, p, {error})); }],
  ];
}
