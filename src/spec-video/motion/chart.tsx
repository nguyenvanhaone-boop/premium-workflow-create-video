/**
 * Chart scene (kind "chart"): bars that grow one after another with their value
 * counting up, or a line that draws itself from left to right with each point
 * popping in as the line reaches it. Brief: docs/motion/chart.md.
 */
import React from 'react';
import {Headline, SketchLine, SketchPath, SketchRect, useDraw, useEnter, useMotion} from './primitives';
import type {ChartVisual} from './types';

const format = (value: number) => (Number.isInteger(value) ? value : Number(value.toFixed(1))).toLocaleString('vi-VN');

/** Value shown while counting up; keeps the final number's precision. */
const counted = (value: number, p: number) => format(Number.isInteger(value) ? Math.round(value * p) : value * p);

export function ChartScene({v}: {v: ChartVisual}) {
  const {u, wide} = useMotion();
  const longLabels = v.points.some((p) => p.label.length > 18);
  const horizontal = v.chart === 'bar' && !wide && (v.points.length > 5 || longLabels);
  return <div style={{display: 'grid', gap: 50 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 80 : 72}/>
    {v.chart === 'line' ? <LineChart v={v}/> : horizontal ? <BarRows v={v}/> : <Columns v={v}/>}
  </div>;
}

/** Index of the point with the largest magnitude: it gets the accent colour. */
const peak = (v: ChartVisual) => v.points.reduce((best, p, i) => (Math.abs(p.value) > Math.abs(v.points[best].value) ? i : best), 0);
const unit = (v: ChartVisual) => (v.unit ? ` ${v.unit}` : '');

// ─── Vertical columns ────────────────────────────────────────────────────────

function Columns({v}: {v: ChartVisual}) {
  const {u, wide, inner, theme} = useMotion();
  const n = v.points.length;
  const W = inner;
  const plotH = (wide ? 470 : 700) * u;
  const top = 70 * u;
  const H = top + plotH;
  const values = v.points.map((p) => p.value);
  const max = Math.max(0, ...values), min = Math.min(0, ...values);
  const range = max - min || 1;
  const y = (value: number) => top + ((max - value) / range) * plotH;
  const gap = Math.min(48 * u, (W * 0.08) / Math.max(1, n - 1));
  const bw = Math.min(230 * u, (W - gap * (n - 1)) / n);
  const left = (W - (bw * n + gap * (n - 1))) / 2;
  const axis = useDraw(4, 16);
  const best = peak(v);
  return <div style={{position: 'relative', width: W}}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{display: 'block', overflow: 'visible'}}>
      {v.points.map((p, i) => <Column key={i} index={i} x={left + i * (bw + gap)} w={bw} y0={y(0)} y1={y(p.value)} value={p.value} unit={unit(v)} accent={i === best} delay={14 + i * 9}/>)}
      <SketchLine x1={0} y1={y(0)} x2={W} y2={y(0)} progress={axis} color={theme.ink} width={theme.sketchy ? 3 : 2}/>
    </svg>
    <div style={{position: 'relative', height: 100 * u, marginTop: 14 * u}}>
      {v.points.map((p, i) => <Label key={i} delay={14 + i * 9} style={{position: 'absolute', left: left + i * (bw + gap) - gap / 2, width: bw + gap, textAlign: 'center'}}>{p.label}</Label>)}
    </div>
  </div>;
}

