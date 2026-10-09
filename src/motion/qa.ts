import { validateMotionSpec, type MotionSpec } from "./schema";
import { resolveMotionCues, type Timeline, type TimedScene } from "./cues";
import type { Bounds } from "./camera";
export type MotionTargetSpec = {
  id: string;
  sceneId: number | string;
  bounds: Bounds;
};
export type MotionVideoSpec = {
  fps: number;
  width: number;
  height: number;
  totalFrames: number;
  scenes: TimedScene[];
  motion: MotionSpec;
  motionTargets: MotionTargetSpec[];
  motionSafeArea: Bounds;
};
export function validateRects(
  rects: readonly (Bounds & { label?: string })[],
  viewport: Bounds,
) {
  if (
    ![viewport.x, viewport.y, viewport.width, viewport.height].every(
      Number.isFinite,
    ) ||
    viewport.width <= 0 ||
    viewport.height <= 0
  )
    throw new Error("Viewport must be finite and positive");
  for (const rect of rects) {
    if (
      ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
      rect.width <= 0 ||
      rect.height <= 0
    )
      throw new Error(`Invalid rect: ${rect.label ?? "unknown"}`);
    if (
      rect.x < viewport.x - 0.01 ||
      rect.y < viewport.y - 0.01 ||
      rect.x + rect.width > viewport.x + viewport.width + 0.01 ||
      rect.y + rect.height > viewport.y + viewport.height + 0.01
    )
      throw new Error(`Rect outside safe area: ${rect.label ?? "unknown"}`);
  }
}
export function validateMotionVideo(spec: MotionVideoSpec, timeline: Timeline) {
  if (
    !Number.isFinite(spec.fps) ||
    spec.fps <= 0 ||
    !Number.isInteger(spec.totalFrames) ||
    spec.totalFrames <= 0
  )
    throw new Error("Invalid fps or totalFrames");
  const ids = new Set();
  let cursor = 0;
  for (const scene of spec.scenes) {
    if (ids.has(scene.id)) throw new Error(`Duplicate scene ${scene.id}`);
    ids.add(scene.id);
    if (
      !Number.isInteger(scene.durationFrames) ||
      scene.durationFrames <= 0 ||
      scene.startFrame !== cursor
    )
      throw new Error(`Invalid scene coverage: ${scene.id}`);
    cursor += scene.durationFrames;
  }
  if (cursor !== spec.totalFrames)
    throw new Error("Scene durations do not sum to totalFrames");
  const motion = validateMotionSpec(spec.motion);
  const resolved = resolveMotionCues(motion, timeline, spec.scenes, spec.fps);
  const targets = new Map<string, MotionTargetSpec>();
  if (!Array.isArray(spec.motionTargets))
    throw new Error("Declare motionTargets for QA");
  validateRects([spec.motionSafeArea], {
    x: 0,
    y: 0,
    width: spec.width,
    height: spec.height,
  });
  for (const target of spec.motionTargets) {
    const key = `${target.sceneId}:${target.id}`;
    if (targets.has(key) || !ids.has(target.sceneId))
      throw new Error(`Invalid/duplicate target: ${key}`);
    targets.set(key, target);
    validateRects([{ ...target.bounds, label: key }], spec.motionSafeArea);
  }
  for (const beat of motion.beats) {
    if (!targets.has(`${beat.sceneId}:${beat.target}`))
      throw new Error(`Undeclared target: ${beat.id} -> ${beat.target}`);
    if (
      beat.startFrame !==
      resolved.beats.find((b) => b.id === beat.id)!.startFrame
    )
      throw new Error(`Stale cue: ${beat.id}; run motion:resolve`);
  }
  return { beatCount: motion.beats.length, targetCount: targets.size };
}
