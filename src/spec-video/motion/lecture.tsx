/**
 * Scene kinds for lessons, after the way a teacher works a board: a formula
 * derived line by line with the result boxed at the end, and a rule whose
 * branches light up one at a time. Upcoming lines show faintly from the start
 * so the viewer sees where the reasoning is going.
 */
import React from 'react';
import {interpolate, useCurrentFrame} from 'remotion';
import {Headline, useEnter, useItemFrames, useMotion} from './primitives';
import type {FormulaVisual, RuleVisual} from './types';

/** How faint a line is before it is read, and once a newer line has taken over. */
const AHEAD = 0.16;
const BEHIND = 0.55;

/** Opacity of an item that appears at `delay` and steps back when the next one appears at `next`. */
function useStage(delay: number, next: number | undefined) {
  const frame = useCurrentFrame();
  const enter = useEnter(delay);
  const intro = interpolate(frame, [0, 12], [0, 1], {extrapolateRight: 'clamp'});
  const back = next === undefined ? 1 : interpolate(frame, [next, next + 10], [1, BEHIND], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return {opacity: (AHEAD + (1 - AHEAD) * enter) * back * intro, enter, active: frame >= delay && (next === undefined || frame < next)};
}

export function FormulaScene({v}: {v: FormulaVisual}) {
  const {u, wide} = useMotion();
  const at = useItemFrames(v.result ? [...v.lines, v.result] : v.lines);
  const lines = <div style={{display: 'grid', gap: 30 * u, alignContent: 'center'}}>
    {v.lines.map((line, i) => <FormulaLine key={i} line={line} delay={at[i]} next={at[i + 1]}/>)}
  </div>;
  const result = v.result && <ResultBox result={v.result} delay={at[v.lines.length]}/>;
  // Wide frames have little height: the boxed result moves beside the lines.
  return <div style={{display: 'grid', gap: 44 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 74 : 70}/>
    {wide ? <div style={{display: 'flex', alignItems: 'center', gap: 60 * u}}><div style={{flex: 1}}>{lines}</div>{result}</div> : <>{lines}{result}</>}
  </div>;
}

function FormulaLine({line, delay, next}: {line: FormulaVisual['lines'][number]; delay: number; next?: number}) {
  const {theme, u, wide} = useMotion();
  const {opacity, enter, active} = useStage(delay, next);
  return <div style={{opacity, transform: `translateX(${(1 - enter) * 24}px)`, borderLeft: `${6 * u}px solid ${active ? theme.accent : 'transparent'}`, paddingLeft: 24 * u}}>
    <div style={{fontSize: (wide ? 60 : 56) * u * (theme.sketchy ? 1.12 : 1), fontWeight: 600, lineHeight: 1.2, color: active ? theme.accent : theme.ink}}>{line.expr}</div>
    {line.note && <div style={{fontSize: 30 * u * (theme.sketchy ? 1.12 : 1), color: theme.muted, marginTop: 8 * u}}>{line.note}</div>}
  </div>;
}

function ResultBox({result, delay}: {result: NonNullable<FormulaVisual['result']>; delay: number}) {
  const {theme, u, wide} = useMotion();
  const pop = useEnter(delay, true);
  return <div style={{justifySelf: 'start', opacity: Math.min(1, pop), transform: `scale(${0.9 + 0.1 * pop})`, transformOrigin: 'left center',
    background: theme.accent, color: theme.onAccent, borderRadius: (theme.sketchy ? 10 : 22) * u, padding: `${22 * u}px ${36 * u}px`,
    boxShadow: theme.sketchy ? 'none' : `0 ${16 * u}px ${48 * u}px ${theme.accent}40`}}>
    {result.label && <div style={{fontSize: 28 * u, fontWeight: 600, opacity: 0.75, marginBottom: 6 * u}}>{result.label}</div>}
    <div style={{fontSize: (wide ? 70 : 64) * u * (theme.sketchy ? 1.1 : 1), fontWeight: 800, lineHeight: 1.1}}>{result.expr}</div>
  </div>;
}

export function RuleScene({v}: {v: RuleVisual}) {
  const {theme, u, wide} = useMotion();
  const at = useItemFrames(v.cases);
  const subject = useEnter(6);
  return <div style={{display: 'grid', gap: 40 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 74 : 70}/>
    {v.subject && <div style={{fontSize: 36 * u, color: theme.muted, opacity: subject}}>{v.subject}</div>}
    <div style={{display: 'grid', gridTemplateColumns: wide ? `repeat(${v.cases.length}, 1fr)` : '1fr', gap: 28 * u}}>
      {v.cases.map((c, i) => <RuleCase key={i} c={c} delay={at[i]} next={at[i + 1]} last={i === v.cases.length - 1}/>)}
    </div>
  </div>;
}

function RuleCase({c, delay, next, last}: {c: RuleVisual['cases'][number]; delay: number; next?: number; last: boolean}) {
  const {theme, u, wide} = useMotion();
  // The last branch stays lit once read: it is where the explanation ends.
  const {opacity, enter, active} = useStage(delay, last ? undefined : next);
  const scale = theme.sketchy ? 1.12 : 1;
  return <div style={{opacity, transform: `translateY(${(1 - enter) * 20}px) scale(${active ? 1 : 0.98})`, borderRadius: (theme.sketchy ? 10 : 24) * u,
    border: `${3 * u}px solid ${active ? theme.accent : theme.line}`, background: active ? theme.panel : 'transparent', padding: `${26 * u}px ${30 * u}px`}}>
    <div style={{display: 'flex', alignItems: 'center', gap: 18 * u, flexWrap: 'wrap'}}>
      <span style={{fontSize: 24 * u * scale, fontWeight: 700, letterSpacing: 2 * u, color: theme.onAccent, background: active ? theme.accent : theme.muted, borderRadius: 8 * u, padding: `${4 * u}px ${12 * u}px`}}>NẾU</span>
      <span style={{fontSize: (wide ? 44 : 42) * u * scale, fontWeight: 600, color: theme.accent2}}>{c.when}</span>
    </div>
    <div style={{fontSize: (wide ? 50 : 48) * u * scale, fontWeight: 700, color: active ? theme.accent : theme.ink, marginTop: 14 * u}}>→ {c.then}</div>
    {c.detail && <div style={{fontSize: 32 * u * scale, color: theme.muted, marginTop: 10 * u}}>{c.detail}</div>}
  </div>;
}
