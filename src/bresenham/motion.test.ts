import { describe, expect, it } from "vitest";
import { example } from "./model";
import {
  decisionBeats,
  completionFrame,
  getDecisionMotion,
  simulationCamera,
} from "./motion";
import { cameraAtFrame } from "../motion/primitives";

const fps = 30;
const beats = decisionBeats(fps);

describe("Bresenham motion timeline", () => {
  it("preserves all seven decisions and never commits a future pixel", () => {
    expect(getDecisionMotion(0, fps).selectedPixels).toEqual([[1, 1]]);
    beats.forEach((beat, index) => {
      const before = getDecisionMotion(beat.pixel - 1, fps);
      const after = getDecisionMotion(beat.pixel, fps);
      expect(before.selectedPixels).toEqual(example.pixels.slice(0, index + 1));
      expect(after.selectedPixels).toEqual(example.pixels.slice(0, index + 2));
      expect(after.decision).toEqual(example.decisions[index]);
      expect(getDecisionMotion(beat.choose - 1, fps).phase).toBe("candidates");
      expect(getDecisionMotion(beat.choose, fps).phase).toBe("decision");
      expect(getDecisionMotion(beat.update, fps).phase).toBe("update");
      expect(getDecisionMotion(beat.settle, fps).phase).toBe("settled");
      expect(beat.start).toBeLessThan(beat.choose);
      expect(beat.choose).toBeLessThan(beat.pixel);
      expect(beat.pixel).toBeLessThan(beat.update);
      expect(beat.update).toBeLessThan(beat.settle);
      if (index < beats.length - 1) {
        expect(beat.settle).toBeLessThan(beats[index + 1].start);
        expect(beats[index + 1].start - beat.start).toBeGreaterThanOrEqual(
          5 * fps,
        );
      }
    });
  });

  it("ends with eight pixels and returns camera to the full grid", () => {
    const end = completionFrame(fps);
    expect(getDecisionMotion(end, fps).phase).toBe("complete");
    expect(getDecisionMotion(end, fps).selectedPixels).toEqual(example.pixels);
    expect(cameraAtFrame(end + fps, simulationCamera(fps))).toEqual({
      x: 0,
      y: 0,
      scale: 1,
    });
  });

  it("remains deterministic when frames are rendered out of order", () => {
    const frames = [beats[6].pixel, 0, beats[2].choose, beats[0].update];
    const first = frames.map((frame) => getDecisionMotion(frame, fps));
    frames
      .slice()
      .reverse()
      .forEach((frame) => getDecisionMotion(frame, fps));
    expect(frames.map((frame) => getDecisionMotion(frame, fps))).toEqual(first);
  });

  it("does not reset camera between decisions", () => {
    const track = simulationCamera(fps);
    for (let frame = 1; frame <= completionFrame(fps) + fps; frame++) {
      const previous = cameraAtFrame(frame - 1, track);
      const current = cameraAtFrame(frame, track);
      expect(Math.abs(current.x - previous.x)).toBeLessThan(5);
      expect(Math.abs(current.y - previous.y)).toBeLessThan(5);
      expect(Math.abs(current.scale - previous.scale)).toBeLessThan(0.015);
    }
  });
});
