/**
 * Geometry for the diagram scene: where the grid sits in the scene and where
 * grid coordinates (y up) land in screen pixels (y down). Kept free of React
 * so the placement of brackets and labels can be tested.
 */
import type {DiagramAt} from './types';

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
export const LAYER = {box: 0, cell: 0, line: 1, arrow: 1, measure: 1, point: 2, text: 2} as const;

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

/** Corners of a box given two opposite grid corners, as screen x, y, width, height. */
export function boxRect(f: DiagramFrame, from: DiagramAt, to: DiagramAt) {
  const [a, b] = [toPx(f, from), toPx(f, to)];
  return {x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(b[0] - a[0]), h: Math.abs(b[1] - a[1])};
}
