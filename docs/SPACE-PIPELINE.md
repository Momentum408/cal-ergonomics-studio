# Space pipeline

How every space on the homepage is built so it works like Corporate & Technology:
a scroll film at the top, then an interactive room where every piece of furniture
is clickable and leads to real products from cal-ergonomics.com, grouped by zone.

This file is the instruction set for running a space through TOTEM (the full
build skill) and then cross-checking the result with ChatGPT. Each step has
inputs, outputs and a pass check. Do not start a step until the previous
step passes.

---

## The space contract

Every space is one entry in `spaces/space-data.js`. A space is "done" when its
entry has all of this:

| Field | What it is | Example |
|---|---|---|
| `name`, `short` | Dropdown name, and the word used in "View our interactive ___." | `Healthcare`, `healthcare clinic` |
| `headline`, `blurb` | Hero copy. Headline is the original site's tagline; `<em>` on the last word. | `Support the people who <em>care.</em>` |
| `source` | The original page on cal-ergonomics.com | `https://cal-ergonomics.com/healthcare/` |
| `image`, `width`, `height`, `alt` | The scene photo, keyframe 1 (1920×1072 webp) | `../assets/healthcare-room.webp` |
| `film.video` | Optional rendered film. `null` = the engine films the still. | `../assets/healthcare-film.mp4` |
| `film.beats[]` | 5–7 stops: `cam:[left, top, width]` (fractions of the photo), `title`, `text`, `hotspot` | see file |
| `views[]` | Camera presets for the room's View menu. First is always `overview`. | `{id:'waiting', name:'Waiting area', cam:[.55,.38,.45]}` |
| `hotspots[]` | One per furniture piece: `id`, `zone`, `label`, `maker`, `polys` (pixel points on the photo), `products` (ids) | see file |
| products | Every id in `hotspots[].products` exists in the `products` table with `maker`, `name`, `kind`, `text`, `img`, `url` (and `cat` if the piece has a 3D catalogue page) | `'pt-247'` |

