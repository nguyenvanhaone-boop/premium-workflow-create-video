/**
 * What makes each look more than a palette: the moving backdrop behind every
 * scene and the chrome drawn over it (theme.backdrop / theme.chrome). Both are
 * pure functions of the frame, drawn with CSS gradients and SVG, so every look
 * renders the same way in the Studio preview and on the server.
 */
import React from 'react';
import {AbsoluteFill, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {getWaveformPortion, useAudioData} from '@remotion/media-utils';
import type {MotionTheme} from './theme';
import type {MotionScene} from './types';

type ChromeSpec = {video: {title: string; date: string; kicker?: string}; scenes: MotionScene[]};

/** Safe-area unit shared with SceneFrame: square frames draw everything smaller. */
function useUnit() {
  const {width, height} = useVideoConfig();
  const wide = width / height > 1.2;
  const square = !wide && height / width < 1.2;
  return {width, height, wide, u: (Math.min(width, height) / 1080) * (square ? 0.7 : 1), pad: (wide ? 140 : 84) * (Math.min(width, height) / 1080) * (square ? 0.7 : 1)};
}

/** Deterministic pseudo-random numbers, so a backdrop looks the same on every render. */
const rand = (seed: number) => { const x = Math.sin(seed * 12.9898) * 43758.5453; return x - Math.floor(x); };

// ─── Backdrops ─────────────────────────────────────────────────────────────────

export function Backdrop({theme}: {theme: MotionTheme}) {
  const frame = useCurrentFrame();
  const {width, height, wide, u} = useUnit();
  const fill = (background: string, extra?: React.CSSProperties) => <AbsoluteFill style={{background, ...extra}}/>;
  switch (theme.backdrop) {
    case 'dots':
      return fill(theme.bg, {backgroundImage: `radial-gradient(${theme.line} 1.6px, transparent 1.6px)`, backgroundSize: '44px 44px'});
    case 'stage': {
      // Two bright lights circling the stage over slow diagonal stripes.
      const a = frame / 40;
      return fill(`radial-gradient(1100px 900px at ${50 + Math.cos(a) * 30}% ${30 + Math.sin(a) * 18}%, ${theme.accent2}55, transparent 60%), radial-gradient(1000px 800px at ${50 - Math.cos(a) * 30}% ${75 - Math.sin(a) * 15}%, ${theme.accent}30, transparent 60%), repeating-linear-gradient(135deg, transparent 0 70px, rgba(255,255,255,.035) 70px 140px), ${theme.bg}`,
        {backgroundPosition: `0 0, 0 0, ${frame * 1.2}px 0, 0 0`});
    }
    // A still board: one soft light in the top corner, so long reading holds feel calm.
    case 'board':
      return fill(`radial-gradient(1500px 1200px at 82% 14%, ${theme.accent2}2E, transparent 62%), ${theme.bg}`);
    case 'film':
      return <AbsoluteFill style={{background: theme.bg}}>
        {/* A warm light leak drifting across the top, a dark vignette and moving grain. */}
        <AbsoluteFill style={{background: `radial-gradient(${900 * u}px ${700 * u}px at ${20 + Math.sin(frame / 120) * 12}% 8%, ${theme.accent}26, transparent 65%), radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(0,0,0,.42) 100%)`}}/>
        <Grain seed={Math.floor(frame / 2) % 8} opacity={0.09}/>
      </AbsoluteFill>;
    case 'haze': {
      const motes = Array.from({length: 16}, (_, i) => {
        const x = rand(i + 1) * 100, speed = 0.04 + rand(i + 7) * 0.05, size = (6 + rand(i + 3) * 10) * u;
        const y = 105 - ((rand(i + 5) * 100 + frame * speed) % 115);
        return <div key={i} style={{position: 'absolute', left: `${x + Math.sin(frame / 60 + i) * 1.5}%`, top: `${y}%`, width: size, height: size, borderRadius: '50%', background: theme.accent2, opacity: 0.18 + rand(i + 9) * 0.2, filter: `blur(${2 * u}px)`}}/>;
      });
      return <AbsoluteFill style={{background: `radial-gradient(${1300 * u}px ${1000 * u}px at ${30 + Math.sin(frame / 200) * 8}% 18%, ${theme.accent2}33, transparent 62%), radial-gradient(${1200 * u}px ${900 * u}px at ${75 - Math.sin(frame / 240) * 8}% 88%, ${theme.accent}2B, transparent 60%), ${theme.bg}`}}>{motes}</AbsoluteFill>;
    }
    case 'ledger': {
      // Ruled ledger lines, faint columns and a sparkline that keeps drawing along the bottom.
      const points = Array.from({length: 25}, (_, i) => [i / 24 * width, height * (0.9 - 0.004 * i - 0.025 * Math.sin(i * 0.9 + 1) - 0.02 * rand(i + 2))] as const);
      const shown = interpolate(frame % 300, [0, 240], [0, 1], {extrapolateRight: 'clamp'});
      return <AbsoluteFill style={{background: theme.bg, backgroundImage: `linear-gradient(${theme.line} 1px, transparent 1px), linear-gradient(90deg, ${theme.line} 1px, transparent 1px)`, backgroundSize: `100% ${64 * u}px, ${(wide ? 320 : 270) * u}px 100%`}}>
        <svg width={width} height={height} style={{position: 'absolute', inset: 0, opacity: 0.16}}>
          <polyline points={points.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke={theme.accent2} strokeWidth={4 * u} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - shown}/>
        </svg>
      </AbsoluteFill>;
    }
    case 'stadium': {
      // Floodlights from both top corners sweep a little; the pitch below has mown stripes.
      const sweep = Math.sin(frame / 50) * 6;
      return <AbsoluteFill style={{background: theme.bg, overflow: 'hidden'}}>
        <div style={{position: 'absolute', left: '-20%', top: '-30%', width: '70%', height: '140%', transformOrigin: 'top left', transform: `rotate(${-18 + sweep}deg)`, background: `linear-gradient(90deg, transparent, ${theme.ink}14 45%, transparent)`, filter: `blur(${20 * u}px)`}}/>
        <div style={{position: 'absolute', right: '-20%', top: '-30%', width: '70%', height: '140%', transformOrigin: 'top right', transform: `rotate(${18 - sweep}deg)`, background: `linear-gradient(90deg, transparent, ${theme.ink}14 55%, transparent)`, filter: `blur(${20 * u}px)`}}/>
        <div style={{position: 'absolute', left: '-30%', right: '-30%', bottom: '-10%', height: '42%', transform: `perspective(${900 * u}px) rotateX(58deg)`, transformOrigin: 'bottom',
          background: `repeating-linear-gradient(90deg, ${theme.accent}10 0 ${110 * u}px, ${theme.accent}05 ${110 * u}px ${220 * u}px)`, borderTop: `${3 * u}px solid ${theme.ink}22`}}/>
        <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 0%, transparent 40%, ${theme.bg} 95%)`}}/>
      </AbsoluteFill>;
    }
    case 'postcard': {
      // Airmail stripes around the edge and a dotted route that keeps drawing itself.
      const route = `M ${width * 0.08} ${height * 0.86} C ${width * 0.35} ${height * 0.62}, ${width * 0.55} ${height * 0.98}, ${width * 0.92} ${height * 0.7}`;
      const shown = interpolate(frame % 360, [0, 300], [0, 1], {extrapolateRight: 'clamp'});
      const b = 16 * u;
      return <AbsoluteFill style={{background: theme.bg}}>
        <AbsoluteFill style={{border: `${b}px solid transparent`, borderImage: `repeating-linear-gradient(135deg, ${theme.accent} 0 ${22 * u}px, ${theme.bg} ${22 * u}px ${34 * u}px, ${theme.accent2} ${34 * u}px ${56 * u}px, ${theme.bg} ${56 * u}px ${68 * u}px) ${Math.round(b)}`, opacity: 0.75}}/>
        <svg width={width} height={height} style={{position: 'absolute', inset: 0, opacity: 0.35}}>
          <path d={route} fill="none" stroke={theme.accent2} strokeWidth={4 * u} strokeDasharray={`${2 * u} ${14 * u}`} strokeLinecap="round" style={{clipPath: `inset(0 ${(1 - shown) * 100}% 0 0)`}}/>
        </svg>
      </AbsoluteFill>;
    }
    case 'showroom':
      // A spotlight cone on a polished floor with its reflection, the horizon just below centre.
      return <AbsoluteFill style={{background: `radial-gradient(${700 * u}px ${300 * u}px at 50% 74%, ${theme.accent}22, transparent 70%), linear-gradient(180deg, transparent 0 66%, ${theme.ink}0D 66.2%, transparent 100%), conic-gradient(from 160deg at 50% -6%, transparent 0deg, ${theme.ink}12 ${18 + Math.sin(frame / 70) * 3}deg, transparent ${40 + Math.sin(frame / 70) * 3}deg), ${theme.bg}`}}/>;
    case 'blueprint': {
      // Drafting grid with a few construction lines and dimension ticks drawing in turn.
      const lines = [[0.1, 0.18, 0.9, 0.18], [0.82, 0.1, 0.82, 0.92], [0.1, 0.9, 0.7, 0.9], [0.16, 0.12, 0.16, 0.6]];
      return <AbsoluteFill style={{background: theme.bg, backgroundImage: `linear-gradient(${theme.line} 1px, transparent 1px), linear-gradient(90deg, ${theme.line} 1px, transparent 1px), linear-gradient(${theme.line} 1px, transparent 1px), linear-gradient(90deg, ${theme.line} 1px, transparent 1px)`,
        backgroundSize: `${200 * u}px ${200 * u}px, ${200 * u}px ${200 * u}px, ${40 * u}px ${40 * u}px, ${40 * u}px ${40 * u}px`, backgroundBlendMode: 'normal'}}>
        <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 45%, ${theme.bg}EE 30%, ${theme.bg}88 75%)`}}/>
        <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
          {lines.map(([x1, y1, x2, y2], i) => {
            const p = interpolate((frame - i * 40) % 480, [0, 90], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
            return <g key={i} stroke={theme.accent} strokeWidth={1.5 * u} opacity={0.45}>
              <line x1={x1 * width} y1={y1 * height} x2={(x1 + (x2 - x1) * p) * width} y2={(y1 + (y2 - y1) * p) * height}/>
              <line x1={x1 * width - 10 * u} y1={y1 * height - 10 * u} x2={x1 * width + 10 * u} y2={y1 * height + 10 * u}/>
            </g>;
          })}
        </svg>
      </AbsoluteFill>;
    }
    case 'silk': {
      const wave = (phase: number, base: number, amp: number) => {
        const pts = Array.from({length: 9}, (_, i) => [i / 8 * width, height * (base + amp * Math.sin(i * 0.8 + phase))]);
        return `M 0 ${height} L ${pts.map(([x, y]) => `${x} ${y}`).join(' L ')} L ${width} ${height} Z`;
      };
      const t = frame / 90;
      return <AbsoluteFill style={{background: `radial-gradient(${1200 * u}px ${900 * u}px at 80% 10%, ${theme.accent2}26, transparent 60%), ${theme.bg}`}}>
        <svg width={width} height={height} style={{position: 'absolute', inset: 0, filter: `blur(${6 * u}px)`}}>
          <defs><linearGradient id="silk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={theme.accent} stopOpacity={0.22}/><stop offset="1" stopColor={theme.accent2} stopOpacity={0.12}/></linearGradient></defs>
          <path d={wave(t, 0.72, 0.05)} fill="url(#silk)"/>
          <path d={wave(-t * 0.8 + 2, 0.8, 0.04)} fill="url(#silk)"/>
          <path d={wave(t * 0.6 + 4, 0.88, 0.03)} fill={`${theme.accent}18`}/>
        </svg>
      </AbsoluteFill>;
    }
    case 'studio':
      // Window light falling across a studio corner, with a shelf line near the floor.
      return <AbsoluteFill style={{background: theme.bg, overflow: 'hidden'}}>
        {[0, 1, 2].map((i) => <div key={i} style={{position: 'absolute', top: '-20%', left: `${18 + i * 16 + Math.sin(frame / 150) * 2}%`, width: `${9 - i * 2}%`, height: '140%', transform: 'skewX(-24deg)', background: `linear-gradient(180deg, #FFFFFF55, #FFFFFF00 80%)`, filter: `blur(${18 * u}px)`}}/>)}
        <div style={{position: 'absolute', left: 0, right: 0, top: '80%', height: 2 * u, background: theme.line, boxShadow: `0 ${30 * u}px ${60 * u}px ${theme.ink}10`}}/>
        <AbsoluteFill style={{background: `radial-gradient(ellipse at 30% 20%, transparent 40%, ${theme.ink}12 100%)`}}/>
      </AbsoluteFill>;
    case 'whiteboard':
      return <AbsoluteFill style={{background: `radial-gradient(${500 * u}px ${200 * u}px at 78% 22%, ${theme.ink}06, transparent 70%), radial-gradient(${400 * u}px ${180 * u}px at 18% 80%, ${theme.ink}05, transparent 70%), linear-gradient(180deg, #FFFFFF, ${theme.bg})`,
        boxShadow: `inset 0 0 0 ${12 * u}px #D9DCE1, inset 0 0 0 ${14 * u}px #B9BEC6`}}/>;
    case 'atlas': {
      // A slowly turning graticule: meridians as ellipses, parallels as straight lines, a compass in the corner.
      const cx = width / 2, cy = height * 0.55, r = Math.max(width, height) * 0.55;
      const turn = (frame / 400) % 1;
      return <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 55%, ${theme.panel}, ${theme.bg} 70%)`}}>
        <svg width={width} height={height} style={{position: 'absolute', inset: 0, opacity: 0.35}}>
          <g fill="none" stroke={theme.accent2} strokeWidth={1.2 * u}>
            <circle cx={cx} cy={cy} r={r}/>
            {Array.from({length: 6}, (_, i) => <ellipse key={i} cx={cx} cy={cy} rx={Math.abs(Math.cos(((i / 6 + turn) % 1) * Math.PI)) * r} ry={r}/>)}
            {Array.from({length: 7}, (_, i) => { const y = cy + (i - 3) * r / 3.6; const half = Math.sqrt(Math.max(0, r * r - (y - cy) ** 2)); return <line key={i} x1={cx - half} y1={y} x2={cx + half} y2={y}/>; })}
          </g>
          <g transform={`translate(${width - 110 * u} ${height - 150 * u}) rotate(${frame / 6})`} stroke={theme.accent} fill="none" strokeWidth={2 * u}>
            <circle r={44 * u}/><path d={`M 0 ${-60 * u} L ${8 * u} 0 L 0 ${60 * u} L ${-8 * u} 0 Z`}/><path d={`M ${-60 * u} 0 L 0 ${8 * u} L ${60 * u} 0 L 0 ${-8 * u} Z`} opacity={0.6}/>
          </g>
        </svg>
      </AbsoluteFill>;
    }
    case 'split': {
      // The frame split on a diagonal, blue side against orange side, with a faint VS between them.
      const tilt = Math.sin(frame / 80) * 2;
      return <AbsoluteFill style={{background: `linear-gradient(${wide ? 105 + tilt : 165 + tilt}deg, ${theme.accent}22 0 49.8%, ${theme.ink}22 49.8% 50.2%, ${theme.accent2}22 50.2% 100%), ${theme.bg}`}}>
        <AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', fontFamily: 'sans-serif', fontWeight: 900, fontSize: 520 * u, color: theme.ink, opacity: 0.035, letterSpacing: -20 * u}}>VS</AbsoluteFill>
      </AbsoluteFill>;
    }
    case 'space': {
      // Stars streaming towards the camera from the centre.
      const stars = Array.from({length: 140}, (_, i) => {
        const angle = rand(i + 1) * Math.PI * 2, z = 1 - ((rand(i + 50) + frame / 240) % 1);
        const d = (0.04 / Math.max(0.04, z)) * Math.max(width, height) * 0.5 * (0.3 + rand(i + 99));
        return {x: width / 2 + Math.cos(angle) * d, y: height / 2 + Math.sin(angle) * d, r: (1 - z) * 3.2 * u + 0.6 * u, o: Math.min(1, (1 - z) * 1.6)};
      });
      return <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 50%, ${theme.accent2}22, transparent 60%), ${theme.bg}`}}>
        <svg width={width} height={height} style={{position: 'absolute', inset: 0}}>
          {stars.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={i % 5 ? theme.ink : theme.accent} opacity={s.o * 0.8}/>)}
        </svg>
      </AbsoluteFill>;
    }
    case 'magazine':
      // A bright page with column rules and a halftone corner in the loud ink.
      return <AbsoluteFill style={{background: theme.bg}}>
        <AbsoluteFill style={{backgroundImage: `linear-gradient(90deg, transparent calc(33.3% - 1px), ${theme.line} calc(33.3% - 1px) 33.3%, transparent 33.3% calc(66.6% - 1px), ${theme.line} calc(66.6% - 1px) 66.6%, transparent 66.6%)`, opacity: 0.6}}/>
        <div style={{position: 'absolute', right: -80 * u, top: -80 * u, width: 520 * u, height: 520 * u, borderRadius: '50%', backgroundImage: `radial-gradient(${theme.accent} ${5 * u}px, transparent ${5.5 * u}px)`, backgroundSize: `${22 * u}px ${22 * u}px`, opacity: 0.22,
          transform: `rotate(${frame / 8}deg)`, WebkitMaskImage: 'radial-gradient(circle, #000 30%, transparent 70%)'}}/>
        <div style={{position: 'absolute', left: -60 * u, bottom: -60 * u, width: 360 * u, height: 360 * u, borderRadius: '50%', background: theme.accent2, opacity: 0.12}}/>
      </AbsoluteFill>;
    case 'glow':
    default: {
      const drift = Math.sin(frame / 90) * 6;
      return fill(`radial-gradient(1200px 900px at ${30 + drift}% 20%, ${theme.accent}14, transparent 60%), radial-gradient(900px 700px at ${80 - drift}% 85%, ${theme.accent2}18, transparent 60%), ${theme.bg}`);
    }
  }
}

