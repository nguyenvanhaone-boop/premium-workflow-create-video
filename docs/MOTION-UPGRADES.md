# Motion upgrade checklist

Update each task in order. DONE requires working source and its verification,
not just a proposal. The existing video output is separate from source changes.

| ID | Task | Status | Acceptance |
| --- | --- | --- | --- |
| MOTION-01 | Pilot Scene 6 and reusable frame-driven primitives | DONE | Existing Scene 6 uses camera, reveal, paths and highlights; 21 tests passed in the pilot turn |
| MOTION-02 | Declarative scene motion spec, renderer and generation contract | DONE | Versioned schema, named targets, deterministic renderer; `/gen-video` preserves and uses the shared library |
| MOTION-03 | Align cues to narration words or segments | DONE | Phrase anchors, explicit repeated-phrase selection, missing/ambiguous cues fail; regenerate frames from updated timeline |
| MOTION-04 | Reusable algorithm visuals | DONE | Pixel grid, array, graph/tree, stack, pointer and code highlight; rendered showcase |
| MOTION-05 | Formula transformations | DONE | Stable token identities move between layouts; entering/leaving terms fade; integrate Scene 4 |
| MOTION-06 | Camera focus from object bounds | DONE | Compute pan/zoom from target bounds inside a supplied viewport; integrate Scene 3 |
| MOTION-07 | Automated preflight and integration QA | DONE | Timing/targets/bounds validation, rendered DOM overflow checks, media checks, regression tests, preview renders and usage docs |
| UI-01 | Local Motion Desk dashboard | DONE | `npm run ui` serves a responsive Vietnamese editor with project and scene navigation |
| UI-02 | Beat inspector and numbered tracker | DONE | Six numbered upgrade tasks, beat search/filter, supported motion fields and locked semantic fields |
| UI-03 | Safe spec editing | DONE | Revision/hash conflict check, atomic write, backup before mutation, cue/order/target validation |
| UI-04 | Preview and media access | DONE | Range-streamed MP4, scene seeking, frame preview, completed-output manifest only |
| UI-05 | Verify / resolve / render jobs | DONE | Single-job queue, live status/logs, H.264/AAC render verification and cancel-on-shutdown |
| UI-06 | Scope and filesystem boundaries | DONE | Local-only host/origin checks, slug/path validation, archived projects view-only |
| UI-07 | UI verification | DONE | TypeScript checks, Vitest regression suite, Playwright smoke test and responsive screenshot |
| UI-08 | Content generation desk | DONE | Vietnamese brief editor, registry-backed template/audio selectors, local Codex generation job |
| UI-09 | n8n workflow bridge | DONE | Webhook provider, callback event endpoint, local n8n health check and importable workflow JSON |
| UI-10 | Live generation workflow board | DONE | Setup → Planner → Teller → Audio → Transcribe → Spec → Coder → Render with stage/progress/log updates |
| UI-11 | Project-local n8n | DONE | Pinned separate runtime, data directory, ports 5689/5690, import/publish/start/stop scripts, live webhook and polling verified with fixtures |

## Rules

- Shared code lives under `src/motion/` and `src/visuals/`; never delete it when regenerating `src/scenes/`.
- Scene coordinates and algorithm state remain content-specific. Generic primitives must not impose one layout on every scene.
- Motion uses Remotion frames only. Audio durations and transition handles remain authoritative.
- Cue matching errors must be visible; do not silently fall back to a guessed timestamp.
- Automated geometry checks supplement visual inspection; they cannot prove teaching quality or every text collision.

## Progress log

- 2026-10-09: fixed runner waiting on open stdin; added background service startup/status and n8n health/error branches. 41 tests passed; real runner smoke succeeded; n8n fixture success/offline executions verified. Full video pipeline remains unverified for this repair.

- MOTION-01: existing pilot inspected; source and final MP4 were delivered previously.
- MOTION-02: implementation started.

- MOTION-02 DONE: versioned schema, Motion/MotionTarget renderer, Scene 6 reads spec, generation docs preserve shared libraries. TypeScript and 6 targeted tests passed.

- MOTION-03 DONE: phrase/segment resolver and CLI; 36 Scene 6 beats re-aligned from words; missing/ambiguous cues fail. TypeScript and 9 targeted tests passed.

- MOTION-04 DONE: algorithm primitives, tree-layout test, 18-second showcase rendered and inspected.

- MOTION-05 DONE: stable formula tokens and correspondence tests; Scene 4 reads anchored morph/reveal beats. TypeScript and rendered final formula inspected.

- MOTION-06 DONE: bounds-to-camera solver, focus keyframes, Scene 3 integrated. TypeScript, camera tests and rendered still passed.

- MOTION-07 DONE: motion preflight, cue freshness, target/safe-area checks, media QA script; full v2 render verified as H.264/AAC, 1920×1080, 30 fps, 16,286 frames.

- MOTION-07 follow-up: DOM probe found inline SVG baseline overflow in Scene 3; display:block fixed it. Final DOM QA and source-aligned render pending.

- MOTION-07 final: TypeScript clean; 14 test files / 33 tests passed; 10 rendered DOM samples passed with no issues. Source-aligned v2 MP4 passed final media QA and replaced both deliverable/output copies.
