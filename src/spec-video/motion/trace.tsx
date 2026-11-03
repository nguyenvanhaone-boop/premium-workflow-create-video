/**
 * Trace scene (kind "trace"): an algorithm run line by line on a small input.
 * The array sits on top with named pointers (i, j, lo, hi…) that slide between
 * cells, the code sits below (beside it on wide frames) with the running line
 * lit, and a status line tells what the step does. The run comes from
 * trace-steps.ts, so the code, pointers and values always agree.
 */
import React, {useMemo} from 'react';
import {Easing, interpolate, useCurrentFrame} from 'remotion';
import {Headline, SketchLine, SketchRect, useEnter, useMotion} from './primitives';
import {TRACE_CODE, TRACE_META, bresenhamLine, traceInputLabel, traceRowNames, traceSteps, type TraceStep, type TraceTone} from './trace-steps';
import type {TraceVisual} from './types';

/** Frame the first step starts at, after the title, array and code have come in. */
const START = 36;
/** On a single array these pointers sit under the cells, the others above. */
const BELOW = new Set(['j', 'mid', 'best']);
/** JetBrains Mono would join `==` and `<=` into one glyph; beginners should see what they type. */
const PLAIN = {fontVariantLigatures: 'none', fontFeatureSettings: '"liga" 0, "calt" 0'} as const;
const KEYWORDS = /^(def|for|in|if|while|return|else|and|not|True|False|None|break|range|len)$/;

