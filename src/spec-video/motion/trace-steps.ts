/**
 * Step-by-step runs of a few textbook algorithms for the trace scene: each step
 * says which code line runs, where every pointer is, what the array holds and
 * what the variables are. The runs are computed here, never by the model, so
 * the code, the pointers and the numbers on screen always agree.
 */

export const TRACE_ALGORITHMS = ['linear-search', 'binary-search', 'find-max', 'two-sum', 'reverse', 'bubble-sort', 'is-subsequence', 'bresenham'] as const;
export type TraceAlgorithm = (typeof TRACE_ALGORITHMS)[number];

/** A cell keeps its id when it moves (swaps), so the renderer can slide it. */
export type TraceCell = {id: number; text: string};
/** active: being looked at · match: equal / condition true · found: the answer · done: final place · dim: ruled out. */
export type TraceTone = 'active' | 'match' | 'found' | 'done' | 'dim';
export type TracePointer = {name: string; row: number; index: number};
export type TraceStep = {
  /** 1-based line of TRACE_CODE[algorithm] that runs in this step. */
  line: number;
  rows: TraceCell[][];
  pointers: TracePointer[];
  /** Tone of a cell by `${row}:${index}` (its position, not its id). */
  tones: Record<string, TraceTone>;
  /** Variables after the step, e.g. "lo = 0, hi = 5, mid = 2". */
  vars: string;
  /** What the step does, in plain Vietnamese. */
  note: string;
  /**
   * Bresenham only: the pixels plotted so far, the one just plotted, and the
   * two pixels the next column chooses between (its decision step).
   */
  raster?: {pixels: [number, number][]; current?: [number, number]; candidates?: [number, number][]; chosen?: [number, number]};
};

export type TraceInput = {values?: number[]; target?: number; s?: string; t?: string};

export const TRACE_META: Record<TraceAlgorithm, {name: string; time: string; space: string}> = {
  'linear-search': {name: 'Tìm kiếm tuyến tính', time: 'O(n)', space: 'O(1)'},
  'binary-search': {name: 'Tìm kiếm nhị phân', time: 'O(log n)', space: 'O(1)'},
  'find-max': {name: 'Tìm giá trị lớn nhất', time: 'O(n)', space: 'O(1)'},
  'two-sum': {name: 'Hai con trỏ: tổng bằng target', time: 'O(n)', space: 'O(1)'},
  'reverse': {name: 'Đảo ngược mảng', time: 'O(n)', space: 'O(1)'},
  'bubble-sort': {name: 'Bubble sort', time: 'O(n²)', space: 'O(1)'},
  'is-subsequence': {name: 'Kiểm tra dãy con', time: 'O(n)', space: 'O(1)'},
  'bresenham': {name: 'Bresenham vẽ đoạn thẳng', time: 'O(Δx)', space: 'O(1)'},
};

/** A line for Bresenham from `values` = [x0, y0, x1, y1], with 0 ≤ Δy ≤ Δx (the server repairs anything else). */
export function bresenhamLine(values: number[] = []): [number, number, number, number] {
  const [x0 = 0, y0 = 0, x1 = 7, y1 = 3] = values;
  return [x0, y0, x1, y1];
}

export const TRACE_CODE: Record<TraceAlgorithm, string[]> = {
  'bresenham': [
    'def bresenham(x0, y0, x1, y1):',
    '    dx, dy = x1 - x0, y1 - y0',
    '    p = 2*dy - dx',
    '    y = y0',
    '    for x in range(x0, x1 + 1):',
    '        plot(x, y)',
    '        if p >= 0:',
    '            y += 1',
    '            p += 2*dy - 2*dx',
    '        else:',
    '            p += 2*dy',
  ],
  'linear-search': [
    'def linear_search(a, x):',
    '    for i in range(len(a)):',
    '        if a[i] == x:',
    '            return i',
    '    return -1',
  ],
  'binary-search': [
    'def binary_search(a, x):',
    '    lo, hi = 0, len(a) - 1',
    '    while lo <= hi:',
    '        mid = (lo + hi) // 2',
    '        if a[mid] == x:',
    '            return mid',
    '        if a[mid] < x:',
    '            lo = mid + 1',
    '        else:',
    '            hi = mid - 1',
    '    return -1',
  ],
  'find-max': [
    'def find_max(a):',
    '    best = a[0]',
    '    for i in range(1, len(a)):',
    '        if a[i] > best:',
    '            best = a[i]',
    '    return best',
  ],
  'two-sum': [
    'def two_sum(a, target):',
    '    i, j = 0, len(a) - 1',
    '    while i < j:',
    '        s = a[i] + a[j]',
    '        if s == target:',
    '            return i, j',
    '        if s < target:',
    '            i += 1',
    '        else:',
    '            j -= 1',
    '    return None',
  ],
  'reverse': [
    'def reverse(a):',
    '    i, j = 0, len(a) - 1',
    '    while i < j:',
    '        a[i], a[j] = a[j], a[i]',
    '        i += 1',
    '        j -= 1',
    '    return a',
  ],
  'bubble-sort': [
    'def bubble_sort(a):',
    '    n = len(a)',
    '    for i in range(n - 1):',
    '        swapped = False',
    '        for j in range(n - 1 - i):',
    '            if a[j] > a[j + 1]:',
    '                a[j], a[j + 1] = a[j + 1], a[j]',
    '                swapped = True',
    '        if not swapped:',
    '            break',
  ],
  'is-subsequence': [
    'def is_subsequence(s, t):',
    '    i = j = 0',
    '    while i < len(s) and j < len(t):',
    '        if s[i] == t[j]:',
    '            i += 1',
    '        j += 1',
    '    return i == len(s)',
  ],
};

