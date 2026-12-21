# Space films: Kling keyframe and prompt pack

How the Healthcare, Laboratories and Education scroll films were made
(December 2026). Use the same recipe for ESD, Government and Public spaces.

Each film is a 24 s loop made of three 8 s Kling clips between three
keyframes: key1 → key2 → key3 → key1. Because every clip starts and ends on
a keyframe, the joins are invisible, and the film ends where it began.

| Space | Keyframes | Product sheet | focusX |
|---|---|---|---|
| Healthcare | healthcare-key1..3.jpg | healthcare-product-sheet.jpg | .68 |
| Laboratories | labs-key1..3.jpg | labs-product-sheet.jpg | .72 |
| Education | education-key1..3.jpg | education-product-sheet.jpg | .62 |

The keyframes here are 960 px previews; the full 2K masters are in Kling
(Artur's account, Dec 21 2026). key1 is also the slider photo
(`assets/<slug>-room.webp`, 1920×1072).

## 1. Master still (key1): the room plus more catalogue products

Kling image-to-image, model `gemini-3-pro-image` (Nano Banana Pro), 16:9, 2K,
2 inputs, ~20 credits each (we made 2 variants per space and picked one).

Inputs: the current room photo and a labelled product sheet (a grid of the
cal-ergonomics.com product photos for that space, name and maker under each).

Prompt template:

> Photorealistic architectural interior photograph of the same {space} as
> image 1, same camera, lens, golden-hour daylight and materials. Furnish it
> with these exact Cal Ergonomics products from image 2, true to their
> shapes, colours and proportions: {list of 8–10 products with where each
> goes}. Every piece fully visible and not overlapping another piece, no
> people, no text, no logos, no clutter. Editorial, calm, 35 mm, f/8.

Check: each listed product is recognisable and separate (they become the
clickable hotspots), nothing is cut by the frame edge, no warped legs.

## 2. Keyframes 2 and 3: the same room from new camera positions

Same model and settings, inputs: key1 and the product sheet.

> The exact same room as image 1, every object, material and light
> unchanged. New camera position: {key2: "moved 2 m forward and slightly
> right, eye height, looking at {hero zone}"; key3: "low and close beside
> {hero piece}, looking across the room"}. Photorealistic, no people, no
> text.

Pick key2 and key3 so the film visits each zone the captions talk about
(`film.beats` in spaces/space-data.js).

## 3. The three clips

Kling image-to-video, model `kling-video-v4_5_preview`, first_image +
tail_image, 8 s, 1080p, 16:9, ~80 credits each.

| Clip | first_image | tail_image |
|---|---|---|
| 1 | key1 | key2 |
| 2 | key2 | key3 |
| 3 | key3 | key1 |

Prompt template:

> Smooth, slow cinematic dolly through a furnished {space}, steady gimbal,
> constant speed, gentle parallax. The room, furniture and light stay
> exactly the same; no people, no new objects, nothing moves except the
> camera and soft sunlight. Ends exactly on the final frame.

Negative: people, hands, text, logos, morphing furniture, flicker, fast
motion, cuts.

## 4. Join and encode

Kling 4.5 exports SDR H.264 at 1924×1076 (older Kling exports are HEVC HLG:
see SPACE-PIPELINE.md step 3 for the tone-map). Join, crop to 1920×1072 and
encode for scrubbing (every 12th frame a keyframe), plus a 9:16 phone cut
centred on focusX:

```
ffmpeg -i c1.mp4 -i c2.mp4 -i c3.mp4 -filter_complex \
 "[0:v][1:v][2:v]concat=n=3:v=1:a=0,crop=1920:1072,format=yuv420p,split[w][p];\
  [p]crop=604:1072:'min(max(0,FX*1920-302),1316)':0[ph]" \
 -map "[w]"  -c:v libx264 -preset slow -crf 27 -g 12 -keyint_min 12 -sc_threshold 0 -movflags +faststart -an assets/<slug>-film.mp4 \
 -map "[ph]" -c:v libx264 -preset slow -crf 26 -g 12 -keyint_min 12 -sc_threshold 0 -movflags +faststart -an assets/<slug>-film-phone.mp4
```

Result: 5–7 MB desktop, ~2 MB phone, 24 s each.

## Cost (Dec 21 2026)

| Item | Count | Credits |
|---|---|---|
| Master stills (2 variants × 3 spaces, 40 each pair) | 6 | 120 |
| Keyframes 2 and 3 | 6 | 120 |
| 8 s 1080p clips | 9 | 720 |
| **Total** | | **~960** (about 320 per space) |
