import { validateMotionSpec, type MotionSpec } from "./schema";

export function readMotionSpec(value: { motion?: unknown }): MotionSpec {
  return value.motion === undefined
    ? { version: 1, beats: [] }
    : validateMotionSpec(value.motion);
}