How this maps to the design-system tables (the "Cal Ergonomics design system"
doc plans `spaces`, `space_groups` and `hotspots` in Supabase, exported to
`catalogue.json`): one space entry → one `spaces` row; each distinct `zone` →
a `space_groups` row (label = zone, products in order = the union of its
hotspots' products); each hotspot → one `hotspots` row per product, with
`point` = the polygon's centroid (what a dot-style slider needs) plus two extra
columns this engine uses, `outline` (the polygon list) and `group_label`
(`label` · `maker`). Product ids are the same slugs in both, so the file can
be loaded into the tables without changes to the room or drawer code.

Spaces without a scene yet (ESD, Government, Public spaces) carry `groups[]`
instead of `hotspots[]`. They already work on the spec sheet page; steps 2–5
give them a room.

Rules:
- Every claim and product comes from cal-ergonomics.com. No invented products,
  specs or prices.
- Group by the zones the original page uses ("Where Healthcare Solutions Matter":
  Patient waiting & lobbies, Nurse stations & admin, Exam rooms & clinics).
- 5–8 hotspots per room. Each hotspot is one kind of furniture, one lead
  manufacturer, 1–4 products.
- Hotspot order matters: later hotspots win where shapes overlap, so list
  background pieces first and foreground pieces last.

---

## Step 0. Pull the source content

Input: the space slug on cal-ergonomics.com.

1. Products with environment tags (OM Seating lines):
   `curl 'https://cal-ergonomics.com/wp-json/wp/v2/product-series?per_page=100'`
   and `.../wp-json/wp/v2/environment` (Workspaces 18, Education 20, Conference &
   Executive 21, 24/7 & Heavy Duty 22, Healthcare 23, Guest & Stacking 24).
2. The space page `https://cal-ergonomics.com/<slug>/`: tagline, "Why" bullets,
   featured lines, and the "Where ___ matters" zones.
3. Each featured manufacturer page `https://cal-ergonomics.com/manufactures/<maker>/`:
   the "Full product portfolio" cards (name, one-line description, image).
4. Download product images, convert to webp at most 760 px, into
   `spaces/media/products/<id>.webp`. PNG cut-outs keep their alpha (`cutout:true`).

Output: a list of zones and candidate products with source URLs.
Pass: every product has a source URL that returns 200.

## Step 1. Group products into zones

For each zone, pick the furniture types a visitor would point at in that room
and assign 1–4 products to each. Prefer the manufacturer the original page
features for that space. Write them as `hotspots` (or `groups` if there is no
scene yet).

Pass: each zone on the original page has at least one group; no product appears
twice in the same group; every group names a lead manufacturer.

## Step 2. Scene photo (TOTEM art step)

Generate or shoot one empty, finished room per space.

House style (match `assets/healthcare.webp`, `labs.webp`, `education.webp`):
- 16:9, 1920×1072 final, eye-level camera, looking in from a doorway with a
  dark wall edge filling the left 25–30% (this is where the hero headline sits).
- Late-afternoon daylight from windows on the far or right wall. Warm wood,
  sage and teal accents, polished concrete or vinyl floor.
- Every group from Step 1 is visible and separable (no piece hidden behind
  another by more than half). No people, no logos, no text, no screens with UI.

Prompt template (Higgsfield or Kling image, then upscale):
> Architectural interior photograph, eye level from a doorway, dark painted
> door frame in the left third. A finished **{room}** furnished with
> **{list each group: e.g. stackable sage chairs, flip-top nesting tables folded
> against the wall, acoustic felt pin wall, wood study tables}**. Late afternoon
> sun through floor-to-ceiling windows, soft shadows, polished concrete floor,
> warm oak millwork, muted sage and teal palette. Commercial contract
> furniture, clean, uncluttered, no people, no text, no logos. 16:9.

Ready prompts for the three missing spaces:
- **ESD** — "…an electronics assembly lab: aluminum-frame height-adjustable
  workbenches with grey ESD worktops and an overhead device cockpit, under-shelf
  LED lights, a power rail with outlets, black polyurethane lab stools with foot
  rings, mobile drawer pedestals, an oscilloscope on the bench…"
- **Government** — "…a municipal office: a public service counter, panel
  workstations with 53-inch partitions, black mesh task chairs, a glass-walled
  conference room with a long wood table, wayfinding signs with braille on the
  wall…"
- **Public spaces** — "…a hotel lobby lounge: modular upholstered lounge seating
  in sage and rust, round ottomans, drum side tables, wood dining tables with
  stacking chairs near the windows, acoustic felt baffles on the ceiling…"

Output: `assets/<slug>-room.webp` (1920×1072), `assets/<slug>-room-small.webp` (800 w),
`assets/<slug>-thumb.webp` (96×64).
Pass: Step 1 groups are all visible; the left third is calm enough for white
headline text.

## Step 3. Scroll film (TOTEM video step, optional but preferred)

Without a film the engine already "films" the still by moving the camera
between beats. A real film makes it feel like Corporate.

Full recipe, prompts, keyframes and costs: `docs/space-films/README.md`.

Rules (Artur, 2026-12-20). These apply to all four spaces, Corporate included:

- **Natural fly-throughs.** It must look like one real camera move through a
  real, rigid building. Furniture, walls, doors and ceilings never slide,
  morph, appear or disappear. Keyframe-to-keyframe morphs (Kling 4.0
  multi-keyframe, Kling 4.5 first/tail between unrelated views) caused this,
  so do not use them.
- **Use the whole frame.** No random partition walls cutting the scene.
- **Real ceilings.** Finished ceilings with real lighting. Where it fits, add
  MergeWorks acoustics (ceiling baffles, clouds, wall panels, desk dividers).
- **Real products.** Every product shown, chairs above all, must match a real
  catalogue item: colour, back shape, frame, seat fabric, arms and base.
  Check it against the manufacturer photos before review.

Method:

1. Make the master still (the slider photo) with Nano Banana Pro
   image-to-image, with the product sheet as input 2.
2. Render one continuous Kling 4.5 clip, 30 s at 1080p, from the master still
   as the **first frame only**. The prompt describes one stabilized gimbal walk
   along a stated route, plus "the building is rigid... nothing slides, morphs,
   appears or disappears". Render 2 variants and keep the cleaner one.
3. Check a 1 fps contact sheet (`ffmpeg -vf fps=1,scale=480:-1,tile=6x5`) for
   drift: any wall, door or furniture that changes between frames is a fail.
   Scroll films do not need to loop.
4. Crop to 1920×1072 and encode with `-g 12` for scrubbing. The phone cut is
   the same file, cropped live by the `film.focus` track. Set `film.video`,
   `film.focus`, `film.scroll`, and `beats[].at` to sync captions with the
   furniture on screen.

Pass: under 12 MB; seeking anywhere shows a frame within 0.2 s on a laptop.

## Step 4. Hotspots

Trace each group's furniture on the 1920×1072 photo (key1) as polygons in pixels
(`polys: [[x1,y1,x2,y2,…], …]`). One hotspot can have several polygons (for
example, two guest chairs).

Method: rembg or SAM on a crop of each piece, then simplify the mask to 8–20
points; or trace by hand in any image editor that shows pixel coordinates.

Pass: open the homepage with `?space=<slug>`, click "Show all labels", and
check that every outline sits on its piece and each label sits on the piece.

## Step 5. Film beats and room views

- Beat 1 is the full room (`cam:[0,0,1]`) with the headline. The last beat is
  the full room again with "Plan your ___ space".
- One beat per zone in between. `cam` width 0.4–0.5 (narrower looks soft on
  big screens). Set `hotspot` to the piece the caption talks about.
- `views`: overview plus 2–3 zone close-ups for the room's View menu.

Pass: scroll the hero on a 1440×900 window and a 390×844 phone; every beat's
outlined piece is on screen and not under the caption.

## Step 6. Product depth (hand-off to the product pipeline)

For products that deserve a full page (3D model, customizer, studio video),
follow the per-product pipeline from the "Rebuild Truly chair end to end" work
(catalogue crop → 3D model → customizer → studio video). When a product gets a
catalogue page, add `cat:'catalogue/index.html#<slug>/inspect'` to it in
`space-data.js`; the drawer then shows "Configure in 3D catalogue".

## Step 7. Register the space

1. `spaces/space-data.js`: the entry from Steps 1–5.
2. `index.html`: a `.choice` button in the "Choose your space" menu
   (`data-space="<slug>"`, thumb image).
3. `homepage.js`: a `rooms` entry (name, `url:'#space-room'`, button text, alt).
4. `spaces/index.html`: link the card to `../index.html?space=<slug>#office-chapter`.

## Step 8. Quality loop (Claude, then ChatGPT)

Claude checks first: no console errors, no 404s, film on desktop and phone,
every hotspot opens its drawer, "Add to project board" works, spec sheet prints.

Then paste this into ChatGPT with the repo link (or the files
`spaces/space-data.js` and this document) and the live URL:

> You are reviewing one "space" of the Cal Ergonomics website prototype.
> Cal Ergonomics is a commercial furniture rep firm in Cupertino. Source of
> truth: https://cal-ergonomics.com/{slug}/ and its /manufactures/ pages.
> Live page: https://momentum408.github.io/cal-ergonomics-studio/?space={slug}
> Check, and answer as a table with columns Item, Status (Pass / Fix), Evidence, Fix:
> 1. Every product in the `{slug}` entry exists on cal-ergonomics.com with the
>    same name and maker. List any that don't.
> 2. Product descriptions say nothing the source doesn't (no invented specs,
>    certifications or prices).
> 3. The zones match the source page's "Where ___ matters" list. Missing zones?
> 4. Each hotspot label names furniture that is actually visible at that spot
>    in the scene photo.
> 5. Compared with competitor rep-firm sites (for example WebBox-built sites and
>    other Bay Area dealers), what one tool would make this space more useful to
>    a designer or facilities buyer? Be specific.
> Do not rewrite the page. Only report.

