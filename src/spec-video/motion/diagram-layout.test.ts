import {describe, expect, it} from 'vitest';
import {boxRect, centroid, diagramFrame, lineLabel, measureGeometry, placeLabels, toPx} from './diagram-layout';
import type {DiagramItem} from './types';

describe('diagram layout', () => {
  const f = diagramFrame({w: 6, h: 4}, 900, 2000);

  it('fits the grid by width, centres it and is only as tall as it needs', () => {
    expect(f.cell).toBeCloseTo(900 / 7.4);
    expect(f.ox * 2 + 6 * f.cell).toBeCloseTo(900);
    expect(f.height).toBeCloseTo(5.4 * f.cell);
    expect(diagramFrame({w: 6, h: 4}, 2000, 540).cell).toBeCloseTo(540 / 5.4);
  });

  it('puts y up: the origin is the bottom-left corner', () => {
    expect(toPx(f, [0, 0])).toEqual([f.ox, f.oy + 4 * f.cell]);
    expect(toPx(f, [6, 4])).toEqual([f.ox + 6 * f.cell, f.oy]);
  });

  it('opens an upward distance bracket to its right, with the label beyond it', () => {
    const m = measureGeometry(f, [3, 1], [3, 1.7]);
    const x = toPx(f, [3, 1])[0];
    expect(m.a[0]).toBeCloseTo(x + 0.48 * f.cell);
    expect(m.b[0]).toBeCloseTo(m.a[0]);
    expect(m.label[0]).toBeGreaterThan(m.a[0]);
    expect(m.ticks.every(([p, q]) => Math.abs(p[1] - q[1]) < 1e-9)).toBe(true);
  });

  it('labels a left-to-right line above it, three quarters along', () => {
    const [x, y] = lineLabel(f, [0, 0.5], [6, 2.9]);
    const on = toPx(f, [4.5, 0.5 + 2.4 * 0.75]);
    expect(x).toBeLessThan(on[0] + f.cell);
    expect(y).toBeLessThan(on[1]);
  });

  it('names a shape at its centre', () => {
    expect(centroid([[0, 0], [4, 0], [4, 4], [0, 4]])).toEqual([2, 2]);
    const spots = placeLabels([{type: 'polygon', points: [[0, 0], [4, 0], [4, 3]], label: 'tam giác'}], f, 1, 38);
    expect(spots[0]!.at).toEqual(toPx(f, [8 / 3, 1]));
  });

  it('turns any two opposite corners into one box', () => {
    expect(boxRect(f, [4, 3], [1, 1])).toEqual(boxRect(f, [1, 1], [4, 3]));
    expect(boxRect(f, [1, 1], [4, 3]).w).toBeCloseTo(3 * f.cell);
  });

  describe('labels', () => {
    const size = 38;
    const box = (spot: {at: [number, number]; anchor: string}, text: string) => {
      const w = [...text].length * size * 0.6;
      const x0 = spot.anchor === 'start' ? spot.at[0] : spot.anchor === 'end' ? spot.at[0] - w : spot.at[0] - w / 2;
      return {x0, x1: x0 + w, y0: spot.at[1] - size * 0.55, y1: spot.at[1] + size * 0.55};
    };
    const clear = (items: DiagramItem[], frame = diagramFrame({w: 5, h: 5}, 900, 2000)) => {
      const spots = placeLabels(items, frame, 1, size);
      const rects = items.flatMap((item, i) => (item.label && spots[i] ? [box(spots[i]!, item.label)] : []));
      return {spots, rects, width: 2 * frame.ox + frame.w * frame.cell};
    };
    const hit = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

    it('keeps labels of neighbouring pixels apart (from a production video)', () => {
      const items: DiagramItem[] = [
        {type: 'cell', at: [2, 1], style: 'fill', label: 'Pixel hiện tại'},
        {type: 'cell', at: [3, 1], style: 'outline', label: 'Lựa chọn 1 (y)'},
        {type: 'cell', at: [3, 2], style: 'outline', label: 'Lựa chọn 2 (y+1)'},
        {type: 'arrow', from: [2, 1], to: [3, 1]},
      ];
      const {spots, rects, width} = clear(items);
      expect(rects.every((a, i) => rects.every((b, j) => i === j || !hit(a, b)))).toBe(true);
      expect(rects.every((r) => r.x0 >= 0 && r.x1 <= width)).toBe(true);
      // The first pixel keeps its usual spot under it; its neighbour moves beside itself.
      expect(spots[0]!.anchor).toBe('middle');
      expect(spots[1]!.anchor).toBe('start');
      expect(spots[3]).toBeNull();
    });

    it('places measurements before pixels so a distance label never moves', () => {
      const items: DiagramItem[] = [
        {type: 'line', from: [0, 0.5], to: [6, 2.9], label: 'đường lý tưởng'},
        {type: 'cell', at: [3, 2], style: 'outline', label: 'trên'},
        {type: 'cell', at: [3, 1], style: 'outline', label: 'dưới'},
        {type: 'measure', from: [3, 1.7], to: [3, 2], label: 'd₂'},
        {type: 'measure', from: [3, 1], to: [3, 1.7], label: 'd₁'},
      ];
      const f = diagramFrame({w: 6, h: 4}, 900, 2000);
      const {spots, rects} = clear(items, f);
      expect(spots[3]!.at).toEqual(measureGeometry(f, [3, 1.7], [3, 2]).label);
      expect(rects.every((a, i) => rects.every((b, j) => i === j || !hit(a, b)))).toBe(true);
    });
  });
});