export function TraceScene({v}: {v: TraceVisual}) {
  const {theme, u, wide, inner, innerHeight, scene} = useMotion();
  const frame = useCurrentFrame();
  const steps = useMemo(() => traceSteps(v.algorithm, v), [v]);
  const meta = TRACE_META[v.algorithm];
  const code = TRACE_CODE[v.algorithm];

  // Steps share the scene evenly up to 88% of it; the last one then holds as the result.
  const end = Math.max(START + steps.length * 8, Math.floor(scene.durationFrames * 0.88));
  const len = (end - START) / steps.length;
  const k = Math.min(steps.length - 1, Math.floor((frame - START) / len));
  const live = k >= 0;
  const step = steps[Math.max(0, k)];
  const prev = steps[Math.max(0, k - 1)];
  const t = live ? interpolate(frame - START - k * len, [0, Math.min(14, len * 0.6)], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)}) : 0;

  // ── Layout ──
  const G = 26 * u;
  const rows = step.rows.length;
  const n = Math.max(...step.rows.map((r) => r.length));
  const columnW = wide ? inner * 0.5 : inner;
  const codeW = wide ? inner - columnW - 60 * u : inner;
  const label = rows > 1 ? 64 * u : 0;
  const gap = 14 * u;
  const c = Math.min((wide ? 104 : 116) * u, (columnW - label - gap * (n - 1)) / n);
  const headSize = wide ? 60 : 64;
  const headLines = Math.ceil((v.headline.length * 0.52 * headSize * u * (wide ? 1.1 : 1)) / inner) || 1;
  const headH = headLines * headSize * u * 1.1 * (wide ? 1.1 : 1) * (theme.sketchy ? 1.12 : 1);
  const tagZone = 62 * u;
  const rowGap = 120 * u;
  // Bresenham draws on a pixel grid instead of an array: columns x0..x1, rows y0..y1 plus one for the upper candidate.
  const line = v.algorithm === 'bresenham' ? bresenhamLine(v.values) : null;
  // The grid gets the height left under the headline and the status lines, and on tall or square frames
  // above a readable code panel (about 22 px a line).
  const codeRoom = wide ? 0 : TRACE_CODE.bresenham.length * 1.5 * 22 * u + 44 * u;
  const px = line ? Math.min((wide ? 84 : 96) * u, columnW / (line[2] - line[0] + 1.8),
    (innerHeight - headH - 50 * u - 46 * u - 46 * u - 56 * u - 6 * G - 50 * u - codeRoom) / (line[3] - line[1] + 2)) : 0;
  const boardH = line ? (line[3] - line[1] + 2) * px + 50 * u : rows > 1 ? tagZone + 2 * c + rowGap + tagZone : tagZone + c + tagZone;
  const infoH = 50 * u + 46 * u + boardH + 46 * u + 56 * u + 4 * G;
  const codeAvail = wide ? innerHeight - headH - G : innerHeight - headH - infoH - 2 * G;
  const longest = Math.max(...code.map((line) => line.length)) + 3;
  const font = Math.max(14 * u, Math.min(34 * u, (codeAvail - 44 * u) / (code.length * 1.5), (codeW - 56 * u) / (longest * 0.6)));
  const lh = font * 1.5;
  const codeH = lh * code.length + 44 * u;

  const enter = useEnter(6);
  const codeIn = useEnter(14);
  const sideOf = (row: number, name: string) => (rows > 1 ? (row === 0 ? 'above' : 'below') : BELOW.has(name) ? 'below' : 'above');

  const info = <div style={{display: 'grid', gap: G, justifyItems: wide ? 'start' : 'center', width: columnW}}>
    <div style={{display: 'flex', flexWrap: 'wrap', gap: 14 * u, alignItems: 'center', justifyContent: wide ? 'flex-start' : 'center', opacity: enter, minHeight: 50 * u}}>
      <span style={{fontSize: 34 * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 700, color: theme.muted}}>{meta.name}</span>
      <Badge label="Time" value={meta.time}/>
      <Badge label="Space" value={meta.space}/>
    </div>
    <div style={{...PLAIN, fontFamily: theme.mono, fontSize: 28 * u, color: theme.ink, padding: `${6 * u}px ${18 * u}px`, borderRadius: 999, border: `${2 * u}px solid ${theme.line}`, opacity: enter, maxWidth: columnW, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>
      {traceInputLabel(v.algorithm, v)}
    </div>
    {line
      ? <Raster line={line} step={step} live={live} t={t} cell={px} width={columnW} height={boardH}/>
      : <Board step={step} prev={prev} live={live} t={t} c={c} gap={gap} label={label} width={columnW} height={boardH} tagZone={tagZone} rowGap={rowGap} sideOf={sideOf} names={traceRowNames(v.algorithm)} algorithm={v.algorithm}/>}
    <div style={{...PLAIN, fontFamily: theme.mono, fontSize: 30 * u, color: theme.accent, minHeight: 46 * u, opacity: live ? 1 : 0}}>{step.vars}</div>
    <div style={{fontSize: 40 * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 700, color: k === steps.length - 1 ? theme.accent2 : theme.ink, minHeight: 56 * u,
      textAlign: wide ? 'left' : 'center', opacity: live ? interpolate(t, [0, 0.5], [0.3, 1]) : 0}}>{step.note}</div>
  </div>;

  const panel = <Code lines={code} line={live ? step.line : 0} prevLine={live && k > 0 ? prev.line : live ? step.line : 0} t={t} font={font} lh={lh} width={codeW} height={codeH} enter={codeIn}/>;

  return <div style={{display: 'grid', gap: G, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={headSize}/>
    {wide
      ? <div style={{display: 'flex', gap: 60 * u, alignItems: 'center'}}>{info}{panel}</div>
      : <div style={{display: 'grid', gap: G, justifyItems: 'center'}}>{info}{panel}</div>}
  </div>;
}

/**
 * Bresenham's pixel grid: the ideal line dashed across it, the pixels plotted
 * so far, the one just plotted lit, and on a decision step the two candidates
 * of the next column with the chosen one filling in.
 */
function Raster({line: [x0, y0, x1, y1], step, live, t, cell, width, height}: {line: [number, number, number, number]; step: TraceStep; live: boolean; t: number; cell: number; width: number; height: number}) {
  const {theme, u} = useMotion();
  const draw = useEnter(8);
  const cols = x1 - x0 + 1, rows = y1 - y0 + 2;
  const left = (width - cols * cell) / 2, top = 0;
  // Pixel (x, y) is the cell centred on that grid point; y points up.
  const cx = (x: number) => left + (x - x0 + 0.5) * cell;
  const cy = (y: number) => top + (rows - (y - y0) - 0.5) * cell;
  const r = live ? step.raster : undefined;
  const s = cell * 0.82;
  const square = (x: number, y: number) => ({x: cx(x) - s / 2, y: cy(y) - s / 2, width: s, height: s, rx: 6 * u});
  const same = (a?: [number, number], b?: [number, number]) => Boolean(a && b && a[0] === b[0] && a[1] === b[1]);
  return <svg width={width} height={height} style={{overflow: 'visible', opacity: draw}}>
    <g stroke={theme.line} strokeWidth={1.5 * u}>
      {Array.from({length: cols + 1}, (_, i) => <line key={`c${i}`} x1={left + i * cell} y1={top} x2={left + i * cell} y2={top + rows * cell}/>)}
      {Array.from({length: rows + 1}, (_, i) => <line key={`r${i}`} x1={left} y1={top + i * cell} x2={left + cols * cell} y2={top + i * cell}/>)}
    </g>
    <g fill={theme.muted} fontSize={22 * u} fontFamily={theme.mono} textAnchor="middle">
      {Array.from({length: cols}, (_, i) => <text key={`x${i}`} x={cx(x0 + i)} y={top + rows * cell + 32 * u}>{x0 + i}</text>)}
      {Array.from({length: rows}, (_, i) => <text key={`y${i}`} x={left - 22 * u} y={cy(y0 + i) + 8 * u}>{y0 + i}</text>)}
    </g>
    {(r?.pixels ?? []).map(([x, y]) => <rect key={`${x}:${y}`} {...square(x, y)} fill={same([x, y], r?.current) ? theme.accent : theme.accent2}
      opacity={same([x, y], r?.current) ? 0.55 + 0.45 * t : 0.85}/>)}
    {(r?.candidates ?? []).map(([x, y]) => <rect key={`k${x}:${y}`} {...square(x, y)} fill={same([x, y], r?.chosen) ? theme.marker : 'none'}
      stroke={same([x, y], r?.chosen) ? theme.accent : theme.muted} strokeWidth={3 * u} strokeDasharray={same([x, y], r?.chosen) ? undefined : `${8 * u} ${6 * u}`} opacity={t}/>)}
    <line x1={cx(x0)} y1={cy(y0)} x2={cx(x1)} y2={cy(y1)} stroke={theme.ink} strokeWidth={3 * u} strokeDasharray={`${12 * u} ${9 * u}`} strokeLinecap="round" opacity={0.75}/>
  </svg>;
}

function Badge({label, value}: {label: string; value: string}) {
  const {theme, u} = useMotion();
  return <span style={{fontFamily: theme.mono, fontSize: 22 * u, padding: `${5 * u}px ${14 * u}px`, borderRadius: 999, border: `${2 * u}px solid ${theme.accent2}`, color: theme.accent2, whiteSpace: 'nowrap'}}>
    {label.toUpperCase()} <b>{value}</b>
  </span>;
}

type BoardProps = {
  step: TraceStep; prev: TraceStep; live: boolean; t: number; c: number; gap: number; label: number; width: number; height: number;
  tagZone: number; rowGap: number; sideOf: (row: number, name: string) => 'above' | 'below'; names: string[]; algorithm: TraceVisual['algorithm'];
};

function Board({step, prev, live, t, c, gap, label, width, height, tagZone, rowGap, sideOf, names, algorithm}: BoardProps) {
  const {theme, u} = useMotion();
  const n = Math.max(...step.rows.map((r) => r.length));
  const left = (width - (label + n * c + (n - 1) * gap)) / 2 + label;
  const xAt = (index: number) => left + index * (c + gap);
  const yAt = (row: number) => tagZone + row * (c + rowGap);
  const lerp = (a: number, b: number) => a + (b - a) * t;
  const tone = (row: number, index: number): TraceTone | undefined => (live ? step.tones[`${row}:${index}`] : undefined);

  // Pointers on the same side of the same cell sit next to each other instead of on top.
  const tagW = 64 * u;
  const pointers = live ? step.pointers.map((p) => {
    const twins = step.pointers.filter((q) => q.row === p.row && q.index === p.index && sideOf(q.row, q.name) === sideOf(p.row, p.name));
    const shift = twins.length > 1 ? (twins.indexOf(p) - (twins.length - 1) / 2) * tagW * 1.1 : 0;
    const before = prev.pointers.find((q) => q.name === p.name && q.row === p.row);
    const x = xAt(p.index) + c / 2 + shift;
    return {...p, x: before ? lerp(xAt(before.index) + c / 2 + shift, x) : x, fresh: !before || prev === step};
  }) : [];

  // is-subsequence: a line ties the two letters being compared.
  const link = live && algorithm === 'is-subsequence' && step.line === 4 && step.pointers.length === 2
    ? {x1: xAt(step.pointers[0].index) + c / 2, x2: xAt(step.pointers[1].index) + c / 2, same: step.tones[`0:${step.pointers[0].index}`] === 'match'}
    : null;

  return <div style={{position: 'relative', width, height}}>
    {names.length > 1 && names.map((name, row) => <div key={name} style={{position: 'absolute', left: left - label - 10 * u, width: label, top: yAt(row), height: c, display: 'grid', placeItems: 'center',
      fontFamily: theme.mono, fontSize: 32 * u, color: theme.muted}}>{name}</div>)}
    <svg width={width} height={height} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
      {link && <SketchLine x1={link.x1} y1={yAt(0) + c + 8 * u} x2={link.x2} y2={yAt(1) - 8 * u} progress={t} color={link.same ? theme.accent2 : theme.accent} width={4} seed={7}/>}
    </svg>
    {step.rows.map((cells, row) => cells.map((cell, index) => {
      const was = prev.rows[row].findIndex((q) => q.id === cell.id);
      const x = lerp(xAt(was < 0 ? index : was), xAt(index));
      const moving = was >= 0 && was !== index;
      // Swapped cells pass each other on arcs: the one going right over the top, the other underneath.
      const lift = moving ? Math.sin(Math.PI * t) * c * 0.55 * Math.sign(index - was) : 0;
      return <Cell key={cell.id} text={cell.text} x={x} y={yAt(row) - lift} c={c} tone={tone(row, index)} delay={10 + index * 2 + row * 6} seed={cell.id + 31}/>;
    }))}
    {pointers.map((p) => <Pointer key={`${p.row}:${p.name}`} name={p.name} x={p.x} y={sideOf(p.row, p.name) === 'above' ? yAt(p.row) : yAt(p.row) + c} below={sideOf(p.row, p.name) === 'below'}
      w={tagW} opacity={p.fresh ? t : 1}/>)}
  </div>;
}

function Cell({text, x, y, c, tone, delay, seed}: {text: string; x: number; y: number; c: number; tone?: TraceTone; delay: number; seed: number}) {
  const {theme, u} = useMotion();
  const pop = useEnter(delay, true);
  const strong = tone === 'found';
  const edge = tone === 'active' || tone === 'found' ? theme.accent : tone === 'match' || tone === 'done' ? theme.accent2 : theme.sketchy ? theme.ink : theme.line;
  const fill = tone === 'found' ? theme.accent : tone === 'done' ? `${theme.accent2}33` : tone === 'match' ? `${theme.accent2}26` : tone === 'active' ? (theme.sketchy ? theme.marker : `${theme.accent}1F`) : theme.panel;
  return <div style={{position: 'absolute', left: x, top: y, width: c, height: c, opacity: Math.min(1, pop * 2) * (tone === 'dim' ? 0.32 : 1), transform: `scale(${0.8 + 0.2 * pop + (tone === 'active' ? 0.06 : 0)})`}}>
    {theme.sketchy
      ? <svg width={c} height={c} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <rect x={4} y={4} width={c - 8} height={c - 8} rx={10} fill={fill}/>
        <SketchRect x={3} y={3} w={c - 6} h={c - 6} r={12} progress={1} color={edge} width={tone && tone !== 'dim' ? 4 : 3} seed={seed}/>
      </svg>
      : <div style={{position: 'absolute', inset: 0, borderRadius: 16 * u, background: fill, border: `${3 * u}px solid ${edge}`,
        boxShadow: tone === 'active' || tone === 'found' ? `0 0 ${36 * u}px ${theme.accent}55` : 'none'}}/>}
    <div style={{position: 'relative', height: '100%', display: 'grid', placeItems: 'center', fontFamily: theme.sketchy ? theme.display : theme.mono,
      fontSize: c * (theme.sketchy ? 0.5 : 0.42), fontWeight: 700, color: strong ? theme.onAccent : theme.ink}}>{text}</div>
  </div>;
}

function Pointer({name, x, y, below, w, opacity}: {name: string; x: number; y: number; below: boolean; w: number; opacity: number}) {
  const {theme, u} = useMotion();
  const color = name === 'i' || name === 'mid' || name === 'best' ? theme.accent : theme.accent2;
  const h = 40 * u, tip = 12 * u;
  const top = below ? y + tip + 6 * u : y - h - tip - 6 * u;
  return <div style={{position: 'absolute', left: x - w / 2, top, width: w, height: h, opacity}}>
    <div style={{position: 'absolute', inset: 0, borderRadius: 10 * u, background: color, display: 'grid', placeItems: 'center',
      fontFamily: theme.mono, fontWeight: 700, fontSize: 24 * u, color: theme.sketchy ? '#FFFFFF' : theme.onAccent}}>{name}</div>
    <div style={{position: 'absolute', left: w / 2 - tip, [below ? 'top' : 'bottom']: -tip + 1, width: 0, height: 0,
      borderLeft: `${tip}px solid transparent`, borderRight: `${tip}px solid transparent`, [below ? 'borderBottom' : 'borderTop']: `${tip}px solid ${color}`}}/>
  </div>;
}

function Code({lines, line, prevLine, t, font, lh, width, height, enter}: {lines: string[]; line: number; prevLine: number; t: number; font: number; lh: number; width: number; height: number; enter: number}) {
  const {theme, u} = useMotion();
  const pad = 22 * u;
  const barY = line ? pad + (prevLine - 1 + (line - prevLine) * t) * lh : 0;
  return <div style={{position: 'relative', width, height, opacity: enter, transform: `translateY(${(1 - enter) * 30}px)`}}>
    {theme.sketchy
      ? <svg width={width} height={height} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <rect x={3} y={3} width={width - 6} height={height - 6} rx={14} fill={theme.panel}/>
        <SketchRect x={3} y={3} w={width - 6} h={height - 6} progress={1} color={theme.ink} width={3} seed={5}/>
      </svg>
      : <div style={{position: 'absolute', inset: 0, borderRadius: 22 * u, background: theme.panel, border: `${2 * u}px solid ${theme.line}`}}/>}
    {line > 0 && <div style={{position: 'absolute', left: 8 * u, right: 8 * u, top: barY, height: lh, borderRadius: 8 * u,
      background: theme.sketchy ? theme.marker : `${theme.accent}24`, borderLeft: `${5 * u}px solid ${theme.accent}`}}/>}
    <div style={{position: 'relative', padding: `${pad}px ${pad}px`, fontFamily: theme.mono, fontSize: font, whiteSpace: 'pre', color: theme.ink, ...PLAIN}}>
      {lines.map((text, i) => <div key={i} style={{height: lh, display: 'flex', alignItems: 'center', opacity: !line || i + 1 === line ? 1 : 0.72}}>
        <span style={{width: '2.4ch', flex: 'none', color: theme.muted, textAlign: 'right', marginRight: '1ch'}}>{i + 1}</span>
        <span>{highlight(text, theme.accent, theme.accent2)}</span>
      </div>)}
    </div>
  </div>;
}

/** Light Python colouring: keywords, numbers and function names. */
function highlight(text: string, accent: string, accent2: string) {
  return text.split(/(\b\w+\b)/).map((part, i) => {
    if (KEYWORDS.test(part)) return <span key={i} style={{color: accent2, fontWeight: 700}}>{part}</span>;
    if (/^\d+$/.test(part)) return <span key={i} style={{color: accent}}>{part}</span>;
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}
