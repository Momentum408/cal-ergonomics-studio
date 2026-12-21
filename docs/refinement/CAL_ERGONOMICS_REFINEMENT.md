# Cal Ergonomics refinement register

Source brief: Astra "Operation Totem: premium production refinement" (Artur, 2026-12-21). Target: 9.5/10 weighted, no category under 9.0.
Staging only: https://momentum408.github.io/cal-ergonomics-studio/ (merging to main publishes it). Nothing goes to cal-ergonomics.com without Artur's approval.

## Phase 0: baseline (verified 2026-12-21, main 070ac96)

| Item | Count | Check |
|---|---|---|
| Product families | 85 | `tools/catalogue/check.py` |
| Manufacturers | 14 | check.py |
| Models / variants listed | 365 | check.py |
| Type catalogs (scroll) | 10 | check.py |
| Manufacturer catalogs (scroll) | 14 (new, PR 34) | check.py |
| Business spaces | 7 (corporate, healthcare, labs, education, esd, government, publicspaces) | check.py |
| Families with CAD/Revit | 23 | check.py |
| Families with published pricing | 30 | check.py |
| Families with in-page 3D (model-viewer) | 9 families, 81 OM models | products/*/3d |
| Families without any photo | 8 (6 Sunline, StudioWise executive desks, People Signs recognition) | check.py INFO |

Stack: static HTML/CSS/JS on GitHub Pages, no build step for hand pages. Generated pages: `python3 tools/catalogue/build.py --media /tmp/media` (products, manufacturers, catalogs, resources, sitemap). Hand pages: index.html, spaces/, showroom/, about/, catalogue/ (Truly 3D Studio). Board: spaces/project-board.js (localStorage key `cal-project-board-v1`). No analytics installed. No backend: all inquiries are mailto.

Regression: `check.py` (counts, ids, pages, photos, internal links), Playwright sweep of 128 pages (sideways scroll, console errors, 404s), axe-core at 390 and 1440 px, Truly board suite (truly-pilot/board15b.py), product/builder/library/catalog interaction tests.

## Issue register

| ID | P | Issue | Status | Evidence |
|---|---|---|---|---|
| B1 | P0 | Saving OM5 then OM5-EX left one unconfigured line: model saves were rejected by the board (no unit price) | Fixed 82cb722 | Playwright: OM5 ×2 and OM5-EX ×2 stay separate lines, survive reload |
| B2 | P0 | Unpriced builder specs were stored as $0 lines and counted in the subtotal | Fixed 82cb722 | Board, text, CSV and print show "Price on request"; subtotal excludes them |
| B3 | P0 | Request quote email named only the family, not the chosen model or spec | Fixed 82cb722 | mailto subject "… OM5-EX", body has model, spec, quantity, page link |
| B4 | P1 | Board did not update in other open tabs | Fixed 82cb722 | storage event; second tab add shows in first tab |
| B5 | P1 | Shared board links lost model lines | Fixed | fresh context restores OM5-EX + TY608 with links back to the model |
| B6 | P1 | Search missed model codes (TY64a8), everyday words (sit stand, task chair) and typos | Fixed | 12 test queries, see below |
| B7 | P1 | No central place for CAD, Revit, spec sheets, price lists | Fixed: /resources/ (553 files, 61 families, filter by type, maker, category; URL keeps filters) | axe clean 390/1440 |
| B8 | P1 | No manufacturer scroll catalogs | Fixed PR 34 | 14 pages |
| B9 | P2 | Mixed British/American terms (Catalogue, Product library, Board, Request quote) | Fixed on generated pages. Remaining: homepage, spaces, showroom, about, Truly 3D page (other owners) | |
| B10 | P1 | No canonical, Open Graph, structured data, sitemap | Fixed on generated pages: canonical, OG, Product + BreadcrumbList JSON-LD (no offers/prices/ratings), FurnitureStore on /manufacturers/, sitemap.xml (133 URLs) | |
| B11 | P1 | Staging could compete with cal-ergonomics.com in search | Generated pages carry noindex while `STAGING = True` in build.py. Flip at launch | |
| B12 | P0 | Inquiries are mailto only; no server-side form | Open: needs a backend (see Dependencies) | |
| B13 | P1 | 8 families have no photo | Open: needs factory files via Cal (catalogue-review/image-resolution.md lists 26 families under 1600 px) | |
| B14 | P2 | Global nav differs between generated pages and hand pages (homepage, spaces, showroom, about) | Open | |
| B15 | P3 | Lighthouse performance not yet measured on every template | Open | |

Search check (B6), top result: TY64a8 → Truly · OM5-EX → OM5 evolved · task chair → OM5 evolved, Yes, Truly · sit stand desk → height-adjustable families · acoustic panels → EchoLayer / EchoDeco wall panels · conference table → StudioWise / SurfaceWorks conference tables · "acoustc", "whitebord" (typos) → acoustics, TruBrite whiteboards · phone booth → Sunline Serenity.

## Dependencies only Artur or Cal can clear

1. Inquiry backend (B12). GitHub Pages cannot send email. Options: a serverless form endpoint (Cloudflare Worker + email provider, or a hosted form service) with server-side validation, rate limiting and a spam check. Needs: an approved provider/account, a verified recipient (support@omcal.com?), and permission to send test submissions. Until then every form falls back to a prefilled email, which the site says plainly (no false "sent" message).
2. Product photos (B13): factory image files for Sunline, StudioWise executive desks, People Signs recognition, and higher-res files for 26 families.
3. Production domain: switching SITE/STAGING in build.py, redirects from cal-ergonomics.com URLs, and DNS (Namecheap/Cloudflare) need Artur and the client.
4. Analytics: choice of tool and consent approach (see analytics-events.md).
5. Brand: orange vs green logo treatment in films is a client decision.

## Astra review history
| Round | Commit | Score | Verdict |
|---|---|---|---|
| 1 | 82cb722 | 76.2 | NOT YET |
| 2 | deaf24c | 83.3 | NOT YET |
| 3 | b21fc43 | 86.2 | NOT YET |
| 4 | 107f39c | 88.0 | NOT YET |
| 5 | 53a8f0b | 89.1 | NOT YET: approved for controlled client demos; launch blocked on inquiry backend, production domain and photos |

Round 5 is the fifth review without SHIP, so the loop pauses for Artur's review (brief rule). Astra's next code-only list (target 92): comparison layout with 1/3/7 models, truthful resource types, board quote preview with clipboard fallback, structured "Why specify it", image-integrity checks, OM5 LCP under 2.5 s.
