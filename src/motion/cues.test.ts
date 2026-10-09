import { describe, expect, it } from "vitest";
import { resolveCue, resolveMotionCues } from "./cues";
const scene = { id: 1, startFrame: 60, durationFrames: 120 };
const timeline = {
  words: [
    { word: "Chọn", start: 2.1, end: 2.3 },
    { word: "NE.", start: 2.3, end: 2.6 },
    { word: "chọn", start: 3, end: 3.2 },
    { word: "NE", start: 3.2, end: 3.5 },
  ],
  segments: [{ text: "Chọn NE.", start: 2.1, end: 2.6 }],
};
describe("narration anchors", () => {
  it("normalizes punctuation, handles repeats and scene offset", () => {
    expect(
      resolveCue(
        { source: "words", phrase: "chọn NE", occurrence: 2 },
        timeline,
        scene,
        30,
      ),
    ).toBe(30);
    expect(
      resolveCue(
        { source: "words", phrase: "CHỌN ne!", occurrence: 1, edge: "end" },
        timeline,
        scene,
        30,
      ),
    ).toBe(18);
    expect(() =>
      resolveCue({ source: "words", phrase: "chọn NE" }, timeline, scene, 30),
    ).toThrow(/Ambiguous/);
  });
  it("supports explicit segment precision and rejects missing or invalid cues", () => {
    expect(
      resolveCue(
        { source: "segments", phrase: "chọn NE" },
        timeline,
        scene,
        30,
      ),
    ).toBe(3);
    expect(() =>
      resolveCue({ source: "words", phrase: "chọn E" }, timeline, scene, 30),
    ).toThrow(/not found/);
    expect(() =>
      resolveCue(
        { source: "words", phrase: "chọn NE", occurrence: 3 },
        timeline,
        scene,
        30,
      ),
    ).toThrow(/range/);
    expect(() =>
      resolveCue(
        {
          source: "words",
          phrase: "chọn NE",
          occurrence: 1,
          offsetFrames: -20,
        },
        timeline,
        scene,
        30,
      ),
    ).toThrow(/outside/);
  });
  it("recomputes anchors after narration timing changes", () => {
    const motion = {
      version: 1,
      beats: [
        {
          id: "a",
          sceneId: 1,
          target: "box",
          kind: "reveal",
          startFrame: 0,
          durationInFrames: 10,
          anchor: { source: "words", phrase: "chọn NE", occurrence: 1 },
        },
      ],
    };
    const shifted = {
      words: timeline.words.map((w) => ({
        ...w,
        start: w.start + 0.5,
        end: w.end + 0.5,
      })),
    };
    expect(
      resolveMotionCues(motion, shifted, [scene], 30).beats[0].startFrame,
    ).toBe(18);
    expect(motion.beats[0].startFrame).toBe(0);
  });
});
