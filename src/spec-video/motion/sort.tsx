/**
 * Sort scene (kind "sort"): a sorting algorithm run step by step on a few
 * numbers. Bars light up when compared, swap places along an arc and turn to
 * the second accent once they reach their final place. The steps come from
 * sort-steps.ts, so what the viewer sees is always a correct run.
 */
import React, {useMemo} from 'react';
import {Easing, interpolate, useCurrentFrame} from 'remotion';
import {Headline, SketchLine, SketchRect, useDraw, useEnter, useMotion} from './primitives';
import {scheduleSteps, sortSteps, type SortStep} from './sort-steps';
import type {SortVisual} from './types';

const NAMES: Record<SortVisual['algorithm'], string> = {bubble: 'Bubble sort', selection: 'Selection sort', insertion: 'Insertion sort'};

/** Array state after the steps that have finished, plus the step in progress. */
function replay(values: readonly number[], plan: ReturnType<typeof scheduleSteps>, frame: number) {
  const order = values.map((_, i) => i); // order[position] = bar id
  const sorted = new Set<number>(); // positions
  let current: {step: SortStep; p: number; index: number} | null = null;
  let last = -1;
  for (const entry of plan) {
    if (frame < entry.start) break;
    last = entry.index;
    if (frame < entry.start + entry.length) { current = {step: entry.step, p: (frame - entry.start) / entry.length, index: entry.index}; break; }
    if (entry.step.op === 'swap') [order[entry.step.a], order[entry.step.b]] = [order[entry.step.b], order[entry.step.a]];
    if (entry.step.op === 'sorted') entry.step.at.forEach((i) => sorted.add(i));
  }
  return {order, sorted, current, last};
}

export function SortScene({v}: {v: SortVisual}) {
  const {theme, u, wide, inner, innerHeight, scene} = useMotion();
  const frame = useCurrentFrame();
  const steps = useMemo(() => sortSteps(v.values, v.algorithm), [v.values, v.algorithm]);
  const plan = useMemo(() => scheduleSteps(steps, 30, Math.floor(scene.durationFrames * 0.86)), [steps, scene.durationFrames]);
  const {order, sorted, current, last} = replay(v.values, plan, frame);
  const done = last >= 0 && last === steps.length - 1 && !current;
  const compares = steps.slice(0, last + 1).filter((s) => s.op === 'compare').length;
  const swaps = steps.slice(0, last + 1).filter((s) => s.op === 'swap').length;

  const n = v.values.length;
  const W = inner;
  const H = Math.max(360 * u, innerHeight - (wide ? 250 : 290) * u);
  const status = 150 * u;
  const chartH = Math.min(H - status - 90 * u, (wide ? 460 : 720) * u);
  const gap = Math.min(34 * u, (W * 0.05));
  const bw = Math.min(150 * u, (W - gap * (n - 1)) / n);
  const left = (W - (bw * n + gap * (n - 1))) / 2;
  const max = Math.max(...v.values, 1);
  const x = (position: number) => left + position * (bw + gap);
  const base = 70 * u + chartH;
  const enter = useEnter(8);
  const axis = useDraw(6, 16);

  // Where each bar is drawn this frame: its slot, or on an arc while it swaps.
  const place = (id: number) => {
    const position = order.indexOf(id);
    if (current?.step.op === 'swap' && (position === current.step.a || position === current.step.b)) {
      const {a, b} = current.step;
      const to = position === a ? b : a;
      const t = interpolate(current.p, [0, 1], [0, 1], {easing: Easing.inOut(Easing.cubic)});
      // Both bars rise so neither dips under the axis; the left one arcs higher so they pass each other.
      const lift = Math.sin(Math.PI * t) * 90 * u * (position === a ? 1 : 0.3);
      return {x: x(position) + (x(to) - x(position)) * t, lift};
    }
    return {x: x(position), lift: 0};
  };
  const comparing = current?.step.op === 'compare' ? [current.step.a, current.step.b] : current?.step.op === 'swap' ? [current.step.a, current.step.b] : [];

  return <div style={{display: 'grid', gap: 40 * u, alignContent: 'center', height: '100%'}}>
    <div style={{display: 'grid', gap: 14 * u}}>
      <Headline text={v.headline} size={wide ? 80 : 72}/>
      <div style={{fontSize: 32 * u * (theme.sketchy ? 1.12 : 1), color: theme.muted, opacity: enter}}>{NAMES[v.algorithm]} · {n} số</div>
    </div>
    <div style={{position: 'relative', width: W, height: base + status + 40 * u}}>
      <svg viewBox={`0 0 ${W} ${base + 30 * u}`} width={W} height={base + 30 * u} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <SketchLine x1={0} y1={base} x2={W} y2={base} progress={axis} color={theme.ink} width={theme.sketchy ? 3 : 2}/>
        {v.values.map((value, id) => {
          const position = order.indexOf(id);
          const h = chartH * (0.16 + 0.84 * (value / max));
          const {x: bx, lift} = place(id);
          const state = sorted.has(position) || done ? 'sorted' : comparing.includes(position) ? 'active' : 'idle';
          return <Bar key={id} id={id} x={bx} y={base - h - lift} w={bw} h={h} value={value} state={state} delay={10 + id * 3}/>;
        })}
        {current?.step.op === 'compare' && <Pointers xs={[current.step.a, current.step.b].map((p) => x(p) + bw / 2)} y={base + 14 * u} p={current.p}/>}
      </svg>
      <div style={{position: 'absolute', left: 0, right: 0, top: base + 84 * u, display: 'grid', gap: 10 * u, justifyItems: 'center', textAlign: 'center', opacity: enter}}>
        <div style={{fontSize: 40 * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 700, color: done ? theme.accent2 : theme.ink, minHeight: 50 * u}}>
          {done ? 'Đã sắp xếp xong' : describe(current, order, v.values, v.algorithm)}
        </div>
        <div style={{fontSize: 30 * u * (theme.sketchy ? 1.1 : 1), color: theme.muted}}>So sánh: {compares} · Đổi chỗ: {swaps}</div>
      </div>
    </div>
  </div>;
}

