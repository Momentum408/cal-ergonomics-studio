// The website's colour template. One choice sets the whole site; visitors have no picker (Artur 2026-12-24: Greg picks).
// Loaded in <head> before anything paints, so a page never flashes the wrong colours. Colours come from
// tools/theme/templates.py. Product, catalogue, maker and library pages do not load this file: they stay white.
(() => {
  // The template the whole site uses. '' is Deep Ocean & Coral, the site's own stylesheets.
  // The dashboard's server takes this script out and writes the template an admin chose into the page (portal/server/site-colors.mjs).
  const SITE_DEFAULT = '';
  const V = '3';
  // id: browser bar colour
  const TEMPLATES = { '': null, navy: '#101a30', evergreen: '#13261d', graphite: '#1c1e21', linen: '#f7f1e6', cloud: '#eff3f9' };
  const me = document.currentScript, base = new URL('.', me.src), root = document.documentElement;
  const sheet = new URL(`templates-${me.dataset.sheet}.css?v=${V}`, base).href;
  const roomSheet = new URL(`../office-surface/room-templates.css?v=${V}`, base).href;
  const known = id => Object.hasOwn(TEMPLATES, id);
  const asked = new URLSearchParams(location.search).get('template');   // ?template=navy previews one, for this page only
  const current = [asked, SITE_DEFAULT].find(id => id != null && known(id)) ?? '';
  if (!current) return;

  root.dataset.template = current;
  if (document.readyState === 'loading') document.write(`<link rel="stylesheet" href="${sheet}">`);
  else me.after(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: sheet }));
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', TEMPLATES[current]);
  // The interactive office lives in a shadow root, which page styles cannot reach.
  document.addEventListener('DOMContentLoaded', () => {
    const shadow = document.querySelector('office-furniture-room')?.shadowRoot;
    if (!shadow) return;
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: roomSheet });
    [...shadow.querySelectorAll('link[rel=stylesheet]')].pop()?.after(link);
  });
})();
