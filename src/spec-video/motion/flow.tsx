/**
 * Flow scene (kind "flow"): a process as boxes joined by arrows. Each box
 * appears when its cue is spoken and the arrow into it draws just before; once
 * the chain is complete a token keeps travelling along the arrows, lighting up
 * each box it reaches, so the diagram stays alive while the narration explains it.
 */
import React, {useMemo} from 'react';
import {useCurrentFrame} from 'remotion';
import {Headline, MotionIcon, SketchLine, SketchPath, SketchRect, useDraw, useEnter, useItemFrames, useMotion} from './primitives';
import {flowLayout, pointAt, type FlowBox} from './flow-layout';
import type {FlowVisual} from './types';

/** Frames the token takes along one arrow. */
const PER_EDGE = 26;

export function FlowScene({v}: {v: FlowVisual}) {
  const {theme, u, wide, inner, innerHeight} = useMotion();
  const frame = useCurrentFrame();
  const at = useItemFrames(v.items);
  const column = !wide && innerHeight > inner * 1.2;
  const W = inner;
  const H = Math.max(240 * u, innerHeight - (wide ? 250 : 290) * u);
  const {boxes, edges, vertical} = useMemo(() => flowLayout(v.items.length, v.layout, W, H, u, column), [v.items.length, v.layout, W, H, u, column]);
  const n = v.items.length;
  // The arrow into box i draws in the frames just before box i appears; the loop-closing arrow follows the last box.
  const edgeStart = edges.map((e) => (e.to === 0 ? at[n - 1] + 14 : Math.max(at[e.from] + 4, at[e.to] - 12)));
  const ready = Math.max(...edgeStart.map((s) => s + 14), at[n - 1] + 10);
  const travel = frame - ready;
  const pos = travel >= 0 && edges.length ? travel / PER_EDGE : -1;
  const edge = pos >= 0 ? Math.floor(pos) % edges.length : -1;
  const f = pos >= 0 ? pos - Math.floor(pos) : 0;
  const glow = (i: number) => (edge < 0 ? 0 : Math.max(edges[edge].to === i ? Math.max(0, (f - 0.75) / 0.25) : 0, edges[edge].from === i ? Math.max(0, 1 - f / 0.3) : 0));
  const token = edge >= 0 ? pointAt(edges[edge].points, f) : null;
  const centre = useDraw(ready - 10, 20);

  return <div style={{display: 'grid', gap: 50 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 80 : 72}/>
    <div style={{position: 'relative', width: W, height: H}}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        {v.layout === 'cycle' && H > 520 * u && <g opacity={0.28 * centre} transform={`translate(${W / 2} ${H / 2}) rotate(${frame * 1.2})`}>
          <g transform={`translate(${-60 * u} ${-60 * u})`}><MotionIcon name="RefreshCw" size={120 * u} color={theme.accent2} stroke={1.6}/></g>
        </g>}
        {edges.map((e, i) => <Edge key={i} points={e.points} delay={edgeStart[i]} seed={i + 51}/>)}
        {token && <g>
          <circle cx={token[0]} cy={token[1]} r={26 * u} fill={theme.accent} opacity={0.18}/>
          <circle cx={token[0]} cy={token[1]} r={13 * u} fill={theme.accent}/>
        </g>}
      </svg>
      {v.items.map((item, i) => <Node key={i} item={item} box={boxes[i]} delay={at[i]} glow={glow(i)} vertical={vertical} index={i}/>)}
    </div>
  </div>;
}

function Edge({points, delay, seed}: {points: [number, number][]; delay: number; seed: number}) {
  const {theme} = useMotion();
  const draw = useDraw(delay, 14);
  if (points.length < 2) return null;
  const tail = points[Math.max(0, points.length - 4)];
  const tip = points[points.length - 1];
  const width = theme.sketchy ? 3.5 : 3;
  return <>
    <SketchPath points={points} progress={draw} color={theme.sketchy ? theme.ink : theme.muted} width={width} seed={seed}/>
    <SketchLine x1={tail[0]} y1={tail[1]} x2={tip[0]} y2={tip[1]} arrow progress={Math.max(0, (draw - 0.8) / 0.2)} color={theme.sketchy ? theme.ink : theme.muted} width={width} seed={seed + 7}/>
  </>;
}

/**
 * Largest font (40u down to 24u) at which the label fits the box, estimating
 * glyph width as a share of the font size (narrower for the hand-written face).
 */
function fitFont(label: string, width: number, height: number, u: number, sketchy: boolean) {
  const glyph = sketchy ? 0.46 : 0.56;
  for (let size = 40 * u; size > 24 * u; size -= 2 * u) {
    const scaled = size * (sketchy ? 1.12 : 1);
    let lines = 1, used = 0;
    for (const word of label.split(/\s+/)) {
      const wordWidth = word.length * glyph * scaled;
      if (used && used + glyph * scaled + wordWidth > width) { lines++; used = wordWidth; } else used += (used ? glyph * scaled : 0) + wordWidth;
    }
    if (lines * scaled * 1.18 <= height && used <= width) return scaled;
  }
  return 24 * u * (sketchy ? 1.12 : 1);
}

function Node({item, box, delay, glow, vertical, index}: {item: FlowVisual['items'][number]; box: FlowBox; delay: number; glow: number; vertical: boolean; index: number}) {
  const {theme, u} = useMotion();
  const pop = useEnter(delay, true);
  const outline = useDraw(delay, 16);
  const {w, h} = box;
  const icon = Math.min(h * (vertical ? 0.42 : 0.62), (w < 360 * u ? 84 : 112) * u);
  const font = fitFont(item.label, vertical ? w - 44 * u : w - icon - 66 * u, vertical ? h - icon - 50 * u : h - 28 * u, u, theme.sketchy);
  return <div style={{position: 'absolute', left: box.x - w / 2, top: box.y - h / 2, width: w, height: h, opacity: Math.min(1, pop * 2), transform: `scale(${0.86 + 0.14 * pop + 0.04 * glow})`}}>
    {theme.sketchy
      ? <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <SketchRect x={3} y={3} w={w - 6} h={h - 6} progress={outline} color={theme.ink} width={3} seed={index + 61}/>
        <g opacity={glow}><SketchRect x={3} y={3} w={w - 6} h={h - 6} progress={1} color={theme.accent} width={4} fill={theme.marker} seed={index + 71}/></g>
      </svg>
      : <div style={{position: 'absolute', inset: 0, borderRadius: 24 * u, background: theme.panel, opacity: outline,
        border: `${2 * u}px solid ${glow > 0.05 ? theme.accent : theme.line}`, boxShadow: `0 0 ${46 * u * glow}px ${theme.accent}66`}}/>}
    <div style={{position: 'relative', height: '100%', boxSizing: 'border-box', padding: `${14 * u}px ${22 * u}px`, display: 'flex', flexDirection: vertical ? 'column' : 'row',
      alignItems: 'center', justifyContent: vertical ? 'center' : 'flex-start', gap: (vertical ? 16 : 22) * u, textAlign: vertical ? 'center' : 'left'}}>
      <div style={{flex: 'none', width: icon, height: icon, borderRadius: '50%', display: 'grid', placeItems: 'center', background: glow > 0.05 || !theme.sketchy ? theme.accent : 'transparent',
        border: theme.sketchy ? `${3 * u}px solid ${theme.accent}` : 'none'}}>
        <MotionIcon name={item.icon} size={icon * 0.52} color={glow > 0.05 || !theme.sketchy ? theme.onAccent : theme.accent}/>
      </div>
      <div style={{fontSize: font, lineHeight: 1.18, fontWeight: theme.sketchy ? 400 : 700, color: theme.ink, overflowWrap: 'anywhere'}}>{item.label}</div>
    </div>
  </div>;
}
