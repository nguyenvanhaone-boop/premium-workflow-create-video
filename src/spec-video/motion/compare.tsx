/** Paired reveals, aligned columns and independently sized stacked panels. */
import React from 'react';
import {spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {Headline, SketchCircle, SketchLine, SketchRect, useDraw, useMotion} from './primitives';
import {GLYPH, compareLayout, compareTiming} from './compare-layout';
import type {CompareVisual} from './types';

type Layout = ReturnType<typeof compareLayout>;
type Timing = ReturnType<typeof compareTiming>;

// useEnter has no duration argument; bound these springs so short scenes
// finish their reveals before the reading hold begins.
function useCompareEnter(delay: number, duration: number, pop = false) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: frame - delay, fps, durationInFrames: duration,
    config: pop ? {damping: 14, mass: 0.6} : {damping: 200, mass: 0.7}});
}

export function CompareScene({v}: {v: CompareVisual}) {
  const {theme, u, wide, inner, innerHeight, scene} = useMotion();
  const {width, height, fps} = useVideoConfig();
  const portrait = height / width >= 1.2;
  const layout = compareLayout(v, inner / u, innerHeight / u, portrait, theme.sketchy ? GLYPH.hand : GLYPH.sans);
  const timing = compareTiming(scene.durationFrames, fps, layout.pairs.length);
  const divider = useDraw(timing.vs, timing.enter);
  const {stacked, leftPanelHeight, panelWidth, boardHeight, gap} = layout;
  return <div data-compare-layout={stacked ? 'stacked' : 'columns'} style={{height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0}}>
    <div data-compare-text="headline" style={{flex: 'none', height: layout.headlineHeight * u, marginBottom: layout.titleGap * u}}>
      <Headline text={v.headline} phrase={v.highlight} size={layout.headlineFont / (wide ? 1.1 : 1) / (theme.sketchy ? 1.12 : 1)}/>
    </div>
    <div style={{position: 'relative', flex: 'none', width: inner, height: boardHeight * u}}>
      <Panel side={-1} label={v.left.label} layout={layout} timing={timing}/>
      <Panel side={1} label={v.right.label} layout={layout} timing={timing}/>
      <svg width={inner} height={boardHeight * u} viewBox={`0 0 ${layout.width} ${boardHeight}`} style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
        {stacked
          ? <SketchLine x1={12} y1={leftPanelHeight + gap / 2} x2={layout.width - 12} y2={leftPanelHeight + gap / 2} progress={divider} color={theme.line}/>
          : <SketchLine x1={panelWidth + gap / 2} y1={12} x2={panelWidth + gap / 2} y2={boardHeight - 12} progress={divider} color={theme.line}/>}
      </svg>
      <Versus layout={layout} timing={timing}/>
    </div>
  </div>;
}

