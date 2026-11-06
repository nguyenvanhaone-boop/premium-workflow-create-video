/**
 * Map scene: the world draws itself, the camera eases in on the countries the
 * scene names, and each one lights up in turn with a pin and its label.
 * Hatched on paper, glowing at night; names that are not found are skipped.
 */
import React, {useMemo} from 'react';
import {interpolate, useCurrentFrame} from 'remotion';
import {Headline, Reveal, useDraw, useEnter, useItemFrames, useMotion} from './primitives';
import {layoutMap} from './map-geo';
import type {MapVisual} from './types';

export function MapScene({v}: {v: MapVisual}) {
  const {theme, u, wide, inner, innerHeight} = useMotion();
  const frame = useCurrentFrame();
  // The map takes what the headline and note leave of the safe area.
  const head = (wide ? 130 : 220) * u, foot = v.note ? 80 * u : 0;
  // The layout shrinks the box to the world's height when the camera stays wide, so no empty sea shows.
  const width = inner, room = Math.max(320 * u, Math.min(innerHeight - head - foot - 40 * u, wide ? Infinity : width * 1.1));
  const layout = useMemo(() => layoutMap(v.countries, width, room), [v.countries, width, room]);
  const {height, start, camera} = layout;
  const draw = useDraw(0, 26);
  const zoom = useEnter(20);
  const k = interpolate(zoom, [0, 1], [start.k, camera.k]);
  const x = interpolate(zoom, [0, 1], [start.x, camera.x]);
  const y = interpolate(zoom, [0, 1], [start.y, camera.y]);
  // Countries light up one after another once the camera has arrived (or on their cue).
  // Countries carry no cue, so they are spread evenly through the scene.
  const appear = useItemFrames(useMemo(() => layout.marks.map(() => ({})), [layout.marks]));
  const at = layout.marks.map((_, i) => Math.max(34 + i * 10, appear[i] ?? 0));
  const shown = at.map((start) => interpolate(frame, [start, start + 12], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
  const current = shown.reduce((last, s, i) => (s > 0 ? i : last), -1);
  const pin = 14 * u, fontSize = (wide ? 30 : 34) * u * (theme.sketchy ? 1.1 : 1);
  return <div style={{display: 'grid', gap: 20 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 70 : 72}/>
    <div style={{position: 'relative', width, height, borderRadius: (theme.sketchy ? 8 : 20) * u, overflow: 'hidden', background: theme.sketchy ? 'transparent' : `${theme.panel}99`}}>
      <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
        <defs>
          <pattern id="map-hatch" width={8 * u} height={8 * u} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={8 * u} stroke={theme.accent} strokeWidth={3 * u}/>
          </pattern>
          <filter id="map-glow"><feGaussianBlur stdDeviation={4 * u}/></filter>
        </defs>
        <g transform={`translate(${x} ${y}) scale(${k})`}>
          {layout.shapes.map((s, i) => <path key={i} d={s.d} fill={theme.sketchy ? 'none' : theme.line} fillOpacity={draw * 0.9}
            stroke={theme.sketchy ? theme.ink : theme.muted} strokeOpacity={theme.sketchy ? 0.55 : 0.45} strokeWidth={(theme.sketchy ? 1.4 : 0.8) * u}
            vectorEffect="non-scaling-stroke" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - draw}/>)}
          {layout.marks.map((m, i) => <g key={m.name} opacity={shown[i]}>
            {!theme.sketchy && <path d={m.d} fill={theme.accent} opacity={0.5} filter="url(#map-glow)"/>}
            <path d={m.d} fill={theme.sketchy ? 'url(#map-hatch)' : theme.accent} fillOpacity={i === current ? 1 : 0.8}
              stroke={theme.sketchy ? theme.accent : theme.ink} strokeWidth={(i === current ? 2.4 : 1.2) * u} vectorEffect="non-scaling-stroke"/>
          </g>)}
        </g>
      </svg>
      {/* Pins and labels sit above the map so they keep their size while the camera zooms. */}
      {layout.marks.map((m, i) => {
        // Keep the label inside the map: estimate its width from its text.
        const half = ((m.name.length + (m.label?.length ?? 0) + 1) * fontSize * 0.58 + 28 * u) / 2;
        const px = Math.min(width - half - 6 * u, Math.max(half + 6 * u, m.at[0] * k + x)), py = m.at[1] * k + y;
        const above = i % 2 === 0 || py > height * 0.7;
        const pop = interpolate(frame, [at[i], at[i] + 10], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        return <div key={m.name} style={{position: 'absolute', left: px, top: py, opacity: shown[i], transform: `translate(-50%, ${above ? 'calc(-100% - ' + pin * 1.4 + 'px)' : pin * 1.4 + 'px'}) scale(${0.7 + 0.3 * pop})`,
          whiteSpace: 'nowrap', padding: `${6 * u}px ${14 * u}px`, borderRadius: 999, background: i === current ? theme.accent : theme.panel, color: i === current ? theme.onAccent : theme.ink,
          border: `${2 * u}px solid ${theme.accent}`, fontSize, fontWeight: theme.sketchy ? 400 : 700, boxShadow: theme.sketchy ? 'none' : `0 ${6 * u}px ${18 * u}px rgba(0,0,0,.25)`}}>
          {m.label && <span style={{marginRight: 10 * u, opacity: 0.85}}>{m.label}</span>}{m.name}
          <span style={{position: 'absolute', left: '50%', [above ? 'top' : 'bottom']: '100%', width: pin, height: pin, marginLeft: -pin / 2, marginTop: above ? pin * 0.6 : 0, marginBottom: above ? 0 : pin * 0.6,
            borderRadius: '50%', background: theme.accent, border: `${3 * u}px solid ${theme.ink}`}}/>
        </div>;
      })}
      {!layout.marks.length && <div style={{position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: theme.muted, fontSize}}>{v.countries.map((c) => c.name).join(' · ')}</div>}
    </div>
    {v.note && <Reveal delay={40}><div style={{fontSize: 32 * u * (theme.sketchy ? 1.1 : 1), color: theme.muted}}>{v.note}</div></Reveal>}
  </div>;
}
