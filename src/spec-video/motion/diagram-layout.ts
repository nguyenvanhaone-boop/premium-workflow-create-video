/**
 * Geometry for the diagram scene: where the grid sits in the scene and where
 * grid coordinates (y up) land in screen pixels (y down). Kept free of React
 * so the placement of brackets and labels can be tested.
 */
import type {DiagramAt, DiagramItem} from './types';

export type DiagramFrame = {cell: number; ox: number; oy: number; w: number; h: number};
type Px = [number, number];

/** Cells of room kept around the grid for labels and axis arrows. */
const MARGIN = 0.7;

/**
 * Fits a w×h grid with square cells into at most width×height pixels. The
 * frame is only as tall as the grid needs, so the note sits right under it.
 */
export function diagramFrame(grid: {w: number; h: number}, width: number, height: number): DiagramFrame & {height: number} {
  const cell = Math.max(1, Math.min(width / (grid.w + 2 * MARGIN), height / (grid.h + 2 * MARGIN)));
  return {cell, ox: (width - grid.w * cell) / 2, oy: MARGIN * cell, w: grid.w, h: grid.h, height: (grid.h + 2 * MARGIN) * cell};
}

export const toPx = (f: DiagramFrame, [x, y]: DiagramAt): Px => [f.ox + x * f.cell, f.oy + (f.h - y) * f.cell];

/** Unit direction from a to b and its normal turned clockwise on screen (right of travel). */
function axes(a: Px, b: Px) {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const d: Px = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  return {d, n: [-d[1], d[0]] as Px};
}
const shift = (p: Px, n: Px, by: number): Px => [p[0] + n[0] * by, p[1] + n[1] * by];
const mid = (a: Px, b: Px): Px => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/**
 * Where a line's label goes: beside it, three quarters of the way along (the
 * middle is where diagrams usually put what the line is compared with), on
 * the upper side for lines that run left to right.
 */
export function lineLabel(f: DiagramFrame, from: DiagramAt, to: DiagramAt): Px {
  const [a, b] = [toPx(f, from), toPx(f, to)];
  const {n} = axes(a, b);
  // The clockwise normal points down for a left-to-right line, so go the other way.
  const side = n[1] > 0 ? -1 : 1;
  const along: Px = [a[0] + (b[0] - a[0]) * 0.75, a[1] + (b[1] - a[1]) * 0.75];
  return shift(along, n, side * 0.42 * f.cell);
}

/** Drawing order: areas and pixels first, then strokes, then points and words on top. */
export const LAYER = {box: 0, polygon: 0, cell: 0, line: 1, arrow: 1, measure: 1, point: 2, text: 2} as const;

/**
 * A dimension bracket for a distance: the segment moved sideways off the
 * shapes it measures, a tick at each end, and the label beyond it. An upward
 * segment gets its bracket on the right.
 */
export function measureGeometry(f: DiagramFrame, from: DiagramAt, to: DiagramAt) {
  const [a0, b0] = [toPx(f, from), toPx(f, to)];
  const {n} = axes(a0, b0);
  const [a, b] = [shift(a0, n, 0.48 * f.cell), shift(b0, n, 0.48 * f.cell)];
  const tick = 0.12 * f.cell;
  return {
    a, b,
    ticks: [[shift(a, n, -tick), shift(a, n, tick)], [shift(b, n, -tick), shift(b, n, tick)]] as [Px, Px][],
    label: shift(mid(a, b), n, 0.38 * f.cell),
  };
}

/** The average of a shape's corners, where its name is written. */
export const centroid = (points: readonly DiagramAt[]): DiagramAt =>
  [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];

/** Corners of a box given two opposite grid corners, as screen x, y, width, height. */
export function boxRect(f: DiagramFrame, from: DiagramAt, to: DiagramAt) {
  const [a, b] = [toPx(f, from), toPx(f, to)];
  return {x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1])};
}

export type Anchor = 'start' | 'middle' | 'end';
export type LabelSpot = {at: Px; anchor: Anchor};
type Rect = {x0: number; y0: number; x1: number; y1: number};

/** Average glyph width of the label face per font size (Be Vietnam Pro 600 is about 0.58 em). */
const GLYPH = 0.6;

const pointRadius = (f: DiagramFrame, u: number) => Math.max(10 * u, Math.min(22 * u, f.cell * 0.13));
const cellSize = (f: DiagramFrame) => f.cell * 0.56;

