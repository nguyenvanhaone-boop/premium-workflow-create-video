import { describe, expect, it } from "vitest";
import { activeMotionBeats, findMotionBeat, motionProgress } from "./renderer";
import { validateMotionSpec } from "./schema";

describe("declarative motion schema", () => {
  const spec = validateMotionSpec({
    version: 1,
    beats: [
      {
        id: "pixel-1",
        sceneId: 6,
        target: "pixel.current",
        kind: "pulse",
        startFrame: 30,
        durationInFrames: 15,
        easing: "easeOut",
      },
    ],
  });

  it("validates named beats and resolves them by id", () => {
    expect(findMotionBeat(spec, "pixel-1").target).toBe("pixel.current");
    expect(activeMotionBeats(spec, 35)).toHaveLength(1);
    expect(motionProgress(30, spec.beats[0])).toBe(0);
    expect(motionProgress(45, spec.beats[0])).toBe(1);
  });

  it("rejects missing, duplicate, and invalid beats", () => {
    expect(() =>
      validateMotionSpec({
        version: 1,
        beats: [
          {
            id: "x",
            target: "",
            kind: "move",
            startFrame: 0,
            durationInFrames: 10,
          },
        ],
      }),
    ).toThrow(/target/);
    expect(() =>
      validateMotionSpec({
        version: 1,
        beats: [
          {
            id: "x",
            target: "a",
            kind: "move",
            startFrame: 0,
            durationInFrames: 10,
          },
          {
            id: "x",
            target: "b",
            kind: "move",
            startFrame: 10,
            durationInFrames: 10,
          },
        ],
      }),
    ).toThrow(/duplicated/);
    expect(() =>
      validateMotionSpec({
        version: 1,
        beats: [
          {
            id: "x",
            target: "a",
            kind: "move",
            startFrame: 0,
            durationInFrames: 0,
          },
        ],
      }),
    ).toThrow(/positive integer/);
  });
});
