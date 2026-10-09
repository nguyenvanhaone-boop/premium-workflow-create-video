# Motion preflight and rendered checks

For new custom creative/hybrid motion, declare `motionTargets` in spec.json:
`{id, sceneId, bounds: {x,y,width,height}}`. Coordinates are in composition
pixels, not SVG viewBox units. Declare `motionSafeArea` separately for the
chosen aspect ratio and actual subtitle/watermark layout.

1. Run `npm run motion:resolve -- <slug>` after updating narration timestamps
   or scene boundaries. Review anchor phrases and occurrence numbers.
2. Run `npm run motion:verify -- <slug>`. Checks include schema, duplicate IDs,
   contiguous scene coverage, beat timing, declared targets, bounds, stale cue
   timestamps, narration existence and narration duration.
3. Run `npx tsc --noEmit` and `npm test`.
4. Wrap changed scenes in `DomProbe` in a separate QA entry point. It measures
   visible `[data-motion-target]`, `svg text`, `pre` and `[data-motion-text]`
   after fonts load. `npm run motion:verify-dom` currently samples Scenes 3,
   4 and 6 of Bresenham at ten early/middle/late/beat frames. For another video,
   pass its QA entry point and sample JSON as two arguments:
   `npm run motion:verify-dom -- videos/<slug>/motion-qa/Root.tsx videos/<slug>/motion-qa/samples.json`.
   Store QA scene imports under that video, outside the persistent library. Do not
   include DomProbe in production VideoContent.
5. Inspect the stills written to the temporary directory printed by the DOM
   command. Fix clipping, missing axis labels and subtitle collisions.
6. Render, then run `npm run motion:verify -- <slug> <path-to-full-video.mp4>`.
   It requires H.264, AAC audio, matching dimensions/fps/frame count and duration.

Limits: declared target bounds do not measure transforms automatically. DOM QA
checks sampled visible elements, not every frame or every glyph. It does not
prove synchronization by listening, semantic quality, or absence of all overlaps.
Media checks inspect streams/metadata, not audio intelligibility. Continue the
manual visual/audio checks in verification.md.
