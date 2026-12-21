# Product library vs Herman Miller and Steelcase

Review standard: CAL-REVIEW-STANDARD 01. Herman Miller's Aeron pages are the floor for each comparable task; Steelcase Gesture and the Steelcase office-chairs list are the second reference. Each row is marked **ahead**, **equal**, **behind** or **unverified**. Rows are not averaged. An unverified row stays open until someone checks it.

- Revision: branch `claude/project-thread-mr830e`, PR 25 (the SHA is in the handoff message).
- Cal paths: `products/index.html`, `products/<family>/index.html`, `manufacturers/<slug>/index.html`.
- Competitor paths:
  - hermanmiller.com/products/seating/office-chairs/aeron-chairs/
  - store.hermanmiller.com Aeron product page
  - steelcase.com/products/office-chairs/gesture/
  - steelcase.com/products/office-chairs/
- Who checked it: Claude (builder). Codex verifies independently. Builder marks are claims, not passes.
- Scope: the 84 non-Truly families. Truly has its own pipeline and review loop and is excluded here.

## Tasks

| # | Task (same starting point) | HM Aeron | Steelcase | Cal library | Mark | Evidence / caveat |
|---|---|---|---|---|---|---|
| 1 | Find a product for a need | Category pages, store quiz | Filtered list ("Refine Results") | Search covers name, model code and need. Filters for space, type and maker, plus "has CAD/Revit" and "has published pricing". Filter state is kept in the URL | equal | Cal searches across 14 makers, not one. Not yet timed against HM's quiz |
| 2 | Compare products side by side | Store "Compare Products" | none on the product pages | Compare up to 3 families from the library or from any family page, with a shareable compare link. Rows cover need, choice, tradeoff, models, spaces, certifications and files | equal | HM's compare shows prices. Cal's does not, because pricing is quoted by the rep |
| 3 | Understand when to choose it, and the tradeoff | Design story ("Where comfort meets support") | Need-led sections ("Designed for movement") | Per family: the need, the choice, the tradeoff, and where it fits, in Cal's own words | ahead (claim) | Neither competitor states a tradeoff. Needs Codex verification |
| 4 | Dimensions and specs | Specs section, dimension drawing | Specifications tab | OM: every model's dimensions with an in/cm toggle, plus a printable front and side dimension drawing for 60 models, drawn from OM's CAD and labelled with OM's numbers. Other lines: specs as the maker publishes them | ahead (OM, claim), behind (Sunline and makers that publish little) | Sunline blocks automated access, so its pages carry Cal's copy and say so |
| 5 | See the product | Gallery, zoom, "See it in 3D", AR | Gallery, product range views, videos | Product and in-a-setting photo sets, a hover zoom box, a full-screen viewer (keys, swipe, zoom), and model chips that swap the photo. 3D view and "View in your space" (AR) for 81 models in 9 OM series, built from OM's own CAD. Truly has its full 3D customizer | equal (OM series with CAD), behind (other lines: no 3D; no videos anywhere) | 3D for the other lines would need image-to-3D credits, which have not been approved |
| 6 | Configure and get a price | Store configurator with live price | Configurator through a dealer | OM: spec builder with every option group, the order code, a copy link, and add to board. Other lines: models and finishes. Pricing is quoted by the rep | behind | Cal is a rep firm and does not sell online, so a live price is not expected. Truly has the full customizer |
| 7 | Get CAD, Revit and spec sheets | "3D Models and Planning Tools" | "Design Resources" | Typed list of the manufacturer's own files: spec sheet, price list, CAD, Revit, warranty, care. The list says what each maker does not publish | behind (most lines), equal (OM with Revit: 7 series) | Files are hosted by the makers |
| 8 | Choose materials and fabrics | Materials search, samples, COM | "View All Materials" | OM: fabric collection counts. Other lines: published finishes and colors | behind | No swatch browser yet |
| 9 | Sustainability and certifications | Ocean-bound plastic story | Net-zero section | Certifications shown where the maker publishes them (BIFMA, GREENGUARD, LEVEL, recycled content, NRC) | behind | No sustainability story per family |
| 10 | Warranty | Warranty link | Warranty link | Warranty fact on the page where published, plus a link to the warranty document | equal | |
| 11 | Talk to someone, or get a quote | Find a dealer | Find a local dealer | One rep panel on every page: add to project board, email a quote request, book the showroom, phone | ahead (claim) | One contact for all 14 lines, and a real showroom |
| 12 | Save a project across products | none | "Save to project" (one brand) | Project board spanning 14 manufacturers and the spaces: share link, CSV, print. OM specs carry their configuration | ahead (claim) | Board engine shared with the space pages |
| 13 | Products in a real workspace (Steelcase pattern) | "For Business / Healthcare" landing pages | Insights and planning | Family "Where it fits" chips link to the space pages, where hotspots open the products | equal | Covers Corporate, Healthcare, Labs and Education. ESD, Government and Public have groups only |
| 14 | Mobile, 390 px | Not measured | Not measured | 103 pages: 0 console errors, 0 missing files, no sideways scroll | unverified (vs competitors) | Cal result from a Playwright sweep |
| 15 | Keyboard | Not measured | Not measured | Skip link, visible focus on every control in the library, native selects and dialog | unverified (vs competitors) | Full keyboard pass of the spec builder still to do |
| 16 | Lighthouse, mobile | Aeron: perf 92, a11y 62, BP 79, SEO 92 | Gesture: perf 60, a11y 82, BP 96, SEO 92 | perf 84 to 97, a11y 100, BP 100, SEO 100 (sample of 7 pages, local server without gzip) | ahead on accessibility (claim), perf unverified | Competitor runs were made from this sandbox, where some of their hosts are blocked (images.steelcase.com, Algolia). Rerun both from an open network and on the live Pages site |

| 17 | Buy-box conveniences | Sticky add to cart, share, wishlist, recently viewed, FAQ | Save to project | Sticky add-to-board bar, quote and sample requests, share, print, compare, recently viewed, and per-family questions with FAQPage data | equal | |

## What would turn "behind" rows into "equal"
1. **Rows 5 and 8:** Tier A treatment (3D model, customizer, film) for the products Artur names, as was done for Truly.
2. **Row 8:** a fabric and finish browser built from OM's Emersya fabric data. The data is already published, so this needs code only.
3. **Row 9:** sustainability notes per family, taken from each maker's own EPD and certification pages.
4. **Row 4:** Sunline data from Sunline itself, once Cal or Sunline provides a spec export, because the site blocks automated access.