Merge both reviews into one list; fix every "Fix" before Step 9.

Scored loop (all four spaces, Artur 2026-12-20): send 19 screenshots (desktop
1440×900 and phone 390×844: film frames, slider, labels, tools, drawer, spec
sheet) to ChatGPT with `review-tools/chatgpt_review_any.py`. Fix the ranked
list and repeat until it scores 9/10 or better. Review files live in project
files `<slug>-review/roundN/`.

## Step 9. Ship

Open a pull request on `Momentum408/cal-ergonomics-studio`. Merging to `main`
publishes to GitHub Pages, so it waits for Artur's OK.

---

## What the space engine gives clients and designers

Built (this pull request):
- **Scroll film** per space, with captions that walk through each zone and
  outline the piece being discussed.
- **Interactive room**: drag between the photo and a spec view with traced
  outlines; tap any piece (or its chip) to open its products; zoomed camera views.
- **Product drawer**: products grouped by zone and lead manufacturer, with
  source links and 3D catalogue links where they exist.
- **Project board**: shortlist from any space, quantities and notes per line,
  project name, share link, copy as text, CSV for procurement, print / PDF, and
  "Send to Cal Ergonomics" (email with the list and a link that reopens it).
- **Spec sheet** for every space (including ones without a room yet), grouped
  by zone, printable, with "Add all to project board".
- **Deep links**: `index.html?space=labs` opens a space directly.

Next tools worth building (ranked by value to a designer):
1. Finish and fabric swatch library per product, addable to board lines.
2. Downloads per product: spec sheets, CET / Revit / SketchUp files (pull from
   manufacturer sites; links only, no rehosting without permission).
3. Board → quote request saved to Supabase, visible to Cal staff in an admin view.
4. Headcount planner: enter seats per zone, get suggested quantities.
5. Side-by-side compare for up to three products.