/** The input line shown under the title, e.g. `a = [3, 8, 1], x = 8`. */
export function traceInputLabel(algorithm: TraceAlgorithm, input: TraceInput) {
  const a = `a = [${(input.values ?? []).join(', ')}]`;
  if (algorithm === 'is-subsequence') return `s = "${input.s}", t = "${input.t}"`;
  if (algorithm === 'bresenham') { const [x0, y0, x1, y1] = bresenhamLine(input.values); return `(${x0}, ${y0}) → (${x1}, ${y1})`; }
  if (algorithm === 'linear-search' || algorithm === 'binary-search') return `${a}, x = ${input.target}`;
  if (algorithm === 'two-sum') return `${a}, target = ${input.target}`;
  return a;
}

/** The labels drawn left of each row. */
export const traceRowNames = (algorithm: TraceAlgorithm) => (algorithm === 'is-subsequence' ? ['s', 't'] : ['a']);

export function traceSteps(algorithm: TraceAlgorithm, input: TraceInput): TraceStep[] {
  const steps: TraceStep[] = [];
  if (algorithm === 'bresenham') return bresenhamSteps(input);
  const rows: TraceCell[][] = algorithm === 'is-subsequence'
    ? [[...(input.s ?? '')].map((c, i) => ({id: i, text: c})), [...(input.t ?? '')].map((c, i) => ({id: 100 + i, text: c}))]
    : [(input.values ?? []).map((v, i) => ({id: i, text: String(v)}))];
  const a = rows[0];
  const val = (i: number) => Number(a[i].text);
  // Tones that persist across steps (sorted tail, matched letters, ruled-out cells); `extra` only lasts one step.
  const kept: Record<string, TraceTone> = {};
  const push = (line: number, pointers: TracePointer[], vars: string, note: string, extra: Record<string, TraceTone> = {}) =>
    steps.push({line, rows: rows.map((r) => r.map((c) => ({...c}))), pointers, tones: {...kept, ...extra}, vars, note});
  const p = (name: string, index: number, row = 0): TracePointer => ({name, row, index});
  const x = input.target ?? 0;
  const n = a.length;

  switch (algorithm) {
    case 'linear-search': {
      for (let i = 0; i < n; i++) {
        push(2, [p('i', i)], `i = ${i}`, `Xét phần tử thứ ${i}`, {[`0:${i}`]: 'active'});
        if (val(i) === x) {
          push(3, [p('i', i)], `i = ${i}`, `a[${i}] = ${val(i)} bằng ${x}`, {[`0:${i}`]: 'match'});
          push(4, [p('i', i)], `i = ${i}`, `Tìm thấy ${x} ở vị trí ${i}`, {[`0:${i}`]: 'found'});
          return steps;
        }
        push(3, [p('i', i)], `i = ${i}`, `a[${i}] = ${val(i)} ≠ ${x}, đi tiếp`, {[`0:${i}`]: 'active'});
        kept[`0:${i}`] = 'dim';
      }
      push(5, [], '', `Không có ${x} trong mảng`);
      return steps;
    }
    case 'binary-search': {
      let lo = 0, hi = n - 1;
      push(2, [p('lo', lo), p('hi', hi)], `lo = ${lo}, hi = ${hi}`, 'Bắt đầu với cả mảng');
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        push(4, [p('lo', lo), p('hi', hi), p('mid', mid)], `lo = ${lo}, hi = ${hi}, mid = ${mid}`, `Lấy phần tử giữa a[${mid}] = ${val(mid)}`, {[`0:${mid}`]: 'active'});
        if (val(mid) === x) {
          push(6, [p('mid', mid)], `mid = ${mid}`, `a[${mid}] = ${x}: tìm thấy`, {[`0:${mid}`]: 'found'});
          return steps;
        }
        if (val(mid) < x) {
          for (let i = lo; i <= mid; i++) kept[`0:${i}`] = 'dim';
          lo = mid + 1;
          push(8, [p('lo', Math.min(lo, n - 1)), p('hi', hi)], `lo = ${lo}, hi = ${hi}`, `${val(mid)} < ${x}: bỏ nửa trái`);
        } else {
          for (let i = mid; i <= hi; i++) kept[`0:${i}`] = 'dim';
          hi = mid - 1;
          push(10, [p('lo', lo), p('hi', Math.max(hi, 0))], `lo = ${lo}, hi = ${hi}`, `${val(mid)} > ${x}: bỏ nửa phải`);
        }
      }
      push(11, [], `lo = ${lo}, hi = ${hi}`, `Không có ${x} trong mảng`);
      return steps;
    }
    case 'find-max': {
      let best = val(0), at = 0;
      push(2, [p('best', 0)], `best = ${best}`, `Tạm coi ${best} là lớn nhất`, {'0:0': 'match'});
      for (let i = 1; i < n; i++) {
        push(4, [p('best', at), p('i', i)], `i = ${i}, best = ${best}`, val(i) > best ? `${val(i)} > ${best}` : `${val(i)} không lớn hơn ${best}`, {[`0:${at}`]: 'match', [`0:${i}`]: 'active'});
        if (val(i) > best) {
          best = val(i); at = i;
          push(5, [p('best', at), p('i', i)], `i = ${i}, best = ${best}`, `Cập nhật best = ${best}`, {[`0:${at}`]: 'match'});
        }
      }
      push(6, [p('best', at)], `best = ${best}`, `Lớn nhất là ${best}`, {[`0:${at}`]: 'found'});
      return steps;
    }
    case 'two-sum': {
      let i = 0, j = n - 1;
      push(2, [p('i', i), p('j', j)], `i = ${i}, j = ${j}`, 'Hai con trỏ ở hai đầu');
      while (i < j) {
        const s = val(i) + val(j);
        const pair = {[`0:${i}`]: 'active' as const, [`0:${j}`]: 'active' as const};
        push(4, [p('i', i), p('j', j)], `i = ${i}, j = ${j}, s = ${s}`, `${val(i)} + ${val(j)} = ${s}`, pair);
        if (s === x) {
          push(6, [p('i', i), p('j', j)], `i = ${i}, j = ${j}, s = ${s}`, `Tổng bằng ${x}: trả về (${i}, ${j})`, {[`0:${i}`]: 'found', [`0:${j}`]: 'found'});
          return steps;
        }
        if (s < x) { kept[`0:${i}`] = 'dim'; i++; push(8, [p('i', i), p('j', j)], `i = ${i}, j = ${j}`, `${s} < ${x}: cần lớn hơn, tăng i`); }
        else { kept[`0:${j}`] = 'dim'; j--; push(10, [p('i', i), p('j', j)], `i = ${i}, j = ${j}`, `${s} > ${x}: cần nhỏ hơn, giảm j`); }
      }
      push(11, [], `i = ${i}, j = ${j}`, `Không có cặp nào có tổng ${x}`);
      return steps;
    }
    case 'reverse': {
      let i = 0, j = n - 1;
      push(2, [p('i', i), p('j', j)], `i = ${i}, j = ${j}`, 'Hai con trỏ ở hai đầu');
      while (i < j) {
        [a[i], a[j]] = [a[j], a[i]];
        kept[`0:${i}`] = 'done'; kept[`0:${j}`] = 'done';
        push(4, [p('i', i), p('j', j)], `i = ${i}, j = ${j}`, `Đổi chỗ ${a[j].text} và ${a[i].text}`, {[`0:${i}`]: 'active', [`0:${j}`]: 'active'});
        i++; j--;
        push(6, i < j ? [p('i', i), p('j', j)] : [], `i = ${i}, j = ${j}`, i < j ? 'Hai con trỏ tiến vào giữa' : 'Hai con trỏ gặp nhau');
      }
      for (let k = 0; k < n; k++) kept[`0:${k}`] = 'done';
      push(7, [], '', 'Mảng đã được đảo ngược');
      return steps;
    }
    case 'bubble-sort': {
      for (let i = 0; i < n - 1; i++) {
        let swapped = false;
        for (let j = 0; j < n - 1 - i; j++) {
          const pair = {[`0:${j}`]: 'active' as const, [`0:${j + 1}`]: 'active' as const};
          const bigger = val(j) > val(j + 1);
          push(6, [p('j', j)], `i = ${i}, j = ${j}`, bigger ? `${val(j)} > ${val(j + 1)}: đổi chỗ` : `${val(j)} ≤ ${val(j + 1)}: giữ nguyên`, pair);
          if (bigger) {
            [a[j], a[j + 1]] = [a[j + 1], a[j]];
            swapped = true;
            push(7, [p('j', j)], `i = ${i}, j = ${j}, swapped = True`, `Đổi chỗ ${a[j + 1].text} và ${a[j].text}`, pair);
          }
        }
        kept[`0:${n - 1 - i}`] = 'done';
        if (!swapped) {
          for (let k = 0; k < n; k++) kept[`0:${k}`] = 'done';
          push(10, [], `i = ${i}, swapped = False`, 'Không còn đổi chỗ: mảng đã sắp xếp');
          return steps;
        }
      }
      for (let k = 0; k < n; k++) kept[`0:${k}`] = 'done';
      push(10, [], '', 'Mảng đã sắp xếp');
      return steps;
    }
    case 'is-subsequence': {
      const s = rows[0], t = rows[1];
      let i = 0, j = 0;
      push(2, [p('i', 0, 0), p('j', 0, 1)], 'i = 0, j = 0', `Kiểm tra "${input.s}" có nằm trong "${input.t}" theo thứ tự`);
      while (i < s.length && j < t.length) {
        const same = s[i].text === t[j].text;
        push(4, [p('i', i, 0), p('j', j, 1)], `i = ${i}, j = ${j}`, same ? `'${s[i].text}' = '${t[j].text}'` : `'${s[i].text}' ≠ '${t[j].text}'`,
          {[`0:${i}`]: same ? 'match' : 'active', [`1:${j}`]: same ? 'match' : 'active'});
        if (same) { kept[`0:${i}`] = 'found'; kept[`1:${j}`] = 'found'; i++; }
        else kept[`1:${j}`] = 'dim';
        j++;
        push(same ? 5 : 6, [p('i', Math.min(i, s.length - 1), 0), p('j', Math.min(j, t.length - 1), 1)], `i = ${i}, j = ${j}`, same ? 'Khớp: tăng cả i và j' : 'Không khớp: chỉ tăng j');
      }
      const ok = i === s.length;
      push(7, [], `i = ${i}, len(s) = ${s.length}`, ok ? `Đúng: "${input.s}" là dãy con` : `Sai: "${input.s}" không là dãy con`);
      return steps;
    }
  }
}

