// Product names and pictures come from the public site's own data files, read once at start.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

export function catalogue(siteRoot) {
  const w = {location: {origin: 'http://site'}, document: {currentScript: {src: 'http://site/spaces/space-data.js'}, addEventListener() {}}};
  w.window = w;
  const context = vm.createContext(w);
  for (const f of ['spaces/space-data.js', 'products/catalog-data.js']) vm.runInContext(readFileSync(siteRoot + f, 'utf8'), context, {timeout: 2000});
  const products = JSON.parse(JSON.stringify(w.calProducts)), spaces = JSON.parse(JSON.stringify(w.calSpaces));
  return {
    has: id => Object.hasOwn(products, id),
    // a product that later leaves the catalogue still shows its reference
    product(id) {
      const p = Object.hasOwn(products, id) ? products[id] : {name: id, maker: 'No longer listed', kind: ''};
      const img = p.img ? new URL(p.img, 'http://site/spaces/').pathname : null;
      return {name: p.name, maker: p.maker, kind: p.kind, img};
    },
    space: id => Object.hasOwn(spaces, id) ? spaces[id].name : '',
  };
}
