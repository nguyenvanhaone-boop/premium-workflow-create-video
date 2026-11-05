Template preview stills. Provenance: rendered locally with
`npx remotion still src/spec-video/index.ts SpecVideo --frame=75` from
`videos/auto-sample/spec.json` (hook headline "Một câu lệnh, {một thước phim}"),
once per news template, then `cwebp -q 82 -resize 540 0`. No generated imagery.

Sample clips (`*.mp4`): `npx remotion render src/spec-video/index.ts SpecVideo --scale=0.5 --crf=26`
from the auto-sample spec (voice from `public/auto-sample/voice.mp3`, Gemini TTS) with Kinora copy, one per template.

Native wide/square samples (`<template>-16x9.mp4`, `<template>-1x1.mp4`): same spec rendered with `output.aspect` 16:9 / 1:1 through src/spec-video/Frames.tsx (native layouts, not re-framed), `--scale=0.5 --crf=26`.

Kinora Motion (`paper*`, `night*`, `lecture*`, `pop*` and the genre looks added in November 2026: every other `motion/*` id): `npx remotion render src/spec-video/motion/preview.tsx motion-<look>-<size>-showcase --scale=0.5 --crf=26`
from the sample data in `src/spec-video/motion/samples.ts` and, for the genre looks, the per-look scenes in `look-samples.ts` (no narration), re-encoded with `-crf 31 -preset slow`; stills are frame 110 of the 9:16 showcase (`lecture.webp`, `pop.webp`: `remotion still --scale=0.5`, then saved as WebP quality 82 with Pillow; `pop.webp` is frame 230, the full-frame photo scene).
The pop sample photo (`public/motion-preview/photo.jpg`) is "A large crowd enjoys a music concert…" by Shixart1985, CC BY 2.0, from Wikimedia Commons.

Health (`health-briefing-light*`): the same auto-sample spec with `templateId` set to
`news/health-briefing-light` and its `*…*` accents rewritten as `{…}` (what the Director emits),
rendered with `--scale=0.5 --crf=26`; 9:16 goes through `src/spec-video/health.ts` + `HealthScene`,
16:9 and 1:1 through Frames.tsx with the health palette. Still: `--frame=75`, `cwebp -q 82 -resize 540 0`.
Genre looks: the 9:16 still is frame 110 of the showcase at `--scale=0.5`, saved as WebP quality 82 with Pillow; their samples reuse `public/motion-preview/photo.jpg` (credit above) for the magazine and sports photo scene.
