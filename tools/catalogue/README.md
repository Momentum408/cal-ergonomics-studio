# Product library build

Every product family on cal-ergonomics.com's manufacturer pages (85 families, 14 lines), with models, dimensions, options, files and photos taken from each manufacturer's own site on 2026-12-21.

- `guide.py`: the family list, the maker blurbs and Cal's guidance (need, choice, tradeoff). Edit copy here.
- `data/`: raw pulls. `om/` is OM's series pages plus `wp-json/options/chair/<id>` per model; `families/` is the other 13 lines; `cal/` is Cal's own pages.
- `scrape/`: the scripts that pulled `data/` and cut out the photos (rembg isnet-general-use, 0 credits).
- `build.py`: writes `products/`, `manufacturers/` and `products/catalog-data.js`.

Rebuild: `python3 tools/catalogue/build.py`. `data/media-manifest.jsonl` records every photo in `products/media/` (key, source URL, size, cut-out or photo), so nothing else is needed. To add photos, put `out/<family>/<key>.webp` and a `manifest-*.jsonl` in a folder, pass it with `--media`, and append the new records to the committed manifest.

Sunline's site refuses automated reading, so Sunline pages use the details on Cal's own Sunline page.

## 3D views and dimension drawings from OM's CAD (`cad/`)

OM publishes a CAD zip per series (linked on each family page). Its `*_3D.dwg` files are polyface meshes with AIA layer names (`AFUCH-3-STFB` seat fabric, `-BKPL` back plastic, `-BSCH` chrome base and so on).

1. Build LibreDWG 0.13.3 from the GitHub release tarball (`./configure --disable-bindings --disable-docs --disable-write`).
2. Download and unzip each series' CAD zip into `/tmp/omcad/` (omseating.com wants a browser User-Agent for these files).
3. `python3 cad/batch.py` converts every 3D DWG with `cad/dwg2glb.py`: CAD is z-up inches with the front at -y, so the output is y-up metres with the front at +z, floor at 0. Materials come from the layer suffix (FB fabric, PL plastic, CH chrome, PT painted, LM laminate; mesh backs are see-through on Yes). Raw GLBs go to `/tmp/cad3d/raw/`, and gltfpack (`-cc`, meshopt) writes the compressed ones to `/tmp/cad3d/out/`.
4. `python3 cad/place.py` matches the files to model codes and writes `products/<family>/3d/` with `index.json`. Two series use older CAD names (PAC lab stools are `CLS`, PT heavy duty are `IU`), and the viewer shows the CAD file name for those.
5. `python3 cad/dims.py /tmp/cad3d/raw/<family> <family> products/<family>/dims` draws front and side outlines and labels them only with OM's published dimensions.
6. Rebuild the pages. The viewer is `products/vendor/model-viewer.min.js` (Apache 2.0), loaded only when someone opens 3D. `vendor/meshopt-ready.js` switches on its built-in meshopt decoder.

Some DWGs (Affirm AF4xx and AF57x/58x, Paramount PT70N) contain no readable geometry, so those models have no 3D view. Lorien, Ginny, OM5 Active, CE2 and PT 24/7 have no 3D CAD in OM's zips.
