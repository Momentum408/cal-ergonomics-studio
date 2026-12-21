# Corporate homepage film, v2 ("flow1", 2026-12-21)

One continuous 32 s take with no on-screen text (Artur: keep the woman with the chair and the office ending, more flow, no text).

| Part | Desktop source | Phone (9:16) source |
|---|---|---|
| Push-in through the atrium | Kling 4.5, first frame `keys/f96.jpg`, 7 s pull-back, played reversed | first frame `keys/m144.jpg`, reversed |
| She walks to the Truly chair and sits | kept: old office-4k frames 97-204 | kept: old office-mobile frames 145-226 |
| Camera trucks past felt partitions into the office | Kling 4.5 first `keys/f204.jpg` + tail `keys/f516.jpg`, 10 s | first `keys/m226.jpg` + tail `keys/mo.jpg`, 14 s |
| Office + logo | kept: old frames 517-768 | Kling 4.5 first `keys/mo.jpg`, 6 s pull-back, white wash 0.655 + logo keyed from old mobile-logo.webp |

Joins land on matching frames (mean difference about 2/255). Encodes: office-4k.mp4 H.264 crf 27 g12; HEVC 10-bit master split into office-part-v*.bin (tech-office-stream-v19.js); office-phone.mp4 = 1440x2160 crop of the 4K film at 55 % x, scaled to 1080x1620; office-mobile.mp4 = phone cut. Kling spend: 610 credits.
