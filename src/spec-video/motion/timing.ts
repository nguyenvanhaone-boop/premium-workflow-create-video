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

/**
 * The narration's own words, timed by the voice. Whisper misspells names
 * ("Riley" for Rayleigh) and writes numbers as digits, so captions and cues
 * use the script: each script word that matches a heard word (accents and
 * punctuation ignored) takes its timing, and the words between two matches
 * share the time between them. A scene whose words barely match keeps what
 * Whisper heard.
 */
export function scriptWords(
  scenes: readonly {startFrame: number; durationFrames: number; audioSegment?: {text: string}}[],
  heard: readonly Word[],
  fps: number,
): Word[] {
  const out: Word[] = [];
  for (const scene of scenes) {
    const from = scene.startFrame / fps, to = (scene.startFrame + scene.durationFrames) / fps;
    const said = heard.filter((w) => w.start >= from - 0.02 && w.start < to - 0.02);
    const script = (scene.audioSegment?.text || '').split(/\s+/).filter(Boolean);
    if (!said.length || !script.length) { out.push(...said); continue; }
    const a = script.map(fold), b = said.map((w) => fold(w.word));
    // Longest common subsequence: which script word is which heard word.
    const lcs = Array.from({length: a.length + 1}, () => new Array<number>(b.length + 1).fill(0));
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
      lcs[i][j] = a[i] && a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
    const match = new Array<number>(a.length).fill(-1);
    for (let i = 0, j = 0; i < a.length && j < b.length;) {
      if (a[i] && a[i] === b[j]) { match[i] = j; i++; j++; } else if (lcs[i + 1][j] >= lcs[i][j + 1]) i++; else j++;
    }
    if (lcs[0][0] < script.length * 0.4) { out.push(...said); continue; }
    for (let i = 0; i < script.length;) {
      if (match[i] >= 0) { out.push({word: script[i], start: said[match[i]].start, end: said[match[i]].end}); i++; continue; }
      // A run of unmatched script words fills the gap between the matched words around it.
      let k = i;
      while (k < script.length && match[k] < 0) k++;
      const start = i > 0 ? said[match[i - 1]].end : said[0].start;
      const end = k < script.length ? said[match[k]].start : said[said.length - 1].end;
      const step = Math.max(0.05, end - start) / (k - i);
      for (let n = i; n < k; n++) out.push({word: script[n], start: start + (n - i) * step, end: start + (n - i + 1) * step});
      i = k;
    }
  }
  return out;
}
