import { validateMotionSpec, type MotionSpec } from "./schema";

export type CueAnchor = {
  source: "words" | "segments";
  phrase: string;
  occurrence?: number;
  edge?: "start" | "end";
  offsetFrames?: number;
};
export type Timeline = {
  words?: readonly {
    word?: string;
    text?: string;
    start: number;
    end: number;
  }[];
  segments?: readonly { text: string; start: number; end: number }[];
};
export type TimedScene = {
  id: number | string;
  startFrame: number;
  durationFrames: number;
};
const tokens = (text: string) =>
  text
    .normalize("NFC")
    .toLocaleLowerCase("vi")
    .match(/[\p{L}\p{N}]+/gu) ?? [];
const contains = (haystack: string[], needle: string[], start: number) =>
  needle.every((token, i) => haystack[start + i] === token);

export function resolveCue(
  anchor: CueAnchor,
  timeline: Timeline,
  scene: TimedScene,
  fps: number,
): number {
  if (!Number.isFinite(fps) || fps <= 0)
    throw new Error("Cue fps must be positive");
  if (
    !anchor ||
    !["words", "segments"].includes(anchor.source) ||
    typeof anchor.phrase !== "string"
  )
    throw new Error("Invalid cue anchor");
  const needle = tokens(anchor.phrase);
  if (!needle.length) throw new Error("Cue phrase cannot be empty");
  if (
    anchor.occurrence !== undefined &&
    (!Number.isInteger(anchor.occurrence) || anchor.occurrence < 1)
  )
    throw new Error("Cue occurrence must be a positive integer");
  if (anchor.edge !== undefined && !["start", "end"].includes(anchor.edge))
    throw new Error("Invalid cue edge");
  if (
    anchor.offsetFrames !== undefined &&
    !Number.isInteger(anchor.offsetFrames)
  )
    throw new Error("Cue offset must be an integer");
  const start = scene.startFrame / fps;
  const end = (scene.startFrame + scene.durationFrames) / fps;
  const entries = timeline[anchor.source];
  if (!Array.isArray(entries) || !entries.length)
    throw new Error(`Cue source missing: ${anchor.source}`);
  const candidates: { start: number; end: number }[] = [];
  const selected = entries.filter((item) => {
    if (
      !Number.isFinite(item.start) ||
      !Number.isFinite(item.end) ||
      item.end < item.start
    )
      throw new Error("Invalid timeline timestamp");
    return item.start >= start - 0.5 / fps && item.start < end;
  });
  if (anchor.source === "words") {
    const words = selected.flatMap((item) =>
      tokens(("word" in item ? item.word : undefined) ?? item.text ?? "").map(
        (token) => ({ token, start: item.start, end: item.end }),
      ),
    );
    const text = words.map((word) => word.token);
    for (let i = 0; i <= words.length - needle.length; i++)
      if (contains(text, needle, i))
        candidates.push({
          start: words[i].start,
          end: words[i + needle.length - 1].end,
        });
  } else {
    for (const item of selected) {
      const text = tokens(item.text ?? "");
      if (text.some((_, i) => contains(text, needle, i))) candidates.push(item);
    }
  }
  if (!candidates.length)
    throw new Error(`Cue not found in scene ${scene.id}: ${anchor.phrase}`);
  if (candidates.length > 1 && anchor.occurrence === undefined)
    throw new Error(
      `Ambiguous cue (${candidates.length} matches): ${anchor.phrase}; set occurrence`,
    );
  const match = candidates[(anchor.occurrence ?? 1) - 1];
  if (!match) throw new Error(`Cue occurrence out of range: ${anchor.phrase}`);
  const frame =
    Math.round(match[anchor.edge ?? "start"] * fps) -
    scene.startFrame +
    (anchor.offsetFrames ?? 0);
  if (frame < 0 || frame >= scene.durationFrames)
    throw new Error(`Cue falls outside scene: ${anchor.phrase}`);
  return frame;
}

export function resolveMotionCues(
  value: unknown,
  timeline: Timeline,
  scenes: readonly TimedScene[],
  fps: number,
): MotionSpec {
  const spec = validateMotionSpec(value);
  return {
    ...spec,
    beats: spec.beats.map((beat) => {
      const scene = scenes.find((item) => item.id === beat.sceneId);
      if (!scene) throw new Error(`Scene not found for beat ${beat.id}`);
      const startFrame = beat.anchor
        ? resolveCue(beat.anchor, timeline, scene, fps)
        : beat.startFrame;
      if (startFrame + beat.durationInFrames > scene.durationFrames)
        throw new Error(`Beat exceeds scene duration: ${beat.id}`);
      return { ...beat, startFrame };
    }),
  };
}
