import spec from "../../videos/2026-10-01-bresenham-explained/spec.json";
import { readMotionSpec } from "../motion/spec";
import { findMotionBeat } from "../motion/renderer";
import { example, type Pixel } from "./model";
import { type CameraKeyframe, revealProgress } from "../motion/primitives";

export type DecisionPhase =
  | "idle"
  | "candidates"
  | "decision"
  | "reveal"
  | "update"
  | "settled"
  | "complete";
export type DecisionBeat = {
  start: number;
  choose: number;
  pixel: number;
  update: number;
  settle: number;
};

// Word cues from public/2026-10-01-bresenham-explained/timeline.json.
// Each row: current pixel, branch spoken, destination spoken, update, result spoken.
const motion = readMotionSpec(spec);

export const simulationScene = spec.scenes[5];
export const simulationStartSeconds = simulationScene.startFrame / spec.fps;
export const toSceneFrame = (seconds: number, fps: number) =>
  Math.round((seconds - simulationStartSeconds) * fps);
const cueFrame = (id: string, fps: number) =>
  Math.round((findMotionBeat(motion, id).startFrame * fps) / spec.fps);
export const completionFrame = (fps: number) =>
  cueFrame("simulation-complete", fps);
export const decisionBeats = (fps: number): DecisionBeat[] =>
  example.decisions.map((_, index) => ({
    start: cueFrame(`decision-${index + 1}-start`, fps),
    choose: cueFrame(`decision-${index + 1}-choose`, fps),
    pixel: cueFrame(`decision-${index + 1}-pixel`, fps),
    update: cueFrame(`decision-${index + 1}-update`, fps),
    settle: cueFrame(`decision-${index + 1}-settle`, fps),
  }));

export function getDecisionMotion(frame: number, fps: number) {
  const beats = decisionBeats(fps);
  const index = beats.reduce(
    (last, beat, i) => (frame >= beat.start ? i : last),
    -1,
  );
  const beat = beats[Math.max(0, index)];
  const decision = example.decisions[Math.max(0, index)];
  const complete = frame >= completionFrame(fps);
  const phase: DecisionPhase = complete
    ? "complete"
    : index < 0
      ? "idle"
      : frame < beat.choose
        ? "candidates"
        : frame < beat.pixel
          ? "decision"
          : frame < beat.update
            ? "reveal"
            : frame < beat.settle
              ? "update"
              : "settled";
  const pixelVisible = index >= 0 && frame >= beat.pixel;
  const pixelProgress = pixelVisible
    ? revealProgress(frame, beat.pixel, Math.round(fps * 0.3))
    : 0;
  const selectedPixels = example.pixels.slice(
    0,
    complete ? 8 : Math.max(1, index + 1 + Number(pixelVisible)),
  );
  return {
    index,
    beat,
    decision,
    phase,
    complete,
    pixelVisible,
    pixelProgress,
    selectedPixels,
  };
}

export const midpointFor = ([x, y]: Pixel): Pixel => [x + 1, y + 0.5];

export function simulationCamera(fps: number): CameraKeyframe[] {
  const neutral = { x: 0, y: 0, scale: 1 };
  let previous = neutral;
  const keys: CameraKeyframe[] = [{ frame: 0, ...neutral }];
  decisionBeats(fps).forEach((beat, index) => {
    const [x, y] = example.decisions[index].current;
    // A restrained push toward the active cell leaves both axes and endpoints in view.
    const next = { x: (4.5 - x) * 5, y: (y - 3) * 4, scale: 1.045 };
    keys.push(
      { frame: beat.start, ...previous },
      { frame: beat.start + Math.round(fps * 0.8), ...next },
    );
    previous = next;
  });
  keys.push(
    { frame: completionFrame(fps), ...previous },
    { frame: completionFrame(fps) + fps, ...neutral },
  );
  return keys;
}