function Column({index, x, w, y0, y1, value, unit, accent, delay}: {index: number; x: number; w: number; y0: number; y1: number; value: number; unit: string; accent: boolean; delay: number}) {
  const {theme, u, index: scene} = useMotion();
  const grow = useEnter(delay);
  const color = accent ? theme.accent : theme.accent2;
  const topY = Math.min(y0, y1), h = Math.max(2, Math.abs(y1 - y0));
  const up = y1 <= y0;
  // The bar is drawn at full size and revealed through a growing clip, so hand-drawn strokes do not wobble as it grows.
  const shown = h * grow;
  const clipY = up ? y0 - shown : y0;
  const id = `chart-${scene}-${index}`;
  return <g opacity={Math.min(1, grow * 3)}>
    <clipPath id={id}><rect x={x - 10} y={clipY - (up ? 10 : 0)} width={w + 20} height={shown + 10}/></clipPath>
    <g clipPath={`url(#${id})`}>
      {theme.sketchy
        ? <SketchRect x={x} y={topY} w={w} h={h} progress={1} color={color} width={3} fill={color} seed={index + 41}/>
        : <rect x={x} y={topY} width={w} height={h} rx={Math.min(14 * u, w / 4)} fill={color} opacity={accent ? 1 : 0.55}/>}
    </g>
    {/* A negative bar's value sits just above the zero line so it never meets the category labels. */}
    <text x={x + w / 2} y={up ? y0 - shown - 18 * u : y0 - 18 * u} textAnchor="middle" fill={accent ? theme.accent : theme.ink}
      style={{fontFamily: theme.display, fontSize: 42 * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 800}}>{counted(value, grow)}{unit}</text>
  </g>;
}

function Label({delay, children, style}: {delay: number; children: React.ReactNode; style?: React.CSSProperties}) {
  const {theme, u} = useMotion();
  const p = useEnter(delay + 6);
  return <div style={{...style, opacity: p, fontSize: 30 * u * (theme.sketchy ? 1.12 : 1), lineHeight: 1.2, color: theme.muted, overflowWrap: 'anywhere'}}>{children}</div>;
}

// ─── Horizontal bars (tall frames with many or long labels) ──────────────────

function BarRows({v}: {v: ChartVisual}) {
  const {u, inner} = useMotion();
  const values = v.points.map((p) => p.value);
  const max = Math.max(0, ...values), min = Math.min(0, ...values);
  const range = max - min || 1;
  const best = peak(v);
  const labelW = inner * 0.34;
  // Room after the longest bar for its value label.
  const barW = inner - labelW - 30 * u - 200 * u;
  const rowH = Math.min(118, 900 / v.points.length) * u;
  return <div style={{display: 'grid', gap: 18 * u}}>
    {v.points.map((p, i) => <BarRow key={i} index={i} label={p.label} value={p.value} unit={unit(v)} accent={i === best}
      x0={((0 - min) / range) * barW} x1={((p.value - min) / range) * barW} barW={barW} labelW={labelW} rowH={rowH} delay={14 + i * 8}/>)}
  </div>;
}

function BarRow({index, label, value, unit, accent, x0, x1, barW, labelW, rowH, delay}: {index: number; label: string; value: number; unit: string; accent: boolean; x0: number; x1: number; barW: number; labelW: number; rowH: number; delay: number}) {
  const {theme, u, index: scene} = useMotion();
  const grow = useEnter(delay);
  const color = accent ? theme.accent : theme.accent2;
  const left = Math.min(x0, x1), w = Math.max(2, Math.abs(x1 - x0));
  const shown = w * grow;
  const right = x1 >= x0;
  const barH = rowH * 0.62;
  const id = `bar-${scene}-${index}`;
  return <div style={{display: 'flex', alignItems: 'center', gap: 30 * u, opacity: Math.min(1, grow * 3)}}>
    <div style={{width: labelW, flex: 'none', textAlign: 'right', fontSize: 32 * u * (theme.sketchy ? 1.12 : 1), lineHeight: 1.15, color: theme.ink}}>{label}</div>
    <svg viewBox={`0 0 ${barW} ${rowH}`} width={barW} height={rowH} style={{overflow: 'visible'}}>
      <clipPath id={id}><rect x={right ? x0 : x0 - shown} y={0} width={shown + 8} height={rowH}/></clipPath>
      <g clipPath={`url(#${id})`}>
        {theme.sketchy
          ? <SketchRect x={left} y={(rowH - barH) / 2} w={w} h={barH} progress={1} color={color} width={3} fill={color} seed={index + 61}/>
          : <rect x={left} y={(rowH - barH) / 2} width={w} height={barH} rx={barH / 4} fill={color} opacity={accent ? 1 : 0.55}/>}
      </g>
      <text x={right ? x0 + shown + 16 * u : x0 - shown - 16 * u} y={rowH / 2 + 14 * u} textAnchor={right ? 'start' : 'end'} fill={accent ? theme.accent : theme.ink}
        style={{fontFamily: theme.display, fontSize: 38 * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 800}}>{counted(value, grow)}{unit}</text>
    </svg>
  </div>;
}

