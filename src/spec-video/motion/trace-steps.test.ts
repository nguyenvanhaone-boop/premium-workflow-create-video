import {describe, expect, it} from 'vitest';
import {TRACE_ALGORITHMS, TRACE_CODE, traceInputLabel, traceSteps, type TraceStep} from './trace-steps';
import {SAMPLE_VISUALS} from './samples';

const last = (steps: TraceStep[]) => steps[steps.length - 1];
const array = (step: TraceStep) => step.rows[0].map((c) => Number(c.text));

describe('traceSteps', () => {
  it('only points at code lines and cells that exist', () => {
    const inputs = {values: [7, 3, 9, 1, 5, 12], target: 9, s: 'abc', t: 'ahbgdc'};
    for (const algorithm of TRACE_ALGORITHMS) {
      const sorted = algorithm === 'binary-search' || algorithm === 'two-sum' ? {...inputs, values: [1, 3, 5, 7, 9, 12], target: algorithm === 'two-sum' ? 14 : 9} : inputs;
      const steps = traceSteps(algorithm, sorted);
      expect(steps.length, algorithm).toBeGreaterThan(2);
      for (const step of steps) {
        expect(step.line).toBeGreaterThanOrEqual(1);
        expect(step.line).toBeLessThanOrEqual(TRACE_CODE[algorithm].length);
        for (const p of step.pointers) expect(p.index).toBeLessThan(step.rows[p.row].length);
      }
    }
  });

  it('ends each run with the textbook answer', () => {
    expect(last(traceSteps('binary-search', {values: [2, 5, 8, 12, 16, 23, 38, 56], target: 23})).note).toBe('a[5] = 23: tìm thấy');
    expect(last(traceSteps('binary-search', {values: [2, 5, 8, 12], target: 6})).line).toBe(11);
    expect(last(traceSteps('linear-search', {values: [4, 8, 1, 6], target: 1})).note).toBe('Tìm thấy 1 ở vị trí 2');
    expect(last(traceSteps('find-max', {values: [4, 8, 1, 6]})).note).toBe('Lớn nhất là 8');
    expect(last(traceSteps('two-sum', {values: [1, 3, 4, 6, 9], target: 10})).note).toBe('Tổng bằng 10: trả về (0, 4)');
    expect(array(last(traceSteps('reverse', {values: [1, 2, 3, 4, 5]})))).toEqual([5, 4, 3, 2, 1]);
    expect(array(last(traceSteps('bubble-sort', {values: [5, 1, 4, 2, 8]})))).toEqual([1, 2, 4, 5, 8]);
    expect(last(traceSteps('is-subsequence', {s: 'abc', t: 'ahbgdc'})).note).toContain('Đúng');
    expect(last(traceSteps('is-subsequence', {s: 'axc', t: 'ahbgdc'})).note).toContain('Sai');
  });

  it('keeps cell ids through swaps so the renderer can slide them', () => {
    const steps = traceSteps('reverse', {values: [1, 2, 3, 4]});
    expect(last(steps).rows[0].map((c) => c.id)).toEqual([3, 2, 1, 0]);
  });

  it('runs the preview sample', () => {
    const v = SAMPLE_VISUALS.trace;
    if (v.kind !== 'trace') throw new Error('sample kind');
    expect(traceSteps(v.algorithm, v).length).toBeGreaterThan(3);
  });
});

describe('bresenham trace', () => {
  const steps = traceSteps('bresenham', {values: [0, 0, 7, 3]});
  const end = steps[steps.length - 1];

  it('plots the textbook pixels with integer decisions', () => {
    expect(end.raster!.pixels).toEqual([[0, 0], [1, 0], [2, 1], [3, 1], [4, 2], [5, 2], [6, 3], [7, 3]]);
    expect(steps[1].vars).toBe('dx = 7, dy = 3, p = -1');
    expect(end.note).toContain('8 pixel');
  });

  it('shows the two candidates of the next column and picks the one plotted next', () => {
    const decisions = steps.filter((s) => s.raster?.candidates);
    expect(decisions).toHaveLength(7);
    for (const d of decisions) {
      const [x, y] = d.raster!.current!;
      expect(d.raster!.candidates).toEqual([[x + 1, y], [x + 1, y + 1]]);
      // The chosen candidate is the pixel the run plots next.
      const next = end.raster!.pixels.findIndex(([px]) => px === x + 1);
      expect(d.raster!.chosen).toEqual(end.raster!.pixels[next]);
    }
    // Every decision line is one the code actually has.
    expect(decisions.every((d) => TRACE_CODE.bresenham[d.line - 1].includes('p +='))).toBe(true);
  });

  it('labels the input as the two end points', () => {
    expect(traceInputLabel('bresenham', {values: [1, 2, 6, 4]})).toBe('(1, 2) → (6, 4)');
  });
});

