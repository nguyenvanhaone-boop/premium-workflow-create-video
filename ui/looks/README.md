Template preview stills. Provenance: rendered locally with
`npx remotion still src/spec-video/index.ts SpecVideo --frame=75` from
`videos/auto-sample/spec.json` (hook headline "Một câu lệnh, {một thước phim}"),
once per news template, then `cwebp -q 82 -resize 540 0`. No generated imagery.

Sample clips (`*.mp4`): `npx remotion render src/spec-video/index.ts SpecVideo --scale=0.5 --crf=26`
from the auto-sample spec (voice from `public/auto-sample/voice.mp3`, Gemini TTS) with Kinora copy, one per template.

Native wide/square samples (`<template>-16x9.mp4`, `<template>-1x1.mp4`): same spec rendered with `output.aspect` 16:9 / 1:1 through src/spec-video/Frames.tsx (native layouts, not re-framed), `--scale=0.5 --crf=26`.