function Grain({seed, opacity}: {seed: number; opacity: number}) {
  const {width, height} = useVideoConfig();
  return <svg width={width} height={height} style={{position: 'absolute', inset: 0, opacity, mixBlendMode: 'overlay'}}>
    <filter id={`grain-${seed}`}><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={seed} stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    <rect width="100%" height="100%" filter={`url(#grain-${seed})`}/>
  </svg>;
}

// ─── Chrome ────────────────────────────────────────────────────────────────────

const useCurrent = (spec: ChromeSpec) => {
  const frame = useCurrentFrame();
  const index = spec.scenes.findIndex((s) => frame >= s.startFrame && frame < s.startFrame + s.durationFrames);
  const total = spec.scenes.length ? spec.scenes[spec.scenes.length - 1].startFrame + spec.scenes[spec.scenes.length - 1].durationFrames : 1;
  return {frame, index: Math.max(0, index), progress: Math.min(1, frame / Math.max(1, total)), total};
};
const kickerOf = (spec: ChromeSpec) => (spec.video.kicker || spec.video.title).toUpperCase();
const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const headlineOf = (scene: MotionScene) => ('headline' in scene.motion ? scene.motion.headline : 'myth' in scene.motion ? scene.motion.myth : 'text' in scene.motion ? scene.motion.text : '').replace(/[{}]/g, '');