function Panel({side, label, layout, timing}: {side: -1 | 1; label: string; layout: Layout; timing: Timing}) {
  const {theme, u} = useMotion();
  const delay = side < 0 ? timing.left : timing.right;
  const p = useCompareEnter(delay, timing.enter);
  const draw = useDraw(delay, timing.enter);
  const color = side < 0 ? theme.accent : theme.accent2;
  const {panelWidth: w, pad, stacked} = layout;
  const headerHeight = side < 0 ? layout.leftHeaderHeight : layout.rightHeaderHeight;
  const h = side < 0 ? layout.leftPanelHeight : layout.rightPanelHeight;
  const rowHeights = stacked ? (side < 0 ? layout.leftRowHeights : layout.rightRowHeights) : layout.rowHeights;
  return <div data-compare-panel={side < 0 ? 'left' : 'right'} style={{position: 'absolute', width: w * u, height: h * u,
    left: !stacked && side > 0 ? (w + layout.gap) * u : 0, top: stacked && side > 0 ? (layout.leftPanelHeight + layout.gap) * u : 0,
    opacity: p, transform: `translateX(${(1 - p) * side * (w + layout.gap) * u}px)`}}>
    <svg width={w * u} height={h * u} viewBox={`0 0 ${w} ${h}`} style={{position: 'absolute', inset: 0}}>
      <rect x={6} y={6} width={w - 12} height={h - 12} rx={18} fill={theme.panel}/>
      {!theme.sketchy && <rect x={6} y={6} width={w - 12} height={h - 12} rx={18} fill={color} opacity={0.08}/>}
      <SketchRect x={6} y={6} w={w - 12} h={h - 12} progress={draw} color={color} width={theme.sketchy ? 3 : 2} seed={side < 0 ? 31 : 32}/>
      <SketchLine x1={pad} y1={pad + headerHeight - 14} x2={w - pad} y2={pad + headerHeight - 14} progress={draw} color={color} width={2}/>
    </svg>
    <div style={{position: 'relative', padding: pad * u}}>
      <div data-compare-text="label" style={{height: headerHeight * u, fontFamily: theme.display, fontSize: layout.labelFont * u,
        fontWeight: theme.headlineWeight, color, lineHeight: 1.2, overflowWrap: 'anywhere'}}>{label}</div>
      {/* Rows may grow past the estimate, so a line the estimate missed pushes the next point down instead of under it. */}
      <div style={{display: 'grid', gridTemplateRows: rowHeights.map((row) => `minmax(${row * u}px, auto)`).join(' '), rowGap: layout.rowGap * u}}>
        {layout.pairs.slice(0, rowHeights.length).map((pair, i) => <Point key={i} text={side < 0 ? pair.left : pair.right} index={i} side={side} font={layout.font} delay={timing.pairs[i]} duration={timing.enter}/>)}
      </div>
    </div>
  </div>;
}

function Versus({layout, timing}: {layout: Layout; timing: Timing}) {
  const {theme, u} = useMotion();
  const pop = useCompareEnter(timing.vs, timing.enter, true);
  const draw = useDraw(timing.vs, timing.enter);
  const d = 82;
  return <div data-compare-vs style={{position: 'absolute', left: (layout.width / 2 - d / 2) * u,
    top: (layout.stacked ? layout.leftPanelHeight + (layout.gap - d) / 2 : layout.pad + (layout.headerHeight - d) / 2) * u,
    width: d * u, height: d * u, display: 'grid', placeItems: 'center', opacity: Math.min(1, pop), transform: `scale(${pop})`}}>
    <svg viewBox="0 0 100 100" width={d * u} height={d * u} style={{position: 'absolute', inset: 0}}>
      <circle cx={50} cy={50} r={47} fill={theme.bg}/>
      <SketchCircle cx={50} cy={50} d={88} progress={draw} color={theme.ink} width={2.5} seed={77}/>
    </svg>
    <span style={{position: 'relative', fontFamily: theme.display, fontSize: 30 * u, fontWeight: theme.headlineWeight}}>VS</span>
  </div>;
}

function Point({text, index, side, font, delay, duration}: {text?: string; index: number; side: -1 | 1; font: number; delay: number; duration: number}) {
  const {theme, u} = useMotion();
  const p = useCompareEnter(delay, duration);
  const draw = useDraw(delay, duration);
  const color = side < 0 ? theme.accent : theme.accent2;
  return <div data-compare-pair={index} data-compare-empty={!text || undefined} style={{display: 'flex', alignItems: 'flex-start', gap: 14 * u, minWidth: 0,
    paddingTop: 8 * u, opacity: p, transform: `translateX(${(1 - p) * side * 18 * u}px)`}}>
    {text && <>
      <svg viewBox="0 0 28 28" width={28 * u} height={28 * u} style={{flex: 'none', marginTop: Math.max(0, (font * 1.3 - 28) / 2) * u}}>
        <SketchCircle cx={14} cy={14} d={18} progress={draw} color={color} width={2} fill={theme.sketchy ? undefined : color} seed={index * 2 + (side < 0 ? 3 : 4)}/>
      </svg>
      <span data-compare-text="point" style={{minWidth: 0, overflowWrap: 'anywhere', fontSize: font * u, lineHeight: 1.3, fontWeight: theme.sketchy ? 400 : 600}}>{text}</span>
    </>}
  </div>;
}