// ─── Line ────────────────────────────────────────────────────────────────────

const DRAW_FROM = 16;
const DRAW_FRAMES = 44;

function LineChart({v}: {v: ChartVisual}) {
  const {theme, u, wide, inner} = useMotion();
  const n = v.points.length;
  const W = inner;
  const pad = 60 * u;
  const plotH = (wide ? 460 : 640) * u;
  const H = plotH + pad * 2;
  const values = v.points.map((p) => p.value);
  const lo = Math.min(...values), hi = Math.max(...values);
  const spread = hi - lo || Math.abs(hi) || 1;
  const min = lo - spread * 0.15, max = hi + spread * 0.15;
  const x = (i: number) => pad + (n > 1 ? (i * (W - pad * 2)) / (n - 1) : (W - pad * 2) / 2);
  const y = (value: number) => pad + ((max - value) / (max - min)) * plotH;
  const points = v.points.map((p, i) => [x(i), y(p.value)] as [number, number]);
  const draw = useDraw(DRAW_FROM, DRAW_FRAMES);
  const grid = useDraw(4, 14);
  const best = peak(v);
  return <div style={{position: 'relative', width: W}}>
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{display: 'block', overflow: 'visible'}}>
      {[0, 0.5, 1].map((f, i) => <line key={i} x1={pad} x2={W - pad} y1={pad + f * plotH} y2={pad + f * plotH} stroke={theme.line} strokeWidth={2} strokeDasharray={theme.sketchy ? '6 10' : undefined} opacity={grid}/>)}
      {!theme.sketchy && <polygon points={[...points.map((p) => p.join(',')), `${points[n - 1][0]},${pad + plotH}`, `${points[0][0]},${pad + plotH}`].join(' ')} fill={theme.accent} opacity={0.12 * draw}/>}
      <SketchPath points={points} progress={draw} color={theme.accent} width={theme.sketchy ? 5 : 6}/>
      {v.points.map((p, i) => <Dot key={i} x={points[i][0]} y={points[i][1]} value={p.value} unit={unit(v)} accent={i === best}
        delay={DRAW_FROM + Math.round((n > 1 ? i / (n - 1) : 0) * DRAW_FRAMES) - 2}/>)}
    </svg>
    <div style={{position: 'relative', height: 90 * u}}>
      {v.points.map((p, i) => <Label key={i} delay={DRAW_FROM + Math.round((n > 1 ? i / (n - 1) : 0) * DRAW_FRAMES) - 6}
        style={{position: 'absolute', left: x(i) - (W / Math.max(n, 2)) / 2, width: W / Math.max(n, 2), textAlign: 'center'}}>{p.label}</Label>)}
    </div>
  </div>;
}

function Dot({x, y, value, unit, accent, delay}: {x: number; y: number; value: number; unit: string; accent: boolean; delay: number}) {
  const {theme, u} = useMotion();
  const pop = useEnter(delay, true);
  const r = (accent ? 15 : 11) * u;
  return <g opacity={Math.min(1, pop * 2)}>
    <circle cx={x} cy={y} r={r * pop} fill={theme.sketchy ? theme.bg : theme.accent} stroke={theme.accent} strokeWidth={theme.sketchy ? 4 : 0}/>
    <text x={x} y={y - 30 * u} textAnchor="middle" fill={accent ? theme.accent : theme.ink}
      style={{fontFamily: theme.display, fontSize: (accent ? 42 : 34) * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 800}}>{format(value)}{unit}</text>
  </g>;
}
