# Product library build

Every product family on cal-ergonomics.com's manufacturer pages (85 families, 14 lines), with models, dimensions, options, files and photos taken from each manufacturer's own site on 2026-12-21.

- `guide.py`: the family list, the maker blurbs and Cal's guidance (need, choice, tradeoff). Edit copy here.
- `data/`: raw pulls. `om/` is OM's series pages plus `wp-json/options/chair/<id>` per model; `families/` is the other 13 lines; `cal/` is Cal's own pages.
- `scrape/`: the scripts that pulled `data/` and cut out the photos (rembg isnet-general-use, 0 credits).
- `build.py`: writes `products/`, `manufacturers/` and `products/catalog-data.js`.

Rebuild: `python3 tools/catalogue/build.py --media /tmp/media` (the media dir holds `out/<family>/<key>.webp` and the manifest). Without the media dir, the build keeps the images already in `products/media/`.

Sunline's site refuses automated reading, so Sunline pages use the details on Cal's own Sunline page.
