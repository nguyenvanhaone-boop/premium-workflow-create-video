/**
 * Diagram scene (kind "diagram"): geometry drawn from data on a grid, like a
 * teacher sketching on a board. Each element appears when its cue is spoken:
 * points pop in, lines and arrows draw themselves, pixels fill, distance
 * brackets open beside what they measure. The note sums the picture up last.
 */
import React from 'react';
import {interpolate, useCurrentFrame} from 'remotion';
import {Headline, SketchCircle, SketchLine, SketchPath, SketchRect, useDraw, useEnter, useItemFrames, useMotion} from './primitives';
import {LAYER, boxRect, diagramFrame, measureGeometry, placeLabels, toPx, type DiagramFrame, type LabelSpot} from './diagram-layout';
import type {DiagramItem, DiagramTone, DiagramVisual} from './types';

const DEFAULT_TONE: Record<DiagramItem['type'], DiagramTone> = {
  point: 'accent', cell: 'accent', text: 'ink', line: 'accent2', arrow: 'ink', measure: 'accent', box: 'accent2', polygon: 'accent2',
};

export function DiagramScene({v}: {v: DiagramVisual}) {
  const {theme, u, wide, inner, innerHeight} = useMotion();
  // The note is timed like one more item, so it always follows the drawing.
  const at = useItemFrames([...v.items, {cue: v.cue}]);
  // Wide frames put the words beside the drawing so the grid can use the full height.
  const W = wide ? inner * 0.6 : inner;
  const f = diagramFrame(v.grid, W, wide ? innerHeight : Math.max(260 * u, innerHeight - 300 * u - (v.note ? 90 * u : 0)));
  const H = f.height;
  // Later items still appear later; only the stacking follows the layer.
  const order = v.items.map((item, i) => ({item, i})).sort((a, b) => LAYER[a.item.type] - LAYER[b.item.type] || a.i - b.i);
  const paper = useDraw(0, 14);
  const note = useEnter(at[v.items.length]);
  const lines = v.grid.lines !== false;
  // Every label gets a spot clear of the other labels, pixels and points.
  const spots = placeLabels(v.items, f, u, labelSize(u, theme.sketchy));

  const headline = <Headline text={v.headline} size={wide ? 74 : 70}/>;
  const summary = v.note && <div style={{fontSize: (wide ? 46 : 44) * u, fontWeight: 600, color: theme.accent, opacity: note, transform: `translateY(${(1 - note) * 20}px)`}}>{v.note}</div>;
  const drawing = <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{overflow: 'visible'}}>
      {lines && <g opacity={paper} stroke={theme.line} strokeWidth={1.5 * u}>
        {Array.from({length: f.w + 1}, (_, x) => <line key={`x${x}`} x1={f.ox + x * f.cell} y1={f.oy} x2={f.ox + x * f.cell} y2={f.oy + f.h * f.cell}/>)}
        {Array.from({length: f.h + 1}, (_, y) => <line key={`y${y}`} x1={f.ox} y1={f.oy + y * f.cell} x2={f.ox + f.w * f.cell} y2={f.oy + y * f.cell}/>)}
      </g>}
      {v.axes && <Axes f={f}/>}
      {order.map(({item, i}) => <Item key={i} item={item} f={f} spot={spots[i]} delay={at[i]} seed={i + 61}/>)}
    </svg>;

  if (wide) return <div style={{display: 'flex', alignItems: 'center', gap: inner * 0.04, height: '100%'}}>
    <div style={{flex: 1, display: 'grid', gap: 40 * u}}>{headline}{summary}</div>
    {drawing}
  </div>;
  return <div style={{display: 'grid', gap: 36 * u, alignContent: 'center', height: '100%'}}>{headline}{drawing}{summary}</div>;
}

function Axes({f}: {f: DiagramFrame}) {
  const {theme, u} = useMotion();
  const draw = useDraw(4, 18);
  const [o, x, y] = [toPx(f, [0, 0]), toPx(f, [f.w + 0.6, 0]), toPx(f, [0, f.h + 0.6])];
  const size = Math.max(26 * u, Math.min(40 * u, f.cell * 0.32));
  return <g>
    <SketchLine x1={o[0]} y1={o[1]} x2={x[0]} y2={x[1]} arrow progress={draw} color={theme.muted} width={2.5 * u} seed={7}/>
    <SketchLine x1={o[0]} y1={o[1]} x2={y[0]} y2={y[1]} arrow progress={draw} color={theme.muted} width={2.5 * u} seed={8}/>
    <g opacity={draw} fill={theme.muted} fontSize={size} fontFamily={theme.font}>
      <text x={x[0] + size * 0.3} y={x[1] + size * 0.35}>x</text>
      <text x={y[0] - size * 0.35} y={y[1] - size * 0.4}>y</text>
    </g>
  </g>;
}

const labelSize = (u: number, sketchy: boolean) => 38 * u * (sketchy ? 1.15 : 1);

