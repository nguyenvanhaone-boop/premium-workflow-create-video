/**
 * The steps of a sorting algorithm, computed here rather than by the model so
 * the animation is always a correct run. The sort scene replays these steps:
 * each one compares or swaps two positions, or marks a position as final.
 */
export type SortAlgorithm = 'bubble' | 'selection' | 'insertion';

export type SortStep =
  | {op: 'compare'; a: number; b: number}
  | {op: 'swap'; a: number; b: number}
  | {op: 'sorted'; at: number[]};

export function sortSteps(values: readonly number[], algorithm: SortAlgorithm): SortStep[] {
  const arr = [...values];
  const n = arr.length;
  const steps: SortStep[] = [];
  const swap = (a: number, b: number) => { [arr[a], arr[b]] = [arr[b], arr[a]]; steps.push({op: 'swap', a, b}); };
  const range = (from: number, to: number) => Array.from({length: Math.max(0, to - from)}, (_, i) => from + i);

  if (algorithm === 'bubble') {
    for (let pass = 0; pass < n - 1; pass++) {
      let swapped = false;
      for (let j = 0; j < n - 1 - pass; j++) {
        steps.push({op: 'compare', a: j, b: j + 1});
        if (arr[j] > arr[j + 1]) { swap(j, j + 1); swapped = true; }
      }
      // A pass without swaps means the rest is already in order.
      if (!swapped) { steps.push({op: 'sorted', at: range(0, n - pass)}); return steps; }
      steps.push({op: 'sorted', at: [n - 1 - pass]});
    }
    steps.push({op: 'sorted', at: [0]});
  } else if (algorithm === 'selection') {
    for (let i = 0; i < n - 1; i++) {
      let min = i;
      for (let j = i + 1; j < n; j++) {
        steps.push({op: 'compare', a: min, b: j});
        if (arr[j] < arr[min]) min = j;
      }
      if (min !== i) swap(i, min);
      steps.push({op: 'sorted', at: [i]});
    }
    steps.push({op: 'sorted', at: [n - 1]});
  } else {
    // Insertion by adjacent swaps: the new value walks left until it fits.
    for (let i = 1; i < n; i++) {
      for (let j = i; j > 0; j--) {
        steps.push({op: 'compare', a: j - 1, b: j});
        if (arr[j - 1] > arr[j]) swap(j - 1, j); else break;
      }
    }
    steps.push({op: 'sorted', at: range(0, n)});
  }
  return steps;
}

/**
 * Frame at which each step starts, spread over [from, to). When there are too
 * many steps for the scene, comparisons that lead to no swap are dropped first
 * so the swaps, which carry the idea, keep a readable pace.
 */
export function scheduleSteps(steps: readonly SortStep[], from: number, to: number) {
  const weight = (s: SortStep) => (s.op === 'swap' ? 1.6 : s.op === 'compare' ? 1 : 0.5);
  const span = Math.max(1, to - from);
  // `index` is the step's place in the full run, so counters stay true when steps are skipped.
  let kept = steps.map((step, index) => ({step, index}));
  const total = (list: typeof kept) => list.reduce((sum, k) => sum + weight(k.step), 0);
  if (span / total(kept) < 6) kept = kept.filter(({step, index}) => step.op !== 'compare' || steps[index + 1]?.op === 'swap');
  if (span / total(kept) < 4) kept = kept.filter(({step}) => step.op !== 'compare');
  const unit = Math.min(18, span / total(kept));
  let at = from;
  return kept.map(({step, index}) => {
    const start = at;
    at += weight(step) * unit;
    return {step, index, start, length: weight(step) * unit};
  });
}
