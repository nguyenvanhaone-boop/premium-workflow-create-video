import {describe, expect, it} from 'vitest';
import {scheduleSteps, sortSteps, type SortAlgorithm, type SortStep} from './sort-steps';

const replay = (values: number[], steps: SortStep[]) => {
  const arr = [...values];
  const sorted = new Set<number>();
  for (const s of steps) {
    if (s.op === 'swap') [arr[s.a], arr[s.b]] = [arr[s.b], arr[s.a]];
    if (s.op === 'sorted') s.at.forEach((i) => sorted.add(i));
  }
  return {arr, sorted};
};

const ALGORITHMS: SortAlgorithm[] = ['bubble', 'selection', 'insertion'];

describe('sortSteps', () => {
  it('ends sorted, with every position marked final, for many inputs', () => {
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) % 99 + 1;
    for (const algorithm of ALGORITHMS) {
      for (let run = 0; run < 200; run++) {
        const values = Array.from({length: 4 + (run % 5)}, rand);
        const {arr, sorted} = replay(values, sortSteps(values, algorithm));
        expect(arr, `${algorithm} ${values}`).toEqual([...values].sort((a, b) => a - b));
        expect(sorted.size).toBe(values.length);
      }
    }
  });

  it('only compares and swaps neighbours in bubble and insertion sort', () => {
    for (const algorithm of ['bubble', 'insertion'] as const) {
      for (const s of sortSteps([5, 1, 4, 2, 8], algorithm)) if (s.op !== 'sorted') expect(Math.abs(s.a - s.b)).toBe(1);
    }
  });

  it('follows the textbook bubble sort on a known input', () => {
    const swaps = sortSteps([5, 1, 4, 2, 8], 'bubble').filter((s) => s.op === 'swap').map((s) => s.op === 'swap' && [s.a, s.b]);
    // Pass 1: [1,5,4,2,8] → [1,4,5,2,8] → [1,4,2,5,8]; pass 2: [1,2,4,5,8].
    expect(swaps).toEqual([[0, 1], [1, 2], [2, 3], [1, 2]]);
  });

  it('stops bubble sort after a pass without swaps', () => {
    const steps = sortSteps([1, 2, 3, 4], 'bubble');
    expect(steps.filter((s) => s.op === 'compare')).toHaveLength(3);
    expect(steps[steps.length - 1]).toEqual({op: 'sorted', at: [0, 1, 2, 3]});
  });
});

describe('scheduleSteps', () => {
  it('fits every step inside the window, in order', () => {
    const plan = scheduleSteps(sortSteps([7, 3, 9, 1, 5, 2], 'bubble'), 20, 240);
    expect(plan[0].start).toBe(20);
    const last = plan[plan.length - 1];
    expect(last.start + last.length).toBeLessThanOrEqual(240.001);
    for (let i = 1; i < plan.length; i++) expect(plan[i].start).toBeGreaterThan(plan[i - 1].start);
  });

  it('keeps every swap when a short scene drops idle comparisons', () => {
    const steps = sortSteps([8, 7, 6, 5, 4, 3, 2, 1], 'bubble');
    const plan = scheduleSteps(steps, 0, 120);
    expect(plan.filter((p) => p.step.op === 'swap')).toHaveLength(steps.filter((s) => s.op === 'swap').length);
    const last = plan[plan.length - 1];
    expect(last.start + last.length).toBeLessThanOrEqual(120.001);
  });
});