/** Progress dots on every look without its own chrome. */
export function Progress({spec, theme}: {spec: ChromeSpec; theme: MotionTheme}) {
  const {index} = useCurrent(spec);
  const {u, pad} = useUnit();
  return <div style={{position: 'absolute', top: 70 * u, left: pad, right: pad, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 30 * u, fontFamily: theme.font, fontSize: 28 * u * (theme.sketchy ? 1.15 : 1), color: theme.muted}}>
    <span style={{whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{spec.video.title}</span>
    <span style={{display: 'flex', gap: 10 * u, flex: 'none'}}>{spec.scenes.map((_, i) => <span key={i} style={{width: (i === index ? 44 : 16) * u, height: 8 * u, borderRadius: 4 * u, background: i <= index ? theme.accent : theme.line}}/>)}</span>
  </div>;
}

/** Finance: the topic in an accent block and every scene's headline running past, like a market ticker. */
function Ticker({spec, theme}: {spec: ChromeSpec; theme: MotionTheme}) {
  const {frame, index} = useCurrent(spec);
  const {u, width, wide} = useUnit();
  const items = spec.scenes.map(headlineOf).filter(Boolean);
  const h = 64 * u, top = (wide ? 40 : 70) * u;
  const run = [...items, ...items, ...items];
  return <div style={{position: 'absolute', top, left: 0, right: 0, height: h, display: 'flex', alignItems: 'center', background: theme.panel, borderTop: `${2 * u}px solid ${theme.line}`, borderBottom: `${2 * u}px solid ${theme.line}`, fontFamily: theme.mono, fontSize: 24 * u, color: theme.ink, overflow: 'hidden'}}>
    <div style={{position: 'relative', zIndex: 1, height: '100%', display: 'flex', alignItems: 'center', gap: 12 * u, padding: `0 ${24 * u}px`, background: theme.accent, color: theme.onAccent, fontFamily: theme.display, fontWeight: 800, letterSpacing: 2 * u, whiteSpace: 'nowrap'}}>
      {kickerOf(spec)}<span style={{opacity: 0.75, fontFamily: theme.mono}}>{String(index + 1).padStart(2, '0')}/{String(spec.scenes.length).padStart(2, '0')}</span>
    </div>
    <div style={{whiteSpace: 'nowrap', transform: `translateX(${-((frame * 2.4 * u) % (width * 2))}px)`, paddingLeft: 30 * u}}>
      {run.map((text, i) => <span key={i} style={{marginRight: 48 * u}}><span style={{color: i % 2 ? theme.accent2 : theme.accent, marginRight: 14 * u}}>■</span>{text}</span>)}
    </div>
  </div>;
}

/** Sport: a scoreboard bug with the topic, the scene count and a running match clock. */
function ScoreBug({spec, theme}: {spec: ChromeSpec; theme: MotionTheme}) {
  const {frame, index, progress} = useCurrent(spec);
  const {u, pad, wide} = useUnit();
  const {fps} = useVideoConfig();
  const cell: React.CSSProperties = {display: 'flex', alignItems: 'center', padding: `0 ${20 * u}px`, height: '100%'};
  return <>
    <div style={{position: 'absolute', top: (wide ? 44 : 70) * u, left: pad, height: 62 * u, display: 'flex', borderRadius: 10 * u, overflow: 'hidden', fontFamily: theme.display, fontWeight: 800, fontSize: 34 * u, letterSpacing: 1 * u, boxShadow: `0 ${10 * u}px ${30 * u}px rgba(0,0,0,.35)`}}>
      <span style={{...cell, background: theme.accent, color: theme.onAccent, maxWidth: 460 * u, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis'}}>{kickerOf(spec)}</span>
      <span style={{...cell, background: theme.panel, color: theme.ink}}>{index + 1}<span style={{color: theme.muted, margin: `0 ${8 * u}px`}}>–</span>{spec.scenes.length}</span>
      <span style={{...cell, background: theme.accent2, color: '#FFFFFF', fontFamily: theme.mono, fontSize: 28 * u}}>{clock(frame / fps)}</span>
    </div>
    <div style={{position: 'absolute', top: 0, left: 0, height: 6 * u, width: `${progress * 100}%`, background: theme.accent}}/>
  </>;
}

/** Travel: a perforated stamp in the corner with the topic and a postmark that turns with each scene. */
function Stamp({spec, theme}: {spec: ChromeSpec; theme: MotionTheme}) {
  const {index} = useCurrent(spec);
  const {u, pad, wide} = useUnit();
  const w = 150 * u, h = 176 * u;
  return <>
    <div style={{position: 'absolute', top: (wide ? 50 : 70) * u, left: pad, right: pad + w + 40 * u, fontFamily: theme.display, fontSize: 30 * u, fontWeight: 600, color: theme.accent2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontStyle: 'italic'}}>{spec.video.title}</div>
    <div style={{position: 'absolute', top: (wide ? 30 : 46) * u, right: pad, width: w, height: h, transform: 'rotate(5deg)', padding: 10 * u, background: theme.panel,
      WebkitMaskImage: `radial-gradient(circle at ${7 * u}px ${7 * u}px, transparent ${5 * u}px, #000 ${5.5 * u}px)`, WebkitMaskSize: `${14 * u}px ${14 * u}px`, WebkitMaskPosition: `-${7 * u}px -${7 * u}px`, boxShadow: `0 ${6 * u}px ${18 * u}px rgba(0,0,0,.12)`}}>
      <div style={{height: '100%', border: `${3 * u}px solid ${theme.accent}`, display: 'grid', placeItems: 'center', alignContent: 'center', gap: 6 * u, textAlign: 'center', color: theme.accent, fontFamily: theme.display}}>
        <span style={{fontSize: 22 * u, fontWeight: 800, letterSpacing: 1 * u, lineHeight: 1.1, padding: `0 ${8 * u}px`, wordBreak: 'break-word'}}>{kickerOf(spec)}</span>
        <span style={{fontSize: 46 * u, fontWeight: 800}}>{String(index + 1).padStart(2, '0')}</span>
      </div>
    </div>
    <svg width={150 * u} height={150 * u} style={{position: 'absolute', top: (wide ? 90 : 120) * u, right: pad + 90 * u, opacity: 0.55, transform: `rotate(${-20 + index * 23}deg)`}}>
      <g fill="none" stroke={theme.ink} strokeWidth={2.5 * u}><circle cx={75 * u} cy={75 * u} r={60 * u}/><circle cx={75 * u} cy={75 * u} r={46 * u}/>
        {[0, 1, 2].map((i) => <path key={i} d={`M ${-40 * u} ${(60 + i * 15) * u} q ${30 * u} ${-12 * u} ${60 * u} 0 t ${60 * u} 0 t ${60 * u} 0`}/>)}</g>
      <text x={75 * u} y={82 * u} textAnchor="middle" fontSize={20 * u} fontFamily="monospace" fill={theme.ink}>{spec.video.date}</text>
    </svg>
  </>;
}

/** Podcast: the episode label, the voice drawn as a live waveform, and elapsed / total time. */
const BARS = 48;
/** Bar heights from the narration itself. */
function VoiceWave(props: {spec: ChromeSpec; theme: MotionTheme; slug: string}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const audio = useAudioData(staticFile(`${props.slug}/voice.mp3`));
  // The last three seconds of the voice, newest on the right, so the wave scrolls as it is spoken.
  const t = frame / fps, span = 3;
  const bars = audio ? getWaveformPortion({audioData: audio, startTimeInSeconds: Math.max(0, t - span), durationInSeconds: Math.min(span, Math.max(0.05, t)), numberOfSamples: BARS}).map((b) => Math.min(1, b.amplitude * 2.2))
    : Array<number>(BARS).fill(0.1);
  return <Wave {...props} bars={bars}/>;
}

/** Previews have no narration: the bars just breathe. */
function IdleWave(props: {spec: ChromeSpec; theme: MotionTheme}) {
  const frame = useCurrentFrame();
  return <Wave {...props} bars={Array.from({length: BARS}, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin(frame / 6 + i * 0.7) * Math.sin(i * 1.3 + frame / 17)))}/>;
}

function Wave({spec, theme, bars}: {spec: ChromeSpec; theme: MotionTheme; bars: number[]}) {
  const {frame, progress, total} = useCurrent(spec);
  const {fps} = useVideoConfig();
  const {u, pad, wide} = useUnit();
  const n = bars.length;
  const top = (wide ? 36 : 60) * u;
  return <div style={{position: 'absolute', top, left: pad, right: pad, display: 'grid', gap: 12 * u, fontFamily: theme.font}}>
    <div style={{display: 'flex', alignItems: 'center', gap: 14 * u, fontSize: 24 * u, color: theme.muted, letterSpacing: 2 * u}}>
      <span style={{width: 16 * u, height: 16 * u, borderRadius: '50%', background: theme.accent, boxShadow: `0 0 ${16 * u}px ${theme.accent}`, opacity: 0.6 + 0.4 * Math.abs(Math.sin(frame / 12))}}/>
      <span style={{fontWeight: 800, color: theme.ink}}>PODCAST</span><span style={{whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{kickerOf(spec)}</span>
      <span style={{marginLeft: 'auto', fontFamily: theme.mono}}>{clock(frame / fps)} / {clock(total / fps)}</span>
    </div>
    <div style={{display: 'flex', alignItems: 'center', gap: 4 * u, height: (wide ? 44 : 60) * u}}>
      {bars.map((v, i) => <span key={i} style={{flex: 1, height: `${Math.max(8, v * 100)}%`, borderRadius: 4 * u, background: theme.accent, opacity: 0.25 + 0.75 * (i + 1) / n}}/>)}
    </div>
    <div style={{height: 3 * u, background: theme.line, borderRadius: 2 * u}}><div style={{height: '100%', width: `${progress * 100}%`, background: theme.accent2, borderRadius: 2 * u}}/></div>
  </div>;
}

/** Film and magazine looks: the topic and chapter number with a rule that grows through the video. */
function Reel({spec, theme}: {spec: ChromeSpec; theme: MotionTheme}) {
  const {index, progress} = useCurrent(spec);
  const {u, pad, wide} = useUnit();
  return <div style={{position: 'absolute', top: (wide ? 56 : 76) * u, left: pad, right: pad, display: 'flex', alignItems: 'center', gap: 20 * u, fontFamily: theme.display, color: theme.muted}}>
    <span style={{fontSize: 26 * u, letterSpacing: 4 * u, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '60%'}}>{kickerOf(spec)}</span>
    <span style={{flex: 1, height: 2 * u, background: theme.line, position: 'relative'}}><span style={{position: 'absolute', inset: 0, width: `${progress * 100}%`, background: theme.accent}}/></span>
    <span style={{fontSize: 34 * u, fontStyle: 'italic', color: theme.accent}}>{String(index + 1).padStart(2, '0')}</span>
  </div>;
}

/** Cars: a speedometer whose needle climbs as the video plays. */
function Gauge({spec, theme}: {spec: ChromeSpec; theme: MotionTheme}) {
  const {index, progress} = useCurrent(spec);
  const {u, pad, wide} = useUnit();
  const r = 62 * u, a = Math.PI * (1 - progress);
  return <>
    <div style={{position: 'absolute', top: (wide ? 60 : 84) * u, left: pad, right: pad + 2 * r + 30 * u, fontFamily: theme.display, fontWeight: 800, fontSize: 26 * u, letterSpacing: 5 * u, color: theme.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>
      {kickerOf(spec)}<span style={{color: theme.accent, marginLeft: 16 * u}}>{String(index + 1).padStart(2, '0')}</span>
    </div>
    <svg width={2 * r + 20 * u} height={r + 24 * u} style={{position: 'absolute', top: (wide ? 34 : 56) * u, right: pad}}>
      <g transform={`translate(${r + 10 * u} ${r + 12 * u})`}>
        <path d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`} fill="none" stroke={theme.line} strokeWidth={8 * u} strokeLinecap="round"/>
        <path d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0`} fill="none" stroke={theme.accent} strokeWidth={8 * u} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - progress}/>
        {Array.from({length: 9}, (_, i) => { const t = Math.PI * (1 - i / 8); return <line key={i} x1={Math.cos(t) * (r - 16 * u)} y1={-Math.sin(t) * (r - 16 * u)} x2={Math.cos(t) * (r - 24 * u)} y2={-Math.sin(t) * (r - 24 * u)} stroke={theme.muted} strokeWidth={2 * u}/>; })}
        <line x1={0} y1={0} x2={Math.cos(a) * (r - 14 * u)} y2={-Math.sin(a) * (r - 14 * u)} stroke={theme.accent2} strokeWidth={4 * u} strokeLinecap="round"/>
        <circle r={7 * u} fill={theme.ink}/>
      </g>
    </svg>
  </>;
}

/** The chrome for a look; the lecture's slide labels stay in MotionVideo next to the scene timing they read. */
export function LookChrome({spec, theme, slug, voice}: {spec: ChromeSpec; theme: MotionTheme; slug: string; voice: boolean}) {
  switch (theme.chrome) {
    case 'ticker': return <Ticker spec={spec} theme={theme}/>;
    case 'scorebug': return <ScoreBug spec={spec} theme={theme}/>;
    case 'stamp': return <Stamp spec={spec} theme={theme}/>;
    case 'wave': return voice ? <VoiceWave spec={spec} theme={theme} slug={slug}/> : <IdleWave spec={spec} theme={theme}/>;
    case 'reel': return <Reel spec={spec} theme={theme}/>;
    case 'gauge': return <Gauge spec={spec} theme={theme}/>;
    default: return <Progress spec={spec} theme={theme}/>;
  }
}
