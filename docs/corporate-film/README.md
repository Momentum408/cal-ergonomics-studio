# Corporate homepage film, v2 ("flow1", 2026-12-21)

One continuous 32 s take with no on-screen text (Artur: keep the woman with the chair and the office ending, more flow, no text).

| Part | Desktop source | Phone (9:16) source |
|---|---|---|
| Push-in through the atrium | Kling 4.5, first frame `keys/f96.jpg`, 7 s pull-back, played reversed | first frame `keys/m144.jpg`, reversed |
| She walks to the Truly chair and sits | kept: old office-4k frames 97-204 | kept: old office-mobile frames 145-226 |
| Camera trucks past felt partitions into the office | Kling 4.5 first `keys/f204.jpg` + tail `keys/f516.jpg`, 10 s | first `keys/m226.jpg` + tail `keys/mo.jpg`, 14 s |
| Office + logo | kept: old frames 517-768 | Kling 4.5 first `keys/mo.jpg`, 6 s pull-back, white wash 0.655 + logo keyed from old mobile-logo.webp |

Joins land on matching frames (mean difference about 2/255). Encodes: office-4k.mp4 H.264 crf 27 g12; HEVC 10-bit master split into office-part-v*.bin (tech-office-stream-v19.js); office-phone.mp4 = 1440x2160 crop of the 4K film at 55 % x, scaled to 1080x1620; office-mobile.mp4 = phone cut. Kling spend: 610 credits.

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