function Label({spot, text, color, delay}: {spot: LabelSpot | null; text?: string; color: string; delay: number}) {
  const {theme, u} = useMotion();
  const show = useEnter(delay);
  if (!text || !spot) return null;
  const {at, anchor} = spot;
  const size = labelSize(u, theme.sketchy);
  // A stroke in the background colour keeps labels readable where they cross a line.
  return <text x={at[0]} y={at[1] + size * 0.35} textAnchor={anchor} fontSize={size} fontWeight={600} fontFamily={theme.font} fill={color} opacity={show}
    stroke={theme.bg} strokeWidth={8 * u} strokeLinejoin="round" style={{paintOrder: 'stroke'}}>{text}</text>;
}

function Item({item, f, spot, delay, seed}: {item: DiagramItem; f: DiagramFrame; spot: LabelSpot | null; delay: number; seed: number}) {
  const {theme, u} = useMotion();
  const frame = useCurrentFrame();
  const pop = useEnter(delay, true);
  const draw = useDraw(delay, 20);
  const color = {ink: theme.ink, accent: theme.accent, accent2: theme.accent2, muted: theme.muted}[item.tone ?? DEFAULT_TONE[item.type]];
  const stroke = 4 * u;
  const after = delay + 12;
  // A ring that widens and fades once, pointing the eye at a point or pixel as it arrives.
  const ring = (centre: [number, number], from: number) => {
    const t = interpolate(frame, [delay, delay + 20], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
    return t > 0 && t < 1 ? <circle cx={centre[0]} cy={centre[1]} r={from + t * f.cell * 0.4} fill="none" stroke={color} strokeWidth={3 * u} opacity={1 - t}/> : null;
  };

  switch (item.type) {
    case 'point': {
      const p = toPx(f, item.at);
      const r = Math.max(10 * u, Math.min(22 * u, f.cell * 0.13));
      return <g>
        {ring(p, r)}
        <g transform={`translate(${p[0]} ${p[1]}) scale(${pop}) translate(${-p[0]} ${-p[1]})`}>
          <SketchCircle cx={p[0]} cy={p[1]} d={r * 2} progress={1} color={color} fill={color} width={stroke} seed={seed}/>
        </g>
        <Label spot={spot} text={item.label} color={color} delay={after}/>
      </g>;
    }
    case 'cell': {
      const p = toPx(f, item.at);
      const s = f.cell * 0.56;
      const filled = item.style !== 'outline';
      return <g>
        {ring(p, s / 2)}
        <g opacity={pop} transform={`translate(${p[0]} ${p[1]}) scale(${0.6 + 0.4 * pop}) translate(${-p[0]} ${-p[1]})`}>
          <SketchRect x={p[0] - s / 2} y={p[1] - s / 2} w={s} h={s} r={8 * u} progress={filled ? 1 : draw} color={color} fill={filled ? color : undefined} width={stroke} seed={seed}/>
        </g>
        <Label spot={spot} text={item.label} color={color} delay={after}/>
      </g>;
    }
    case 'text':
      return <Label spot={spot} text={item.label} color={color} delay={delay}/>;
    case 'line': {
      const [a, b] = [toPx(f, item.from), toPx(f, item.to)];
      return <g>
        {item.dashed
          ? <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={stroke} strokeDasharray={`${14 * u} ${12 * u}`} strokeLinecap="round" opacity={draw}/>
          : <SketchLine x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} progress={draw} color={color} width={stroke} seed={seed}/>}
        <Label spot={spot} text={item.label} color={color} delay={after}/>
      </g>;
    }
    case 'arrow': {
      const [a, b] = [toPx(f, item.from), toPx(f, item.to)];
      return <g>
        <SketchLine x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} arrow progress={draw} color={color} width={stroke} seed={seed}/>
        <Label spot={spot} text={item.label} color={color} delay={after}/>
      </g>;
    }
    case 'measure': {
      const m = measureGeometry(f, item.from, item.to);
      return <g>
        <SketchLine x1={m.a[0]} y1={m.a[1]} x2={m.b[0]} y2={m.b[1]} progress={draw} color={color} width={3 * u} seed={seed}/>
        {m.ticks.map(([p, q], k) => <SketchLine key={k} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} progress={draw} color={color} width={3 * u} seed={seed + k + 1}/>)}
        <Label spot={spot} text={item.label} color={color} delay={after}/>
      </g>;
    }
    case 'polygon': {
      // The outline draws itself round the shape, then a light fill comes in.
      const corners = item.points.map((p) => toPx(f, p));
      return <g>
        <polygon points={corners.map((p) => p.join(',')).join(' ')} fill={color} opacity={0.16 * draw}/>
        <SketchPath points={[...corners, corners[0]]} progress={draw} color={color} width={3.5 * u} seed={seed}/>
        <Label spot={spot} text={item.label} color={color} delay={after}/>
      </g>;
    }
    case 'box': {
      const r = boxRect(f, item.from, item.to);
      return <g>
        <SketchRect x={r.x} y={r.y} w={r.w} h={r.h} r={14 * u} progress={draw} color={color} width={3 * u} seed={seed}/>
        <Label spot={spot} text={item.label} color={color} delay={after}/>
      </g>;
    }
  }
}
