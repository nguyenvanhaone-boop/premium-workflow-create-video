/**
 * Geometry of the flow scene, kept free of React so it can be tested: where
 * each box goes and the path of each arrow, trimmed so it starts and ends at
 * the box edges. Coordinates are px inside a W × H area.
 */
export type FlowBox = {x: number; y: number; w: number; h: number};
export type FlowEdge = {from: number; to: number; points: [number, number][]};

const inside = ([x, y]: [number, number], b: FlowBox, margin: number) =>
  Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(y - b.y) < b.h / 2 + margin;

/** Keeps the part of a path between leaving box `a` and entering box `b`. */
function trim(points: [number, number][], a: FlowBox, b: FlowBox, margin: number) {
  let start = 0, end = points.length - 1;
  while (start < points.length && inside(points[start], a, margin)) start++;
  while (end >= 0 && inside(points[end], b, margin)) end--;
  return end - start >= 1 ? points.slice(start, end + 1) : [];
}

const line = ([x1, y1]: [number, number], [x2, y2]: [number, number], steps = 40) =>
  Array.from({length: steps + 1}, (_, i) => [x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps] as [number, number]);

/**
 * `line`: one direction. Tall frames stack the boxes in a column; wide and
 * square frames use a row, or a snake of two rows for more than four boxes.
 * `cycle`: boxes on an ellipse, and the last arrow returns to the first box.
 */
export function flowLayout(n: number, layout: 'line' | 'cycle', W: number, H: number, u: number, column: boolean) {
  const boxes: FlowBox[] = [];
  let vertical = false;
  const margin = 10 * u;
  if (layout === 'cycle') {
    let w = Math.min((column ? 420 : 360) * u, W * 0.42);
    let h = Math.min(150 * u, H / 3.2);
    let rx = 0, ry = 0;
    const place = () => {
      rx = (W - w) / 2; ry = (H - h) / 2;
      boxes.length = 0;
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
        boxes.push({x: W / 2 + rx * Math.cos(a), y: H / 2 + ry * Math.sin(a), w, h});
      }
    };
    // Neighbours on the ellipse need room for an arrow between them: shrink the boxes until they have it.
    const room = 48 * u;
    const crowded = () => boxes.some((a, i) => boxes.some((b, j) => j > i
      && Math.abs(a.x - b.x) - (a.w + b.w) / 2 < room && Math.abs(a.y - b.y) - (a.h + b.h) / 2 < room));
    place();
    for (let k = 0; k < 30 && crowded(); k++) { w *= 0.94; h = Math.max(h * 0.97, 96 * u); place(); }
    const edges: FlowEdge[] = boxes.map((_, i) => {
      const j = (i + 1) % n;
      const a0 = -Math.PI / 2 + (2 * Math.PI * i) / n;
      const a1 = a0 + (2 * Math.PI) / n;
      // An arc a little outside the ellipse so it bows around the boxes instead of cutting through them.
      const arc = Array.from({length: 61}, (_, k) => {
        const a = a0 + ((a1 - a0) * k) / 60;
        return [W / 2 + rx * 1.04 * Math.cos(a), H / 2 + ry * 1.04 * Math.sin(a)] as [number, number];
      });
      return {from: i, to: j, points: trim(arc, boxes[i], boxes[j], margin)};
    });
    return {boxes, edges, vertical};
  }
  if (column) {
    const gap = 70 * u;
    const h = Math.min(170 * u, (H - gap * (n - 1)) / n);
    const w = Math.min(W, 800 * u);
    const top = (H - (h * n + gap * (n - 1))) / 2;
    for (let i = 0; i < n; i++) boxes.push({x: W / 2, y: top + h / 2 + i * (h + gap), w, h});
  } else {
    const cols = n > 4 ? Math.ceil(n / 2) : n;
    const rows = Math.ceil(n / cols);
    const gapX = 100 * u, gapY = 90 * u;
    const w = Math.min(360 * u, (W - gapX * (cols - 1)) / cols);
    const h = Math.min((rows === 1 ? 320 : 210) * u, (H - gapY * (rows - 1)) / rows);
    vertical = h >= 230 * u;
    const left = (W - (w * cols + gapX * (cols - 1))) / 2;
    const top = (H - (h * rows + gapY * (rows - 1))) / 2;
    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols);
      // Snake: the second row runs right to left so every arrow stays short.
      const c = r % 2 === 0 ? i % cols : cols - 1 - (i % cols);
      boxes.push({x: left + w / 2 + c * (w + gapX), y: top + h / 2 + r * (h + gapY), w, h});
    }
  }
  const edges: FlowEdge[] = boxes.slice(1).map((b, k) => ({from: k, to: k + 1, points: trim(line([boxes[k].x, boxes[k].y], [b.x, b.y]), boxes[k], b, margin)}));
  return {boxes, edges, vertical};
}

/** Point at fraction `f` (0..1) of a path's length. */
export function pointAt(points: [number, number][], f: number): [number, number] {
  if (points.length < 2) return points[0] ?? [0, 0];
  const lengths = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  let left = Math.max(0, Math.min(1, f)) * lengths.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] ? Math.min(1, left / lengths[i]) : 0;
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * t, points[i][1] + (points[i + 1][1] - points[i][1]) * t];
    }
    left -= lengths[i];
  }
  return points[points.length - 1];
}
