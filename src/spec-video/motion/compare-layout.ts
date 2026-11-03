import type {CompareVisual} from './types';

/**
 * Average glyph width per font size, measured on Vietnamese copy: Be Vietnam Pro
 * at weights 600–800 runs up to 0.58 em a character, Patrick Hand about 0.42.
 * Erring wide only costs a slightly smaller font; erring narrow overlaps rows.
 */
export const GLYPH = {sans: 0.6, hand: 0.46};

/** Deterministic line budget using an average glyph width. */
function lines(text: string, width: number, fontSize: number, glyph: number) {
  const capacity = Math.max(1, Math.floor(width / (fontSize * glyph)));
  let count = 1, used = 0;
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (used && used + 1 + word.length > capacity) { count++; used = 0; }
    const length = word.length + (used ? 1 : 0);
    count += Math.floor((length - 1) / capacity);
    used = (used + length - 1) % capacity + 1;
  }
  return count;
}

/** Geometry in scene units, independent of resolution and render order. */
export function compareLayout(v: CompareVisual, width: number, height: number, portrait: boolean, glyph = GLYPH.sans) {
  const pairs = Array.from({length: Math.max(v.left.items.length, v.right.items.length)}, (_, i) => ({left: v.left.items[i], right: v.right.items[i]}));
  const longest = Math.max(v.left.label.length, v.right.label.length, ...pairs.flatMap((p) => [p.left?.length ?? 0, p.right?.length ?? 0]));
  const stacked = portrait && longest > 32;
  // Keep structural spacing compact so the largest valid brief still has a
  // readable 20-unit body font before any adaptive reduction is necessary.
  const gap = 80, pad = stacked ? 14 : 18, rowGap = stacked ? 4 : 8, titleGap = 16;
  const panelWidth = stacked ? width : (width - gap) / 2;
  const textWidth = Math.max(1, panelWidth - pad * 2 - 42);
  let font = 40;
  const measure = () => {
    const headlineFont = font * 1.65;
    const labelFont = font * 1.18;
    const headlineHeight = lines(v.headline, width, headlineFont, glyph) * headlineFont * 1.08;
    const labelHeight = (label: string) => lines(label, panelWidth - 2 * pad, labelFont, glyph) * labelFont * 1.2 + 18;
    const headerHeight = Math.max(labelHeight(v.left.label), labelHeight(v.right.label));
    const leftHeaderHeight = stacked ? labelHeight(v.left.label) : headerHeight;
    const rightHeaderHeight = stacked ? labelHeight(v.right.label) : headerHeight;
    const rowHeight = (text: string) => Math.max(28, lines(text, textWidth, font, glyph) * font * 1.3) + 8;
    const leftRowHeights = v.left.items.map(rowHeight);
    const rightRowHeights = v.right.items.map(rowHeight);
    const rowHeights = pairs.map((_, i) => Math.max(leftRowHeights[i] ?? 0, rightRowHeights[i] ?? 0));
    const panel = (rows: number[], header: number) => pad * 2 + header +
      rows.reduce((sum, h) => sum + h, 0) + Math.max(0, rows.length - 1) * rowGap;
    const leftPanelHeight = panel(stacked ? leftRowHeights : rowHeights, leftHeaderHeight);
    const rightPanelHeight = panel(stacked ? rightRowHeights : rowHeights, rightHeaderHeight);
    const panelHeight = Math.max(leftPanelHeight, rightPanelHeight);
    const boardHeight = stacked ? leftPanelHeight + rightPanelHeight + gap : panelHeight;
    return {headlineFont, labelFont, headlineHeight, headerHeight, leftHeaderHeight, rightHeaderHeight, rowHeights, leftRowHeights, rightRowHeights,
      leftPanelHeight, rightPanelHeight, panelHeight, boardHeight, totalHeight: headlineHeight + titleGap + boardHeight};
  };
  let measured = measure();
  // Fit all copy; never truncate rows or change the source pair ordering.
  for (let attempt = 0; measured.totalHeight > height && attempt < 80; attempt++) {
    font *= 0.95;
    measured = measure();
  }
  return {...measured, pairs, stacked, width, panelWidth, font, gap, pad, rowGap, titleGap};
}

/** Reserve the final 30% for reading, including short scenes. */
export function compareTiming(durationFrames: number, fps: number, rows: number) {
  const finish = Math.max(1, Math.floor(durationFrames * 0.7));
  const enter = Math.max(1, Math.min(Math.round(fps * 0.6), Math.floor(finish * 0.25)));
  const left = 0;
  const right = Math.floor(enter * 0.2);
  const vs = Math.floor(enter * 0.65);
  const first = Math.min(finish - enter, right + enter);
  const last = Math.max(first, finish - enter);
  const pairs = Array.from({length: rows}, (_, i) => Math.round(first + (rows > 1 ? (last - first) * i / (rows - 1) : 0)));
  return {left, right, vs, enter, pairs, finish};
}
