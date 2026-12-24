// The website's colour template: the admin page that chooses it, and the public pages wearing it as they are sent.
// The colours are the site's own files, made by tools/theme/templates.py. A page takes part only if it loads
// assets/templates.js; product, catalogue, maker and library pages don't, so they stay white.
import {html, when} from './html.mjs';
import {adminTabs} from './layout.mjs';

export const TEMPLATES = [
  ['ocean', 'Deep Ocean & Coral', 'Dark green-blue with coral buttons. The original look.'],
  ['navy', 'Midnight Navy & Brass', 'Dark navy with brass buttons.'],
  ['evergreen', 'Evergreen & Clay', 'Dark forest green with clay buttons.'],
  ['graphite', 'Graphite & Sky', 'Neutral charcoal with sky-blue buttons.'],
  ['linen', 'Warm Linen & Terracotta', 'Light and warm, with terracotta buttons and a deep brown footer.'],
  ['cloud', 'Cloud & Cobalt', 'Light and cool, with cobalt buttons and a navy footer.'],
];
const known = id => TEMPLATES.some(([t]) => t === id);
const TAG = /[ \t]*<script src="([./]*)assets\/templates\.js(\?v=[\w-]*)?" data-sheet="(home|pages)"><\/script>\n?/;

// Written into the page here, so it needs no script and never flashes the wrong colours. ?template=navy previews one.
export function coloured(page, chosen, asked) {
  const tag = TAG.exec(page), id = known(asked) ? asked : chosen;
  if (!tag) return page;
  const [line, root, v = '', sheet] = tag, on = id !== 'ocean' && known(id);
  page = page.replace(line, () => on ? `  <link rel="stylesheet" href="${root}assets/templates-${sheet}.css${v}">\n` : '');
  if (!on) return page;
  return page.replace(/<html\b/i, m => `${m} data-template="${id}"`)
    .replace(/<link rel="stylesheet" href="([./]*)office-surface\/room\.css[^>]*>/, (m, at) => `${m}<link rel="stylesheet" href="${at}office-surface/room-templates.css${v}">`);
}

const C = '/portal/admin/colors';
const view = ({look, error, saved}) => html`<div class="head"><div><p class="eyebrow">Admin</p><h1>Website colors</h1></div></div>${adminTabs('/colors')}${error ? html`<p class="error" role="alert">${error}</p>` : ''}
${saved ? html`<p class="notice" role="status">Saved. The website now uses ${TEMPLATES.find(([id]) => id === look.template)[1]}. <a href="/">See the website</a></p>` : ''}
<p class="lede">Choose the colors of the whole website. Every visitor sees your choice. Catalogs and product pages always stay white.</p>
${look.updated_at ? html`<p class="muted">Last changed by ${look.by_name}, ${when(look.updated_at)}.</p>` : ''}
<form method="post" action="${C}" class="form" data-once><fieldset class="looks"><legend class="vh">Color template</legend>${TEMPLATES.map(([id, name, text]) => html`<div class="card look"><label><img src="/assets/template-previews/${id}.webp" alt="" width="720" height="450"><span class="look-name"><input type="radio" name="template" value="${id}" required${id === look.template ? html` checked` : ''}> <b>${name}</b></span><span class="muted">${text}</span></label><p><a href="/?template=${id}" target="_blank" rel="noopener">Preview<span class="vh"> ${name} on the homepage, in a new tab</span></a></p></div>`)}</fieldset>
<button class="btn go">Use these colors</button></form>`;

export function colorRoutes({api, go, needStaff, one, record}) {
  const page = async (ctx, more = {}) => ({title: 'Website colors', body: view({look: one(await api.get(ctx.token, 'site_look')), ...more})});
  return [
    [`GET ${C}`, ({ctx, url}) => { needStaff(ctx, 'admin'); return page(ctx, {saved: url.searchParams.has('saved')}); }],
    [`POST ${C}`, async ({ctx, form}) => {
      needStaff(ctx, 'admin');
      try { await api.rpc(ctx.token, 'set_site_template', {p_template: String(form.template || '')}); }
      catch (e) { if (e.status !== 422) throw e; return {...await page(ctx, {error: e.message}), status: 422}; }
      await record.refresh(); return go(`${C}?saved`);
    }],
  ];
}
