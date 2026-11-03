import {describe, expect, it} from 'vitest';
import {boxRect, diagramFrame, lineLabel, measureGeometry, toPx} from './diagram-layout';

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

  it('turns any two opposite corners into one box', () => {
    expect(boxRect(f, [4, 3], [1, 1])).toEqual(boxRect(f, [1, 1], [4, 3]));
    expect(boxRect(f, [1, 1], [4, 3]).w).toBeCloseTo(3 * f.cell);
  });
});
