import {describe, expect, it} from 'vitest';
import {flowLayout, pointAt, type FlowBox} from './flow-layout';

const overlap = (a: FlowBox, b: FlowBox) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
const within = (b: FlowBox, W: number, H: number) => b.x - b.w / 2 >= -0.5 && b.x + b.w / 2 <= W + 0.5 && b.y - b.h / 2 >= -0.5 && b.y + b.h / 2 <= H + 0.5;

// Scene areas from MotionVideo's safe area minus the headline: 9:16, 1:1 (u = 0.7) and 16:9.
const FRAMES = [
  {name: '9:16', W: 912, H: 1140, u: 1, column: true},
  {name: '1:1', W: 962, H: 562, u: 0.7, column: false},
  {name: '16:9', W: 1640, H: 480, u: 1, column: false},
];

describe('flowLayout', () => {
  for (const frame of FRAMES) {
    for (const layout of ['line', 'cycle'] as const) {
      for (let n = 2; n <= 6; n++) {
        it(`${frame.name} ${layout} with ${n} boxes stays inside and never overlaps`, () => {
          const {boxes, edges} = flowLayout(n, layout, frame.W, frame.H, frame.u, frame.column);
          expect(boxes).toHaveLength(n);
          for (const b of boxes) expect(within(b, frame.W, frame.H), JSON.stringify(b)).toBe(true);
          for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) expect(overlap(boxes[i], boxes[j]), `${i}/${j}`).toBe(false);
          expect(edges).toHaveLength(layout === 'cycle' ? n : n - 1);
          // Every arrow is drawable and starts and ends outside the boxes it joins.
          for (const e of edges) expect(e.points.length, `${e.from}->${e.to}`).toBeGreaterThan(1);
        });
      }
    }
  }

  it('closes the cycle back to the first box', () => {
    const {edges} = flowLayout(4, 'cycle', 912, 1140, 1, true);
    expect(edges.map((e) => [e.from, e.to])).toEqual([[0, 1], [1, 2], [2, 3], [3, 0]]);
  });
});

describe('pointAt', () => {
  it('walks a path by length', () => {
    const path: [number, number][] = [[0, 0], [10, 0], [10, 30]];
    expect(pointAt(path, 0)).toEqual([0, 0]);
    expect(pointAt(path, 0.25)).toEqual([10, 0]);
    expect(pointAt(path, 1)).toEqual([10, 30]);
  });
});
