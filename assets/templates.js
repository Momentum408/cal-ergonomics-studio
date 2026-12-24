// Colour templates for the website. The visitor picks one from the palette button in the header or footer and
// this browser remembers it. Loaded in <head> before anything paints, so a page never flashes the wrong colours.
// Colours come from tools/theme/templates.py. Product, catalogue, maker and library pages do not load this file:
// they always keep their white look.
(() => {
  // The template people see before they pick one. '' is Deep Ocean & Coral, the site's own stylesheets.
  const SITE_DEFAULT = '';
  const V = '1';
  const TEMPLATES = [
    ['', 'Deep Ocean & Coral', '#0d2022', '#173236', '#f08a6c'],
    ['navy', 'Midnight Navy & Brass', '#101a30', '#22345c', '#e8bd68'],
    ['evergreen', 'Evergreen & Clay', '#13261d', '#24483a', '#e9a07c'],
    ['graphite', 'Graphite & Sky', '#1c1e21', '#34373d', '#86c3f7'],
    ['linen', 'Warm Linen & Terracotta', '#f7f1e6', '#e2d3b9', '#a4432a'],
    ['cloud', 'Cloud & Cobalt', '#eff3f9', '#cbd8ea', '#2350c8'],
  ];
  const me = document.currentScript, base = new URL('.', me.src), root = document.documentElement;
  const sheet = new URL(`templates-${me.dataset.sheet}.css?v=${V}`, base).href;
  const roomSheet = new URL(`../office-surface/room-templates.css?v=${V}`, base).href;
  const known = id => TEMPLATES.some(t => t[0] === id);
  const KEY = 'cal-template';
  const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const asked = new URLSearchParams(location.search).get('template');   // ?template=navy shows one without saving it
  let current = [asked, read(), SITE_DEFAULT].find(id => id !== null && known(id)) ?? '';
  let loaded = false;

  function loadSheet(parsing) {
    if (loaded) return Promise.resolve();
    loaded = true;
    if (parsing) { document.write(`<link rel="stylesheet" href="${sheet}">`); return Promise.resolve(); }
    return new Promise(done => {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: sheet });
      link.onload = link.onerror = done;
      document.head.append(link);
    });
  }
  // The interactive office lives in a shadow root, which page styles cannot reach.
  function paintRoom() {
    const shadow = document.querySelector('office-furniture-room')?.shadowRoot;
    if (!shadow) return;
    let link = shadow.querySelector('link[data-template-sheet]');
    if (current && !link) {
      link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: roomSheet });
      link.dataset.templateSheet = '';
      [...shadow.querySelectorAll('link[rel=stylesheet]')].pop()?.after(link);
    }
    if (link) link.media = current ? 'all' : 'not all';
  }
  function mark() {
    if (current) root.dataset.template = current; else delete root.dataset.template;
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) { meta.dataset.site ??= meta.content; meta.content = current ? TEMPLATES.find(t => t[0] === current)[2] : meta.dataset.site; }
    document.querySelectorAll('[data-template-id]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.templateId === current)));
    paintRoom();
  }
  async function choose(id) {
    current = id;
    try { localStorage.setItem(KEY, id); } catch { /* private window: applies to this page only */ }
    if (id) await loadSheet(false);
    mark();
  }

  if (current) loadSheet(true);
  mark();

  const STYLE = `
:root{--tpl-a:#f08a6c;--tpl-b:#2b6b72}
.tpl{position:relative;flex:none;display:inline-flex;color:inherit}
.lib-header .tpl{order:3}
.tpl-btn{display:grid;place-items:center;width:2.5rem;height:2.5rem;padding:0;border:0;border-radius:50%;background:transparent;color:inherit;cursor:pointer}
.tpl-btn i{width:1.35rem;height:1.35rem;border-radius:50%;border:2px solid currentColor;background:linear-gradient(90deg,var(--tpl-a) 50%,var(--tpl-b) 50%)}
.tpl-btn:focus-visible,.tpl-opt:focus-visible{outline:3px solid var(--tpl-a);outline-offset:2px}
.tpl-panel{position:fixed;z-index:60;width:min(19rem,calc(100vw - 1.5rem));max-height:calc(100dvh - 1.5rem);overflow:auto;padding:.9rem;border:1px solid #cfd5d6;border-radius:.8rem;background:#fff;color:#14201f;box-shadow:0 18px 50px #00000047;font-size:.92rem;text-align:left;letter-spacing:0}
.tpl-panel[hidden]{display:none}
.tpl-panel p{margin:0 .3rem .6rem;font-size:.92rem;font-weight:600;color:#14201f}
.tpl-panel small{display:block;margin:.6rem .3rem 0;font-size:.8rem;line-height:1.4;color:#4d5a5a}
.tpl-opt{display:flex;align-items:center;gap:.75rem;width:100%;min-height:44px;padding:.35rem .5rem;border:1px solid transparent;border-radius:.55rem;background:transparent;color:#14201f;font:inherit;text-align:left;cursor:pointer}
.tpl-opt:hover{background:#f0f3f3}
.tpl-opt[aria-pressed=true]{border-color:#14201f;font-weight:600}
.tpl-opt span{flex:none;display:flex;width:3.3rem;height:1.6rem;border-radius:.35rem;overflow:hidden;border:1px solid #00000026}
.tpl-opt span i{flex:1}
.tpl-foot{margin-top:.9rem;display:inline-flex;align-items:center;gap:.5rem;min-height:44px;padding:0;border:0;background:transparent;color:inherit;font:inherit;text-decoration:underline;text-underline-offset:.25em;cursor:pointer}
@media (max-width:385px){.lib-header .tpl{display:none}}
@media (max-width:379px),(min-width:901px) and (max-width:1130px){header:not(.lib-header):not(.chapter-header) .tpl{display:none}}
@media (max-width:480px){.chapter-header .tpl{display:none}}
@media (min-width:1101px) and (max-width:1365px){.lib-header #main-nav[data-navfx]{gap:.1rem!important;font-size:.84rem}.lib-header #main-nav[data-navfx]>a{padding-inline:.38rem}}
@media (min-width:901px) and (max-width:1400px){.lib-header{gap:.5rem}.lib-header .tpl-btn{width:2rem;height:2rem}.lib-header .hb-l{white-space:nowrap}}
@media print{.tpl,.tpl-foot,.tpl-panel{display:none}}`;

  function build() {
    document.head.append(Object.assign(document.createElement('style'), { textContent: STYLE }));
    const panel = document.createElement('div');
    panel.className = 'tpl-panel'; panel.id = 'tpl-panel'; panel.hidden = true;
    panel.setAttribute('role', 'group'); panel.setAttribute('aria-label', 'Website colors');
    panel.innerHTML = '<p>Website colors</p>' + TEMPLATES.map(([id, name, a, b, c]) =>
      `<button type="button" class="tpl-opt" data-template-id="${id}"><span aria-hidden="true"><i style="background:${a}"></i><i style="background:${b}"></i><i style="background:${c}"></i></span>${name.replace('&', '&amp;')}</button>`).join('')
      + '<small>Catalogs and product pages stay white.</small>';
    document.body.append(panel);

    let opener = null;
    const openers = [];
    const close = focus => { if (panel.hidden) return; panel.hidden = true; openers.forEach(b => b.setAttribute('aria-expanded', 'false')); if (focus) opener?.focus(); };
    const open = btn => {
      opener = btn; panel.hidden = false; btn.setAttribute('aria-expanded', 'true');
      const r = btn.getBoundingClientRect(), w = panel.offsetWidth, h = panel.offsetHeight, gap = 8;
      panel.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.right - w)) + 'px';
      panel.style.top = Math.max(12, r.bottom + gap + h < innerHeight ? r.bottom + gap : r.top - gap - h) + 'px';
      (panel.querySelector('[aria-pressed=true]') || panel.querySelector('.tpl-opt')).focus({ preventScroll: true });
    };
    const wire = btn => {
      openers.push(btn); btn.type = 'button';
      btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', panel.id);
      btn.addEventListener('click', () => (panel.hidden ? open(btn) : close(true)));
    };
    panel.addEventListener('click', e => { const b = e.target.closest('[data-template-id]'); if (b) choose(b.dataset.templateId); });
    addEventListener('keydown', e => { if (e.key === 'Escape') close(true); });
    addEventListener('pointerdown', e => { if (!panel.contains(e.target) && !openers.some(b => b.contains(e.target))) close(false); });
    panel.addEventListener('focusout', e => { if (e.relatedTarget && !panel.contains(e.relatedTarget) && !openers.includes(e.relatedTarget)) close(false); });
    addEventListener('scroll', () => close(false), { passive: true });
    addEventListener('resize', () => close(false));

    const holder = Object.assign(document.createElement('div'), { className: 'tpl' });
    const btn = Object.assign(document.createElement('button'), { className: 'tpl-btn', title: 'Website colors' });
    btn.setAttribute('aria-label', 'Website colors'); btn.innerHTML = '<i aria-hidden="true"></i>';
    holder.append(btn); wire(btn);
    const header = document.querySelector('header'), before = header?.querySelector('.project, .hdr-board');
    if (before) before.before(holder); else header?.append(holder);

    const foot = document.querySelector('.site-footer section');
    if (foot) {
      const link = Object.assign(document.createElement('button'), { className: 'tpl-foot', textContent: 'Website colors' });
      wire(link); foot.append(document.createElement('br'), link);
    }
    mark();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', build) : build();
})();