/** One line telling what the current step does, in words a beginner can follow. */
function describe(current: {step: SortStep} | null, order: number[], values: readonly number[], algorithm: SortVisual['algorithm']) {
  if (!current) return '';
  const at = (position: number) => values[order[position]];
  const {step} = current;
  if (step.op === 'sorted') return step.at.length > 1 ? 'Các số còn lại đã đúng thứ tự' : `${at(step.at[0])} đã về đúng vị trí`;
  if (step.op === 'swap') return `Đổi chỗ ${at(step.a)} và ${at(step.b)}`;
  const [x, y] = [at(step.a), at(step.b)];
  if (algorithm === 'selection') return y < x ? `${y} nhỏ hơn ${x}: ghi nhớ ${y}` : `Số nhỏ nhất vẫn là ${x}`;
  return x > y ? `${x} lớn hơn ${y}: đổi chỗ` : `${x} không lớn hơn ${y}: giữ nguyên`;
}

function Bar({id, x, y, w, h, value, state, delay}: {id: number; x: number; y: number; w: number; h: number; value: number; state: 'idle' | 'active' | 'sorted'; delay: number}) {
  const {theme, u} = useMotion();
  const grow = useEnter(delay);
  const color = state === 'active' ? theme.accent : state === 'sorted' ? theme.accent2 : theme.sketchy ? theme.muted : theme.ink;
  const shown = h * grow;
  // Drawn at the origin and moved with a transform, so hand-drawn strokes keep their shape while the bar travels.
  return <g transform={`translate(${x} ${y + (h - shown)})`} opacity={Math.min(1, grow * 2)}>
    {theme.sketchy
      ? <SketchRect x={0} y={0} w={w} h={Math.max(4, shown)} progress={1} color={color} width={3} fill={color} seed={id + 81}/>
      : <rect x={0} y={0} width={w} height={Math.max(4, shown)} rx={Math.min(14 * u, w / 4)} fill={color} opacity={state === 'idle' ? 0.32 : 1}/>}
    <text x={w / 2} y={-18 * u} textAnchor="middle" fill={state === 'idle' ? theme.ink : color}
      style={{fontFamily: theme.display, fontSize: Math.min(46 * u, w * 0.5) * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 800}}>{value}</text>
  </g>;
}

/** Two small arrows under the bars being compared. */
function Pointers({xs, y, p}: {xs: number[]; y: number; p: number}) {
  const {theme, u} = useMotion();
  const draw = Math.min(1, p * 3);
  return <>{xs.map((px, i) => <SketchLine key={i} x1={px} y1={y + 46 * u} x2={px} y2={y + 6 * u} arrow progress={draw} color={theme.accent} width={4} seed={91 + i}/>)}</>;
}
