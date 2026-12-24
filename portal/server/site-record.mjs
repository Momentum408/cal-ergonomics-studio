// The website as it stands now: the site's own files plus what the website editors have published. Pages, project board
// and dashboard all read this one copy. If the database can't be reached, the last copy stays, and at worst the files.
import {catalogue, siteData} from './catalogue.mjs';
import {layOver, siteOverlay} from './site-overlay.mjs';

const EVERY = 30000; // a change made through another copy of this server shows up within half a minute
export const PHOTO = /^\/products\/site-photos\/([0-9a-f]{64}\.(webp|jpg|png))$/;

export function siteRecord({api, siteRoot, now = Date.now, note = () => {}}) {
  const base = siteData(siteRoot);
  let state = build([]), text = '[[],[],{}]', look = 'ocean', asked = 0, busy = null;
  const photos = new Map();
  function build(changes, rooms = [], pages = {}) { const data = structuredClone(base); layOver(data, changes); return {cat: catalogue(siteRoot, changes), overlay: siteOverlay(data, base, changes, rooms, pages)}; }
  // a database that has not had migrations 0023, 0030 and 0031 yet has no interactive photos, its original colours and no changed pages
  const later = (fn, none) => api.rpc(null, fn).then(x => x || none, e => { if (e.status === 404) return none; throw e; });
  function refresh() {
    asked = now();
    return busy ||= Promise.all([api.rpc(null, 'site_changes'), later('site_sliders', []), later('site_page_changes', {}), later('site_template', 'ocean')]).then(([changes, sliders, pages, colors]) => { look = colors; const t = JSON.stringify([changes || [], sliders, pages]); if (t !== text) { state = build(changes || [], sliders, pages); text = t; photos.clear(); note('Website products'); } })
      .catch(e => { console.error(new Date().toISOString(), 'The product record could not be read:', e.message); note('Website products', 'could not be read'); }).finally(() => { busy = null; });
  }
  return {
    refresh: async () => { await busy; await refresh(); },
    // a visitor never waits for this: they get the last copy while a newer one is fetched
    current() { if (now() - asked > EVERY) refresh(); return state.overlay; },
    template() { if (now() - asked > EVERY) refresh(); return look; },
    cat: new Proxy({}, {get: (_, k) => state.cat[k]}),
    async photo(id) {
      if (!photos.has(id)) { const data = await api.rpc(null, 'site_photo', {p_id: id}); if (!data) return null; if (photos.size >= 60) photos.delete(photos.keys().next().value); photos.set(id, Buffer.from(data, 'base64')); }
      return photos.get(id);
    },
  };
}
