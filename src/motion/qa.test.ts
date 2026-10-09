import { describe, it, expect } from "vitest";
import { validateRects, validateMotionVideo, type MotionVideoSpec } from "./qa";
const makeSpec = (): MotionVideoSpec => ({
  fps: 30,
  width: 1920,
  height: 1080,
  totalFrames: 90,
  scenes: [{ id: 1, startFrame: 0, durationFrames: 90 }],
  motion: {
    version: 1,
    beats: [
      {
        id: "a",
        sceneId: 1,
        target: "x",
        kind: "reveal",
        startFrame: 30,
        durationInFrames: 20,
        anchor: { source: "words", phrase: "hello" },
      },
    ],
  },
  motionTargets: [
    {
      id: "x",
      sceneId: 1,
      bounds: { x: 100, y: 100, width: 100, height: 100 },
    },
  ],
  motionSafeArea: { x: 40, y: 50, width: 1800, height: 850 },
});
const timeline = { words: [{ word: "hello", start: 1, end: 1.2 }] };
describe("motion preflight", () => {
  it("checks valid targets and reports missing targets, stale cues and timing overflow", () => {
    expect(validateMotionVideo(makeSpec(), timeline).beatCount).toBe(1);
    const missing = makeSpec();
    missing.motionTargets = [];
    expect(() => validateMotionVideo(missing, timeline)).toThrow(/Undeclared/);
    expect(() =>
      validateMotionVideo(makeSpec(), {
        words: [{ word: "hello", start: 1.5, end: 1.7 }],
      }),
    ).toThrow(/Stale/);
    const overflow = makeSpec();
    overflow.motion.beats[0].durationInFrames = 80;
    expect(() => validateMotionVideo(overflow, timeline)).toThrow(/exceeds/);
  });
  it("checks scene coverage and safe rectangles", () => {
    const spec = makeSpec();
    spec.scenes[0].durationFrames = 85;
    expect(() => validateMotionVideo(spec, timeline)).toThrow(/sum/);
    expect(() =>
      validateRects([{ x: 90, y: 10, width: 20, height: 20 }], {
        x: 0,
        y: 0,
        width: 100,
        height: 100,
      }),
    ).toThrow(/outside/);
    expect(() =>
      validateRects([{ x: NaN, y: 10, width: 20, height: 20 }], {
        x: 0,
        y: 0,
        width: 100,
        height: 100,
      }),
    ).toThrow(/Invalid/);
  });
});
