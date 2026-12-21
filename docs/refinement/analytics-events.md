# Analytics event dictionary

**Hooks installed, nothing sent.** `window.calTrack(name, props)` (defined in spaces/project-board.js, loaded on every page) appends to `window.calEvents` and fires a `cal:track` DOM event. No vendor, no network request, no cookies. To connect a tool after Cal chooses one and a consent banner exists, listen for `cal:track` and forward `event.detail`.

Wired today: product_view, model_select, configurator_open, resource_open, quote_handoff (mailto opened, never "submitted"), search_exact_model, board_add, board_share, board_export.


No analytics runs on the site today. When Artur and Cal pick a tool and a consent approach, these events are pushed to `window.dataLayer` (works with GA4, Plausible custom events or PostHog). Properties never include project names, notes, contact details or anything a visitor typed.

| Event | When | Properties |
|---|---|---|
| product_view | product page load | family_id, manufacturer_id, category |
| manufacturer_view | manufacturer page or catalog load | manufacturer_id |
| search | library search settles (debounced) | query_length, result_count (not the query text if it could hold names) |
| search_no_results | result_count = 0 | query_length |
| filter_apply | filter changed | filter, value |
| compare_start / compare_open | first product picked / table opened | family_ids |
| studio_open | 3D view or Truly 3D Studio opened | family_id, model_id, source |
| configure_start / configure_complete | builder first change / added to board | family_id, model_id |
| resource_click | file link on product or /resources/ | family_id, resource_type (CAD, Revit, Spec sheet, Price list…) |
| board_add | line added | family_id, model_id, priced (bool), source (product, builder, catalog, space) |
| board_share / board_export | share link, CSV, print, copy | line_count |
| quote_start | Request a quote clicked (opens email) | family_id or "board" |
| quote_submitted | backend confirms delivery (only once a backend exists) | family_id or "board" |
| showroom_request | showroom appointment link | family_id if from a product |
| manufacturer_referral | outbound link to a maker site | manufacturer_id, family_id |

A mailto click is `quote_start`, never `quote_submitted`. Reporting: top manufacturers and products by views, configure rate, resource downloads by type, board adoption (sessions with board_add), quote_start per product view, showroom interest, product interest by space.
