/**
 * Compare scene (kind "compare"): two sides slide in, a divider draws itself
 * with a VS badge, then the points appear in pairs on shared rows so the two
 * columns never drift apart. Brief: docs/motion/compare.md.
 */
import React from 'react';
import {Headline, SketchCircle, SketchLine, useDraw, useEnter, useMotion} from './primitives';
import type {CompareVisual} from './types';

const FIRST_ROW = 26;

export function CompareScene({v}: {v: CompareVisual}) {
  const {theme, u, wide} = useMotion();
  const rows = Math.max(v.left.items.length, v.right.items.length);
  // Pairs are spread so the last one is in by about 70% of a five-second scene.
  const step = Math.max(10, Math.min(24, Math.round(80 / Math.max(1, rows))));
  const left = useEnter(4), right = useEnter(8);
  const divider = useDraw(10, 22);
  const gutter = (wide ? 150 : 96) * u;
  return <div style={{display: 'grid', gap: 46 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 80 : 72}/>
    <div style={{position: 'relative', display: 'grid', gridTemplateColumns: `1fr ${gutter}px 1fr`, rowGap: (wide ? 26 : 34) * u}}>
      <svg viewBox="0 0 10 100" preserveAspectRatio="none" style={{position: 'absolute', left: '50%', top: 0, width: 10, height: '100%', transform: 'translateX(-50%)', overflow: 'visible'}}>
        <SketchLine x1={5} y1={0} x2={5} y2={100} progress={divider} color={theme.line} width={theme.sketchy ? 2 : 1.5}/>
      </svg>
      <Side label={v.left.label} color={theme.accent} p={left} from={-1}/>
      <Versus/>
      <Side label={v.right.label} color={theme.accent2} p={right} from={1}/>
      {Array.from({length: rows}, (_, i) => <Pair key={i} left={v.left.items[i]} right={v.right.items[i]} delay={FIRST_ROW + i * step} index={i}/>)}
    </div>
  </div>;
}

function Side({label, color, p, from}: {label: string; color: string; p: number; from: -1 | 1}) {
  const {theme, u} = useMotion();
  return <div style={{opacity: p, transform: `translateX(${(1 - p) * from * 120 * u}px)`, display: 'flex', justifyContent: from < 0 ? 'flex-end' : 'flex-start'}}>
    <span style={{display: 'inline-block', padding: `${12 * u}px ${30 * u}px`, borderRadius: theme.sketchy ? `${10 * u}px ${22 * u}px ${12 * u}px ${20 * u}px` : 999,
      background: theme.sketchy ? 'transparent' : color, color: theme.sketchy ? color : theme.onAccent, border: theme.sketchy ? `${4 * u}px solid ${color}` : 'none',
      fontFamily: theme.display, fontSize: 58 * u * (theme.sketchy ? 1.15 : 1), fontWeight: theme.sketchy ? 400 : 800, lineHeight: 1.1, textAlign: 'center'}}>{label}</span>
  </div>;
}

function Versus() {
  const {theme, u} = useMotion();
  const pop = useEnter(16, true);
  const ring = useDraw(16, 14);
  const d = 118 * u;
  return <div style={{alignSelf: 'center', justifySelf: 'center', position: 'relative', width: d, height: d, display: 'grid', placeItems: 'center', zIndex: 1}}>
    <svg viewBox="0 0 100 100" width={d} height={d} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
      <circle cx={50} cy={50} r={46} fill={theme.bg} opacity={ring}/>
      <SketchCircle cx={50} cy={50} d={90} progress={ring} color={theme.ink} width={theme.sketchy ? 3 : 2} seed={77}/>
    </svg>
    <span style={{position: 'relative', transform: `scale(${pop})`, fontFamily: theme.display, fontSize: 46 * u * (theme.sketchy ? 1.15 : 1), fontWeight: 800, color: theme.ink}}>VS</span>
  </div>;
}

function Pair({left, right, delay, index}: {left?: string; right?: string; delay: number; index: number}) {
  return <>
    <Point text={left} delay={delay} side={-1} index={index}/>
    <div/>
    <Point text={right} delay={delay} side={1} index={index}/>
  </>;
}

function Point({text, delay, side, index}: {text?: string; delay: number; side: -1 | 1; index: number}) {
  const {theme, u, wide} = useMotion();
  const p = useEnter(delay);
  const tick = useDraw(delay + 4, 10);
  if (!text) return <div/>;
  const color = side < 0 ? theme.accent : theme.accent2;
  // Night gives each point a soft card; paper keeps it as hand-written text.
  return <div style={{display: 'flex', flexDirection: side < 0 ? 'row-reverse' : 'row', alignItems: 'flex-start', gap: 20 * u, textAlign: side < 0 ? 'right' : 'left',
    opacity: p, transform: `translateX(${(1 - p) * side * 40 * u}px)`,
    ...(theme.sketchy ? {} : {padding: wide ? `${18 * u}px ${24 * u}px` : `${14 * u}px ${16 * u}px`, borderRadius: 20 * u, background: theme.panel, border: `${2 * u}px solid ${theme.line}`})}}>
    <svg viewBox="0 0 40 40" width={40 * u} height={40 * u} style={{flex: 'none', marginTop: 10 * u, overflow: 'visible'}}>
      <SketchCircle cx={20} cy={20} d={34} progress={tick} color={color} width={theme.sketchy ? 3 : 2.5} fill={theme.sketchy ? undefined : color} seed={index * 2 + (side < 0 ? 3 : 4)}/>
    </svg>
    <span style={{fontSize: (wide ? 46 : 42) * u * (theme.sketchy ? 1.12 : 1), lineHeight: 1.3, color: theme.ink, fontWeight: theme.sketchy ? 400 : 600}}>{text}</span>
  </div>;
}