/** Where an item's label may go, best first. The first is where it always went before collisions were checked. */
function candidates(item: DiagramItem, f: DiagramFrame, u: number, size: number): LabelSpot[] {
  const gap = size * 1.15;
  const nudge = (spot: LabelSpot): LabelSpot[] => [spot, {...spot, at: [spot.at[0], spot.at[1] + gap]}, {...spot, at: [spot.at[0], spot.at[1] - gap]}];
  switch (item.type) {
    case 'point': {
      const p = toPx(f, item.at), r = pointRadius(f, u);
      const [right, left, up, down] = [p[0] + r + 10 * u, p[0] - r - 10 * u, p[1] - r - 16 * u, p[1] + r + 16 * u];
      return [{at: [right, up], anchor: 'start'}, {at: [right, down], anchor: 'start'}, {at: [left, up], anchor: 'end'}, {at: [left, down], anchor: 'end'}];
    }
    case 'cell': {
      // Above pixels in the upper half of the grid, below the rest; then beside the pixel, which reads as its own
      // label better than the far side, where it would sit between two pixels.
      const p = toPx(f, item.at), s = cellSize(f);
      const above: LabelSpot = {at: [p[0], p[1] - s / 2 - 30 * u], anchor: 'middle'};
      const below: LabelSpot = {at: [p[0], p[1] + s / 2 + 30 * u], anchor: 'middle'};
      const sides: LabelSpot[] = [{at: [p[0] + s / 2 + 12 * u, p[1]], anchor: 'start'}, {at: [p[0] - s / 2 - 12 * u, p[1]], anchor: 'end'}];
      const [near, far] = item.at[1] >= f.h / 2 ? [above, below] : [below, above];
      return [near, ...sides, far];
    }
    case 'text': return nudge({at: toPx(f, item.at), anchor: 'middle'});
    case 'line': case 'arrow': return nudge({at: lineLabel(f, item.from, item.to), anchor: 'middle'});
    case 'measure': return nudge({at: measureGeometry(f, item.from, item.to).label, anchor: 'middle'});
    case 'polygon': return nudge({at: toPx(f, centroid(item.points)), anchor: 'middle'});
    case 'box': {
      const r = boxRect(f, item.from, item.to);
      return [{at: [r.x + 16 * u, r.y + 34 * u], anchor: 'start'}, {at: [r.x + 16 * u, r.y + r.h - 34 * u], anchor: 'start'}];
    }
  }
}

const labelRect = ({at, anchor}: LabelSpot, text: string, size: number): Rect => {
  const w = [...text].length * size * GLYPH;
  const x0 = anchor === 'start' ? at[0] : anchor === 'end' ? at[0] - w : at[0] - w / 2;
  return {x0, y0: at[1] - size * 0.55, x1: x0 + w, y1: at[1] + size * 0.55};
};
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** Labels with the fewest places to go are placed first: words and measurements before points and pixels. */
const FLEXIBILITY = {text: 0, measure: 0, line: 1, arrow: 1, box: 1, polygon: 1, point: 2, cell: 2} as const;

/**
 * A spot for every label so that none covers another label, a pixel, a point
 * or a measuring bracket: each takes its first free candidate, or the least
 * covered one when all are taken.
 */
export function placeLabels(items: readonly DiagramItem[], f: DiagramFrame, u: number, size: number): (LabelSpot | null)[] {
  const taken: Rect[] = items.flatMap((item) => {
    if (item.type === 'cell') { const p = toPx(f, item.at), h = cellSize(f) / 2; return [{x0: p[0] - h, y0: p[1] - h, x1: p[0] + h, y1: p[1] + h}]; }
    if (item.type === 'point') { const p = toPx(f, item.at), r = pointRadius(f, u); return [{x0: p[0] - r, y0: p[1] - r, x1: p[0] + r, y1: p[1] + r}]; }
    if (item.type === 'measure') {
      const {a, b} = measureGeometry(f, item.from, item.to), t = 0.12 * f.cell;
      return [{x0: Math.min(a[0], b[0]) - t, y0: Math.min(a[1], b[1]) - t, x1: Math.max(a[0], b[0]) + t, y1: Math.max(a[1], b[1]) + t}];
    }
    return [];
  });
  const width = 2 * f.ox + f.w * f.cell;
  const spots: (LabelSpot | null)[] = items.map(() => null);
  const order = items.map((item, i) => i).sort((a, b) => FLEXIBILITY[items[a].type] - FLEXIBILITY[items[b].type] || a - b);
  for (const i of order) {
    const item = items[i];
    if (!item.label) continue;
    const options = candidates(item, f, u, size);
    const cost = (spot: LabelSpot) => {
      const rect = labelRect(spot, item.label!, size);
      // Running off the side of the frame counts like covering everything it sticks out by.
      const out = Math.max(0, -rect.x0) + Math.max(0, rect.x1 - width);
      return taken.reduce((sum, r) => sum + overlap(rect, r), 0) + out * size * 10;
    };
    const best = options.find((spot) => cost(spot) === 0) ?? options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
    taken.push(labelRect(best, item.label, size));
    spots[i] = best;
  }
  return spots;
}
