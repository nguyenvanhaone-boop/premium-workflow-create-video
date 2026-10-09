import { Easing, interpolate, spring } from "remotion";
import type { MotionBeat, MotionSpec } from "./schema";

export function motionProgress(
  frame: number,
  beat: MotionBeat,
  fps = 30,
): number {
  if (frame <= beat.startFrame) return 0;
  if (frame >= beat.startFrame + beat.durationInFrames) return 1;
  if (beat.easing === "spring")
    return spring({
      frame: frame - beat.startFrame,
      fps,
      durationInFrames: beat.durationInFrames,
      config: { damping: 200 },
    });
  const easing =
    beat.easing === "linear"
      ? Easing.linear
      : beat.easing === "easeInOut"
        ? Easing.inOut(Easing.cubic)
        : Easing.bezier(0.16, 1, 0.3, 1);
  return interpolate(
    frame,
    [beat.startFrame, beat.startFrame + beat.durationInFrames],
    [0, 1],
    { easing, extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
}

export function activeMotionBeats(
  spec: MotionSpec,
  frame: number,
): readonly MotionBeat[] {
  return spec.beats.filter(
    (beat) =>
      frame >= beat.startFrame &&
      frame < beat.startFrame + beat.durationInFrames,
  );
}

export function findMotionBeat(spec: MotionSpec, id: string): MotionBeat {
  const beat = spec.beats.find((candidate) => candidate.id === id);
  if (!beat) throw new Error(`Motion beat not found: ${id}`);
  return beat;
}

export function motionValues(
  frame: number,
  beat: MotionBeat,
  fps = 30,
): Record<string, number> {
  const progress = motionProgress(frame, beat, fps);
  const values: Record<string, number> = { progress };
  const defaults: Record<string, number> =
    beat.kind === "reveal" ? { opacity: 0, y: 22, scale: 0.97 } : {};
  const ends: Record<string, number> =
    beat.kind === "reveal" ? { opacity: 1, y: 0, scale: 1 } : {};
  const from = { ...defaults, ...beat.from };
  const to = { ...ends, ...beat.to };
  for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
    const a = from[key] ?? (key === "scale" || key === "opacity" ? 1 : 0);
    const b = to[key] ?? a;
    values[key] = a + (b - a) * progress;
  }
  if (beat.kind === "pulse")
    values.scale = 1 + Math.sin(progress * Math.PI) * (beat.to?.scale ?? 0.06);
  return values;
}
