# Corporate homepage film, v2 ("flow1", 2026-12-21)

One continuous 32 s take with no on-screen text (Artur: keep the woman with the chair and the office ending, more flow, no text).

| Part | Desktop source | Phone (9:16) source |
|---|---|---|
| Push-in through the atrium | Kling 4.5, first frame `keys/f96.jpg`, 7 s pull-back, played reversed | first frame `keys/m144.jpg`, reversed |
| She walks to the Truly chair and sits | kept: old office-4k frames 97-204 | kept: old office-mobile frames 145-226 |
| Camera trucks past felt partitions into the office | Kling 4.5 first `keys/f204.jpg` + tail `keys/f516.jpg`, 10 s | first `keys/m226.jpg` + tail `keys/mo.jpg`, 14 s |
| Office + logo | kept: old frames 517-768 | Kling 4.5 first `keys/mo.jpg`, 6 s pull-back, white wash 0.655 + logo keyed from old mobile-logo.webp |

Joins land on matching frames (mean difference about 2/255). Encodes: office-4k.mp4 H.264 crf 27 g12; HEVC 10-bit master split into office-part-v*.bin (tech-office-stream-v20.js); office-phone.mp4 = 1440x2160 crop of the 4K film at 55 % x, scaled to 1080x1620; office-mobile.mp4 = phone cut. Kling spend: 610 credits.

# Corporate homepage film, v3 ("flow2", 2026-12-21)

Artur: "keep the truck, the woman working at the desk, create a better fly through for a corporate office". Five beats, one continuous take, no on-screen text until the closing logo: delivery truck, Truly chair, at the workstation, the corporate office, logo. Desktop 1063 frames (44 s), phone 848 frames (35 s).

| Part | Desktop source | Phone (9:16) source |
|---|---|---|
| Truck drives off, camera passes an oak and enters the atrium | kept old office-4k frames 434-505, then Kling 4.5 first `keys/o505.jpg` + tail = first frame of the reversed atrium push-in, 1.25x | kept old office-mobile frames 340-382, then first `keys/om382.jpg` + tail `keys/palast.jpg`, 9 s, 1.25x |
| Push-in to the woman | v2 atrium pull-back reversed, 1.4x | v2 phone pull-back (pa) reversed, 1.4x |
| She walks to the Truly chair and sits | kept old frames 97-204 | kept old mobile frames 145-226 |
| She rolls the chair to her desk (felt partition wipe) | Kling 4.5 first `keys/f204.jpg` + tail `keys/o290.jpg` | first `keys/m226.jpg` + tail `keys/om278.jpg`, 7 s |
| At the workstation | kept old frames 291-400 | kept old mobile frames 279-334 |
| Over her shoulder into the open office | Kling 4.5 first `keys/o400`-style frame, 10 s, frames 1-168 (dissolves after 7.3 s) + continuation from its last frame, frames 1-132 (ceiling starts morphing after 5.5 s) | Kling 4.5 first `keys/om334.jpg`, 10 s, frames 1-170 (hidden reset after 7.2 s) |
| Logo | 1.5 s hold, white wash 0.6, logo4k.png fades in | 1.5 s hold, white wash 0.655, logo keyed from old mobile-logo |

Rule learned again: Kling 4.5 takes of 10 s or more often hide a dissolve or a scene reset after about 7 s. Check a 4-12 fps contact sheet of every take and cut before it. Encodes as v2 (office-part-w*.bin for the HEVC stream). Kling spend for v3: about 1,160 credits (2 takes for most desktop shots).

## v4 ("flow3", 2026-12-21): no truck
Artur: "remove the truck from the beginning of the video, keep the rest of the shots". The film now opens on the oak (desktop t1a from frame 84, phone pt1 from frame 86, the first frames with no truck in view) and drops the old truck frames. Desktop 924 frames, phone 737. Scripts: /tmp/corp/build_v4.sh and build_v4m.sh (v3 scripts minus the [tr] segment). HEVC parts office-part-x*.bin. 0 new credits.

## v5 ("flow4", 2026-12-21): aerial fly-in with the parked truck
Artur: "the first frame of the corporate page should fly in from above the tech office, it has a cal ergonomics truck parked in front and then into the building". New opening, 8 s, before the v4 film:
- Aerial key: Nano Banana Pro (gemini-3-pro-image) from `keys/aerial/truck434.jpg` (old truck frame, real livery) + `keys/aerial/t1a84.jpg` (the oak and glass doors) -> `keys/aerial/aerial1.jpg`; 9:16 recomposition of it for phones.
- Kling 4.5 first = aerial key, tail = the v4 first frame (`t1a84.jpg` desktop, `pt186.jpg` phone), 8 s 1080p. The camera drops through the oak canopy, a natural wipe, and the last frame matches the v4 opening (mean difference 1.7/255), so frames 0-191 are prepended with no blend.
- Desktop 1116 frames, phone 929; every beat shifted by 192 frames. HEVC parts office-part-y*.bin. Cache version flow4. Entrance stills = aerial frame 0.
- Kling spend: 200 credits (2 stills, 2 takes, first takes used). Scripts and raw takes in project files corporate-review/film-v5/.
- Phone fix (Artur: "It shouldn't fly directly at the trunk of a tree"): new 9:16 Kling 4.5 take with tail = phone film frame 103 (`keys/aerial/pt1103.jpg`, the path facing the open doors, past the oak). The camera swings beside the oak through its outer branches, not at the trunk. The phone film now joins pt1 at frame 103: 915 frames, phone beats -14. 80 credits.

## v7 "flow6": slower descent through the oak (2026-12-22)
Artur: "connect the aerial fly in to the tech office more naturally through the tree". The v5 aerial dropped through the canopy in under a second (a blurred jump). New Kling 4.5 first+tail takes, 10 s 1080p: first = aerial frame 96 (`keys/aerial/air96.jpg`, phone `keys/aerial/pair96.jpg`), tail = the same ground frames as before (`t1a84.jpg`, `pt1103.jpg`). The camera sinks gently into the crown and leaves drift past for several seconds before it emerges under the canopy. Films keep aerial frames 0-95, then take frames 1-239. Desktop 1259 frames, phone 1058; beats +143 frames. HEVC parts office-part-z*.bin. office-4k.mp4 crf 30 (under 50 MB). 200 credits. Scripts and takes in project files corporate-review/film-v7/.

## v8 "flow7": desktop lands on the path like phones (2026-12-22)
Artur: "Use the same angle as mobile devices on desktop". New desktop Kling 4.5 take, 10 s: first `keys/aerial/air96.jpg`, tail `keys/aerial/t1a112.jpg` (t1a frame 112: the path facing the glass doors, past the trunks). Desktop film continues t1a from frame 112. 1237 frames; desktop beats -22 vs v7. HEVC parts office-part-q*.bin. 100 credits. Script and take in project files corporate-review/film-v8/.

## Closing logo (2026-12-24)

Artur: "finish the cal ergo logo after the hero, match the color theme of the website". The video files still end on a white frame, but the pages no longer show it: `officeEndCard` in `tech-office-film-v19/film.js` lays a card in the site's colours over the film from frame 1186 (phone cut 953), just before the white starts at 1210 (977). The card follows the colour templates. If the film is re-cut, update `endCard` in `film.js` and in `phoneFilm` (`skyline-scroll.js`). `assets/cal-logo.svg` is built by `tools/titles/make_logo.py` from Cal's own logo files.