/** Bresenham for 0 ≤ slope ≤ 1: one step per plotted pixel and one per decision, with the sign of p deciding. */
function bresenhamSteps(input: TraceInput): TraceStep[] {
  const [x0, y0, x1, y1] = bresenhamLine(input.values);
  const dx = x1 - x0, dy = y1 - y0;
  const steps: TraceStep[] = [];
  const pixels: [number, number][] = [];
  const push = (line: number, vars: string, note: string, raster: Omit<NonNullable<TraceStep['raster']>, 'pixels'> = {}) =>
    steps.push({line, rows: [[]], pointers: [], tones: {}, vars, note, raster: {pixels: pixels.map((q) => [...q] as [number, number]), ...raster}});
  push(2, `dx = ${dx}, dy = ${dy}`, `Δx = ${dx}, Δy = ${dy}`);
  let p = 2 * dy - dx, y = y0;
  push(3, `dx = ${dx}, dy = ${dy}, p = ${p}`, `p₀ = 2Δy − Δx = ${p}`);
  for (let x = x0; x <= x1; x++) {
    pixels.push([x, y]);
    push(6, `x = ${x}, y = ${y}, p = ${p}`, `Tô pixel (${x}, ${y})`, {current: [x, y]});
    if (x === x1) break;
    const candidates: [number, number][] = [[x + 1, y], [x + 1, y + 1]];
    if (p >= 0) {
      const was = p;
      y += 1; p += 2 * dy - 2 * dx;
      push(9, `x = ${x}, y = ${y}, p = ${p}`, `p = ${was} ≥ 0 → đi chéo lên y = ${y}`, {current: [x, y - 1], candidates, chosen: [x + 1, y]});
    } else {
      const was = p;
      p += 2 * dy;
      push(11, `x = ${x}, y = ${y}, p = ${p}`, `p = ${was} < 0 → đi ngang, giữ y = ${y}`, {current: [x, y], candidates, chosen: [x + 1, y]});
    }
  }
  push(6, `${pixels.length} pixel`, `Xong: ${pixels.length} pixel, chỉ dùng cộng số nguyên`);
  return steps;
}

