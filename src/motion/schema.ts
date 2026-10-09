import type { CueAnchor } from "./cues";
export const MOTION_SPEC_VERSION = 1 as const;

export type MotionKind =
  | "reveal"
  | "draw"
  | "move"
  | "highlight"
  | "camera"
  | "morph"
  | "pulse";

export type MotionEasing = "linear" | "easeOut" | "easeInOut" | "spring";

export type MotionBeat = {
  id: string;
  sceneId?: number | string;
  target: string;
  kind: MotionKind;
  startFrame: number;
  durationInFrames: number;
  easing?: MotionEasing;
  anchor?: CueAnchor;
  from?: Record<string, number>;
  to?: Record<string, number>;
};

export type MotionSpec = {
  version: typeof MOTION_SPEC_VERSION;
  beats: readonly MotionBeat[];
};

const motionKinds = new Set<MotionKind>([
  "reveal",
  "draw",
  "move",
  "highlight",
  "camera",
  "morph",
  "pulse",
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

function assertFinite(value: unknown, label: string): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Motion spec: ${label} must be a finite number`);
  }
}

export function validateMotionSpec(value: unknown): MotionSpec {
  if (!isRecord(value)) throw new Error("Motion spec must be an object");
  if (value.version !== MOTION_SPEC_VERSION) {
    throw new Error(`Motion spec version must be ${MOTION_SPEC_VERSION}`);
  }
  if (!Array.isArray(value.beats))
    throw new Error("Motion spec beats must be an array");

  const ids = new Set<string>();
  const beats = value.beats.map((raw, index): MotionBeat => {
    if (!isRecord(raw))
      throw new Error(`Motion beat ${index} must be an object`);
    const id = raw.id;
    const target = raw.target;
    const kind = raw.kind;
    if (typeof id !== "string" || !id.trim())
      throw new Error(`Motion beat ${index} needs an id`);
    if (ids.has(id)) throw new Error(`Motion beat id is duplicated: ${id}`);
    ids.add(id);
    if (typeof target !== "string" || !target.trim())
      throw new Error(`Motion beat ${id} needs a target`);
    if (typeof kind !== "string" || !motionKinds.has(kind as MotionKind)) {
      throw new Error(
        `Motion beat ${id} has unsupported kind: ${String(kind)}`,
      );
    }
    assertFinite(raw.startFrame, `${id}.startFrame`);
    assertFinite(raw.durationInFrames, `${id}.durationInFrames`);
    if (raw.startFrame < 0 || !Number.isInteger(raw.startFrame))
      throw new Error(
        `Motion beat ${id}.startFrame must be a non-negative integer`,
      );
    if (raw.durationInFrames <= 0 || !Number.isInteger(raw.durationInFrames))
      throw new Error(
        `Motion beat ${id}.durationInFrames must be a positive integer`,
      );
    if (
      raw.easing !== undefined &&
      !["linear", "easeOut", "easeInOut", "spring"].includes(String(raw.easing))
    ) {
      throw new Error(
        `Motion beat ${id} has unsupported easing: ${String(raw.easing)}`,
      );
    }
    for (const field of ["from", "to"]) {
      const properties = raw[field];
      if (properties !== undefined) {
        if (!isRecord(properties))
          throw new Error(`Motion beat ${id}.${field} must be an object`);
        Object.entries(properties).forEach(([key, value]) =>
          assertFinite(value, `${id}.${field}.${key}`),
        );
      }
    }
    return raw as unknown as MotionBeat;
  });
  return { version: MOTION_SPEC_VERSION, beats };
}
