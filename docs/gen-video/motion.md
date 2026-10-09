# Shared motion contract

Apply to custom creative/hybrid scenes that need motion. Preserve intentional
stillness and fixed templates. Do not animate every element.

## Persistent source

`src/motion/` and `src/visuals/` are reusable infrastructure. Never delete or
regenerate them with `src/scenes/`. Scene layouts and algorithm state remain
content-specific. Import primitives; do not copy whole scenes from prior videos.

## Declarative spec

Add `motion: {version: 1, beats: [...]}` to `videos/<slug>/spec.json`.
Every beat has a unique `id`, `sceneId`, named `target`, `kind`, scene-local
integer `startFrame`, positive `durationInFrames`, and optional `easing`.
Kinds: reveal, draw, move, highlight, camera, morph, pulse.
Easings: linear, easeOut, easeInOut, spring. Optional `from` and `to` contain
finite numeric properties. DOM targets use x/y/scale/rotate/opacity; SVG and
formula targets consume progress through the Motion render prop.

```tsx
const motion = readMotionSpec(spec);
const beat = findMotionBeat(motion, 'candidate-enter');
<MotionTarget beat={beat}><CandidatePair /></MotionTarget>
<Motion beat={pathBeat}>{({progress}) => (
  <path d={path} pathLength={1} strokeDasharray={1} strokeDashoffset={1-progress} />
)}</Motion>
```

For multiple operations on one object, nest wrappers or consume separate beats
in its renderer; do not let two transforms overwrite each other. All frames are
relative to the scene Sequence. Keep audio-derived scene durations and
`addTransitionHandles`; never lengthen narration or shift scenes for an effect.
Validate with `readMotionSpec`. Missing targets/cues are errors to repair.
Numeric values interpolate; formula text changes use stable token identities.

## Narration anchors

Attach `anchor: {source: "words", phrase: "chọn NE", occurrence: 2}` to a beat.
`occurrence` is one-based within the scene; required for repeated phrases.
Optional `edge: "end"` and `offsetFrames` select the phrase end or deliberate
lead/lag. Segment anchors use the whole containing segment's start/end, not an
invented word timestamp. Word timing can itself be interpolated by ASR; inspect
synchronization against the actual audio.

After updating audio/transcription and scene timing, run:

```sh
node scripts/motion-tools.mjs resolve <slug>
```

The command rewrites only resolved motion timing in the spec after every cue
passes. Missing/ambiguous matches or cues outside the scene fail without writing.
Correct the anchor or scene timing; never guess a silent fallback timestamp.
Scene 6 demonstrates a content model reading these cues by ID.

## Reusable educational visuals

Import `PixelGrid`, `ArrayView`, `NodeGraph`, `TreeView`, `StackView`, `Pointer`
and `CodePanel` from `src/visuals/algorithms`. Feed actual algorithm snapshots;
visual components do not invent algorithm state. CodePanel activeLine is
one-based. Array pointers are zero-based. PixelGrid converts math y-up to SVG
y-down only in its display layer. Keep node IDs stable; tree IDs must be unique.

`FormulaMorph` in `src/motion/formula.tsx` pairs terms by ID, interpolates positions,
crossfades changed text, and fades added/removed terms. Supply explicit layouts
and exact text; this does not symbolically solve algebra. Scene 4 is an example.

`focusCamera` / `focusKeyframes` in `src/motion/camera.ts` fit object bounds to a
viewport with padding and maximum zoom. Bounds and viewport use the same units.
Use `FocusCamera` for SVG (origin 0,0); the older DOM Camera uses center origin
and must not consume these poses without converting origins. Keep subtitles
and persistent labels outside the moving layer. Scene 3 is an example.

## Required verification

Follow [motion-qa.md](motion-qa.md) before final render. Declare named target
bounds and safe area in the spec; run cue resolution, preflight, TypeScript,
tests, and representative rendered DOM/still checks. Preserve shared helpers
when replacing generated scenes. Render the showcase independently with:

```sh
npx remotion render src/motion/showcase/Root.tsx MotionShowcase output.mp4 --codec=h264
```
