/**
 * PLACEHOLDERS for the four scene kinds owned by team members. Each shows its
 * data plainly so videos still render while the real scene is being built.
 *
 * Owner replaces the body of their component (keep the name and props) and
 * deletes the "Tạm thời" tag. Brief, contract and checklist: docs/motion/.
 *   ChartScene    → Thái   (docs/motion/chart.md)
 *   MapScene      → Lâm    (docs/motion/map.md)
 *   CompareScene  → Duy    (docs/motion/compare.md)
 *   TimelineScene → Khang  (docs/motion/timeline.md)
 */
import React from 'react';
import {Headline, Reveal, useItemFrames, useMotion} from './primitives';
import type {ChartVisual, CompareVisual, MapVisual, TimelineVisual} from './types';

function Rows({headline, rows, delays}: {headline: string; rows: [string, string][]; delays?: number[]}) {
  const {theme, u} = useMotion();
  return <div style={{display: 'grid', gap: 44 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={headline} size={76}/>
    <div style={{display: 'grid', gap: 22 * u}}>
      {rows.map(([left, right], i) => <Reveal key={i} delay={delays?.[i] ?? 12 + i * 8}>
        <div style={{display: 'flex', justifyContent: 'space-between', gap: 30 * u, padding: `${18 * u}px ${28 * u}px`, borderRadius: 16 * u, border: `${2 * u}px solid ${theme.line}`, fontSize: 40 * u * (theme.sketchy ? 1.1 : 1)}}>
          <span style={{color: theme.ink}}>{left}</span><span style={{color: theme.accent, fontWeight: 700}}>{right}</span>
        </div>
      </Reveal>)}
    </div>
    <span style={{justifySelf: 'start', fontSize: 22 * u, color: theme.muted, opacity: 0.6}}>Tạm thời</span>
  </div>;
}

export function ChartScene({v}: {v: ChartVisual}) {
  return <Rows headline={v.headline} rows={v.points.map((p) => [p.label, `${p.value.toLocaleString('vi-VN')}${v.unit ? ` ${v.unit}` : ''}`])}/>;
}

export function MapScene({v}: {v: MapVisual}) {
  return <Rows headline={v.headline} rows={v.countries.map((c) => [c.name, c.label ?? ''])}/>;
}

export function CompareScene({v}: {v: CompareVisual}) {
  const rows: [string, string][] = Array.from({length: Math.max(v.left.items.length, v.right.items.length)}, (_, i) => [v.left.items[i] ?? '', v.right.items[i] ?? '']);
  return <Rows headline={v.headline} rows={[[v.left.label, v.right.label], ...rows]}/>;
}

export function TimelineScene({v}: {v: TimelineVisual}) {
  const delays = useItemFrames(v.items);
  return <Rows headline={v.headline} rows={v.items.map((item) => [item.when, item.label])} delays={delays}/>;
}
