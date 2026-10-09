import { describe, it, expect } from "vitest";
import { focusCamera, focusKeyframes, transformBounds } from "./camera";
import { cameraAtFrame } from "./primitives";
describe("camera fits target inside viewport", () => {
  for (const viewport of [
    { x: 0, y: 0, width: 1080, height: 1200 },
    { x: 50, y: 200, width: 1200, height: 700 },
  ])
    it(`fits ${viewport.width} x ${viewport.height}`, () => {
      const target = { x: 200, y: 100, width: 800, height: 500 };
      const result = transformBounds(
        target,
        focusCamera(target, viewport, { padding: 40 }),
      );
      expect(result.x).toBeGreaterThanOrEqual(viewport.x + 39.999);
      expect(result.y).toBeGreaterThanOrEqual(viewport.y + 39.999);
      expect(result.x + result.width).toBeLessThanOrEqual(
        viewport.x + viewport.width - 39.999,
      );
      expect(result.y + result.height).toBeLessThanOrEqual(
        viewport.y + viewport.height - 39.999,
      );
    });
  it("holds before a focus cue and rejects impossible geometry", () => {
    const target = { x: 100, y: 100, width: 100, height: 100 };
    const viewport = { x: 0, y: 0, width: 500, height: 500 };
    const keys = focusKeyframes(
      [{ frame: 30, duration: 20, bounds: target }],
      viewport,
    );
    expect(cameraAtFrame(29, keys)).toEqual({ x: 0, y: 0, scale: 1 });
    expect(() => focusCamera(target, viewport, { padding: 300 })).toThrow(
      /padding/,
    );
    expect(() => focusCamera({ ...target, width: 0 }, viewport)).toThrow(
      /Bounds/,
    );
  });
});
