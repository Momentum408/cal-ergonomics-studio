// The website as it stands now: the site's own files plus what the website editors have published. Pages, project board
// and dashboard all read this one copy. If the database can't be reached, the last copy stays, and at worst the files.
import {catalogue, siteData} from './catalogue.mjs';
import {layOver, siteOverlay} from './site-overlay.mjs';

const EVERY = 30000; // a change made through another copy of this server shows up within half a minute
export const PHOTO = /^\/products\/site-photos\/([0-9a-f]{64}\.(webp|jpg|png))$/;

export function siteRecord({api, siteRoot, now = Date.now, note = () => {}}) {
  const base = siteData(siteRoot);
  let state = build([]), text = '[[],[]]', asked = 0, busy = null;
  let look = 'ocean';
  const photos = new Map();
  function build(changes, rooms = []) { const data = structuredClone(base); layOver(data, changes); return {cat: catalogue(siteRoot, changes), overlay: siteOverlay(data, base, changes, rooms)}; }
  // a database that has not had migration 0023 yet has no interactive photos
  const rooms = () => api.rpc(null, 'site_sliders').catch(e => { if (e.status === 404) return []; throw e; });
  // the colour template (migration 0030); without that migration the site keeps its original colours
  const template = () => api.rpc(null, 'site_template').catch(e => { if (e.status === 404) return 'ocean'; throw e; });
  function refresh() {
    asked = now();
    return busy ||= Promise.all([api.rpc(null, 'site_changes'), rooms(), template()]).then(([changes, sliders, colors]) => { look = colors || 'ocean'; const t = JSON.stringify([changes || [], sliders || []]); if (t !== text) { state = build(changes || [], sliders || []); text = t; photos.clear(); note('Website products'); } })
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
