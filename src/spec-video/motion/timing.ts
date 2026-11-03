/**
 * When each item of a scene appears. Items with a `cue` appear when that phrase
 * is spoken (word timestamps from public/<slug>/timeline.json); the rest are
 * spread evenly over the first 70% of the scene so they are all on screen
 * before the narration moves on.
 */
import type {Word} from './types';

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Seconds at which `cue` starts within [from, to), or null when it is not spoken there. */
export function findCue(words: readonly Word[], cue: string, from: number, to: number): number | null {
  const target = fold(cue).split(' ').filter(Boolean);
  if (!target.length) return null;
  const spoken = words.filter((w) => w.start >= from - 0.05 && w.start < to).map((w) => ({...w, folded: fold(w.word)}));
  for (let i = 0; i + target.length <= spoken.length; i++) {
    if (target.every((part, k) => spoken[i + k].folded === part)) return spoken[i].start;
  }
  return null;
}

/**
 * Frame (relative to the scene start) at which each item appears.
 * Cued items keep their spoken order: a cue found earlier than the previous
 * item is ignored, so items never appear out of order. The first item never
 * waits for its cue: a scene that opens empty for seconds looks broken.
 */
export function itemFrames(
  items: readonly {cue?: string}[],
  scene: {startFrame: number; durationFrames: number},
  words: readonly Word[],
  fps: number,
  lead = 6,
): number[] {
  const from = scene.startFrame / fps;
  const to = (scene.startFrame + scene.durationFrames) / fps;
  const first = Math.min(18, Math.round(scene.durationFrames * 0.15));
  const span = Math.max(1, scene.durationFrames * 0.7 - first);
  let previous = -1;
  return items.map((item, i) => {
    const even = Math.round(first + (items.length > 1 ? (span * i) / (items.length - 1) : 0));
    const at = item.cue ? findCue(words, item.cue, from, to) : null;
    const cued = at === null ? null : Math.max(0, Math.round((at - from) * fps) - lead);
    const timed = cued !== null && cued > previous ? cued : Math.max(even, previous + 4);
    const frame = i === 0 ? Math.min(timed, first) : timed;
    previous = Math.min(frame, scene.durationFrames - 1);
    return previous;
  });
}
