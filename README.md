# Cal Ergonomics Studio

Static website for Cal Ergonomics: business spaces, seating catalogue with 3D chair tours, Cupertino showroom and the corporate office film. Originally built on chatgpt.site; this repo is a standalone copy with no ChatGPT login.

## Run locally
Serve this folder with any static server, e.g. `python3 -m http.server`, then visit http://localhost:8000. (The office film streams through a service worker, so open it over http(s), not as a file.)

## Host it
Plain HTML/CSS/JS, no build step — works on GitHub Pages, Netlify, Vercel or Cloudflare Pages.

## Shared header and search metadata

Every public page gets the same header, and its title, description, canonical address, link preview and structured data, from
one script (Python 3.9 or newer; the catalogue generator itself needs 3.12). Run it after changing `assets/shell.css`, `assets/shell.js` or any page; `tools/catalogue/build.py` runs it too.

```
python3 tools/site/shell.py                 # rewrite pages, sitemap.xml and robots.txt; safe to repeat
node tools/site/share-cards.mjs             # redraw the link preview pictures (needs Playwright)
node --test tools/site/test/shell.test.mjs  # titles, addresses, structured data, sitemap, menu
node tools/site/test/shell.browser.mjs      # menu and hero in a real browser, 320 to 1440 wide
```

`tools/site/site.json` holds the site's address and whether it may be indexed. This copy is not indexed. At launch, set the
production address and `"index": true`, then run the script once. It refuses to index a github.io or local address.
A robots.txt in a github.io subfolder is not read by crawlers; the `noindex` on each page is what keeps this copy out.
