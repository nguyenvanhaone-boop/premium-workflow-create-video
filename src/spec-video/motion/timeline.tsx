/**
 * Timeline scene: a line draws itself to each milestone as it is spoken; the
 * dot pops, then the date (large) and the event (small) appear beside it. The
 * milestone being spoken stands out, earlier ones step back. Vertical with
 * milestones alternating left and right on tall frames, horizontal with labels
 * alternating above and below on wide ones.
 */
import React from 'react';
import {interpolate, useCurrentFrame} from 'remotion';
import {Canvas, Headline, SketchCircle, SketchLine, useItemFrames, useMotion} from './primitives';
import type {TimelineVisual} from './types';

export function TimelineScene({v}: {v: TimelineVisual}) {
  const {theme, u, wide, inner, innerHeight} = useMotion();
  const frame = useCurrentFrame();
  const items = v.items.slice(0, 6);
  const appear = useItemFrames(items).map((f, i) => Math.max(14 + i * 6, f));
  const shown = appear.map((start) => interpolate(frame, [start, start + 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const current = shown.reduce((last, s, i) => (s > 0 ? i : last), -1);
  const n = items.length;
  const head = (wide ? 130 : 220) * u;
  // Wide frames only need room for one row of labels above and below the line, so the scene stays centred.
  const width = inner, height = Math.max(300 * u, Math.min(innerHeight - head - 30 * u, wide ? 380 * u : Infinity));
  const scale = theme.sketchy ? 1.1 : 1;
  // Milestone positions along the line, with room at both ends; on short vertical boxes enough room for the first and last label.
  const pad = wide ? 0.08 : Math.min(0.2, Math.max(0.08, (110 * u) / height));
  const along = (i: number) => (n === 1 ? 0.5 : pad + ((1 - 2 * pad) * i) / (n - 1));
  // The line reaches the newest milestone as it appears.
  // Keyframes (frame → share of the line), kept strictly increasing even when two milestones are spoken close together.
  const keys: [number, number][] = [];
  appear.forEach((f, i) => {
    for (const [t, share] of [[f - 6, i ? along(i - 1) : 0], [f + 4, along(i)]] as [number, number][]) keys.push([Math.max(t, (keys.length ? keys[keys.length - 1][0] : -Infinity) + 1), share]);
  });
  const reach = keys.length ? interpolate(frame, keys.map((k) => k[0]), keys.map((k) => k[1]), {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : 0;
  const end = n && current >= n - 1 ? interpolate(frame, [keys[keys.length - 1][0], keys[keys.length - 1][0] + 20], [along(n - 1), 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}) : reach;
  const dot = (wide ? 30 : 34) * u;
  const point = (i: number): [number, number] => (wide ? [along(i) * width, height / 2] : [width / 2, along(i) * height]);
  const label = (i: number): React.CSSProperties => {
    const [x, y] = point(i), side = i % 2 === 0;
    const box = wide ? width / Math.max(n, 2) * 1.15 : width / 2 - dot * 1.4;
    return wide
      ? {left: x - box / 2, width: box, textAlign: 'center', ...(side ? {bottom: height - y + dot * 1.1} : {top: y + dot * 1.1})}
      : {top: y, transform: 'translateY(-50%)', width: box, ...(side ? {right: width - x + dot * 1.2, textAlign: 'right'} : {left: x + dot * 1.2})};
  };
  const [sx, sy] = wide ? [0, height / 2] : [width / 2, 0];
  const [ex, ey] = wide ? [width * end, height / 2] : [width / 2, height * end];
  return <div style={{display: 'grid', gap: 30 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 70 : 72}/>
    <div style={{position: 'relative', width, height}}>
      <Canvas width={width} height={height} style={{position: 'absolute', inset: 0, width, height}}>
        {/* The whole route faintly, then the travelled part drawn over it. */}
        <SketchLine x1={sx} y1={sy} x2={wide ? width : width / 2} y2={wide ? height / 2 : height} progress={1} color={theme.line} width={4 * u} seed={3}/>
        <SketchLine x1={sx} y1={sy} x2={ex} y2={ey} progress={1} color={theme.accent} width={(theme.sketchy ? 4 : 6) * u} seed={5}/>
        {items.map((_, i) => {
          const [x, y] = point(i);
          const pop = interpolate(frame, [appear[i], appear[i] + 8, appear[i] + 14], [0, 1.25, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const now = i === current;
          return <g key={i} opacity={shown[i] ? 1 : 0}>
            {now && !theme.sketchy && <circle cx={x} cy={y} r={dot * 0.95} fill={theme.accent} opacity={0.25 + 0.15 * Math.sin(frame / 5)}/>}
            <g transform={`translate(${x} ${y}) scale(${pop}) translate(${-x} ${-y})`}>
              <SketchCircle cx={x} cy={y} d={dot * (now ? 1.15 : 0.85)} progress={1} color={now ? theme.accent : theme.muted} width={3 * u}
                fill={now ? theme.accent : theme.panel} seed={11 + i}/>
            </g>
          </g>;
        })}
      </Canvas>
      {items.map((item, i) => {
        const now = i === current;
        return <div key={i} style={{position: 'absolute', ...label(i), opacity: shown[i] * (now || current < 0 ? 1 : 0.6),
          transform: `${label(i).transform ?? ''} translate${wide ? 'Y' : 'X'}(${(1 - shown[i]) * (i % 2 ? 1 : -1) * 24 * u}px)`}}>
          <div style={{fontFamily: theme.display, fontWeight: theme.headlineWeight, fontSize: (wide ? 46 : 58) * u * scale * (now ? 1.08 : 1), color: now ? theme.accent : theme.ink, lineHeight: 1.05}}>{item.when}</div>
          <div style={{fontSize: (wide ? 30 : 36) * u * scale, color: now ? theme.ink : theme.muted, lineHeight: 1.25, marginTop: 6 * u}}>{item.label}</div>
        </div>;
      })}
    </div>
  </div>;
}
