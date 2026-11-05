/**
 * Core Kinora Motion scenes. They double as worked examples for the scene kinds
 * team members build (docs/motion/): read the theme and sizes from useMotion(),
 * time items with useItemFrames(), and draw shapes with the Sketch* primitives.
 */
import React from 'react';
import {Img, interpolate, staticFile, useCurrentFrame} from 'remotion';
import {Canvas, Headline, Highlighted, MotionIcon, Reveal, SketchCircle, SketchLine, SketchRect, useDraw, useEnter, useItemFrames, useMotion} from './primitives';
import type {EndingVisual, IconsVisual, ImageVisual, QuoteVisual, StatVisual, StepsVisual, TitleVisual} from './types';

/** A box whose outline draws itself, with content laid over it. */
export function Box({width, height, delay, children, fill, seed}: {width: number; height: number; delay: number; children: React.ReactNode; fill?: string; seed?: number}) {
  const {theme} = useMotion();
  const draw = useDraw(delay, 18);
  return <div style={{position: 'relative', width, height}}>
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
      {!theme.sketchy && <rect x={2} y={2} width={width - 4} height={height - 4} rx={22} fill={theme.panel} opacity={draw}/>}
      <SketchRect x={4} y={4} w={width - 8} h={height - 8} progress={draw} color={theme.sketchy ? theme.ink : theme.line} width={theme.sketchy ? 3 : 2} fill={fill} seed={seed}/>
    </svg>
    <div style={{position: 'absolute', inset: 0}}>{children}</div>
  </div>;
}

/** A large icon in a ring that draws itself: gives opening and closing cards a picture. */
function Emblem({name, delay, seed}: {name: string; delay: number; seed: number}) {
  const {theme, u} = useMotion();
  const pop = useEnter(delay, true);
  const ring = useDraw(delay, 22);
  const d = 220 * u;
  return <div style={{position: 'relative', width: d, height: d, display: 'grid', placeItems: 'center'}}>
    <svg viewBox="0 0 200 200" width={d} height={d} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
      {!theme.sketchy && <circle cx={100} cy={100} r={94} fill={theme.panel} opacity={ring}/>}
      <SketchCircle cx={100} cy={100} d={186} progress={ring} color={theme.accent} width={theme.sketchy ? 4 : 3} fill={theme.sketchy ? theme.marker : undefined} seed={seed}/>
    </svg>
    <div style={{transform: `scale(${pop}) rotate(${(1 - pop) * -20}deg)`}}><MotionIcon name={name} size={104 * u}/></div>
  </div>;
}

export function TitleScene({v}: {v: TitleVisual}) {
  const {theme, u, wide} = useMotion();
  const sub = useEnter(18);
  const swoosh = useDraw(26, 20);
  return <div style={{display: 'grid', gap: 34 * u, alignContent: 'center', height: '100%'}}>
    {/* With a picture beside it the emblem would only repeat it. */}
    {v.icon && !v.image && <Emblem name={v.icon} delay={4} seed={13}/>}
    <Headline text={v.headline} phrase={v.highlight} size={v.image ? (wide ? 92 : 88) : wide ? 120 : 112} delay={v.icon && !v.image ? 8 : 0}/>
    <svg width={520 * u} height={40 * u} viewBox="0 0 520 40" style={{overflow: 'visible'}}>
      <SketchLine x1={6} y1={26} x2={500} y2={14} progress={swoosh} color={theme.accent} width={7}/>
    </svg>
    {v.sub && <div style={{fontSize: 44 * u * (theme.sketchy ? 1.15 : 1), lineHeight: 1.4, color: theme.muted, opacity: sub, transform: `translateY(${(1 - sub) * 24}px)`, maxWidth: 900 * u}}>{v.sub}</div>}
  </div>;
}

export function StepsScene({v}: {v: StepsVisual}) {
  const {u, wide, inner} = useMotion();
  const at = useItemFrames(v.items);
  const n = v.items.length;
  const gap = 44 * u;
  const w = wide ? (inner - gap * (n - 1)) / n : inner;
  const h = wide ? 360 * u : Math.min(230, 1000 / n) * u;
  return <div style={{display: 'grid', gap: 54 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 84 : 76}/>
    <div style={{display: 'flex', flexDirection: wide ? 'row' : 'column', gap}}>
      {v.items.map((item, i) => <React.Fragment key={i}>
        <Step item={item} index={i} delay={at[i]} width={w} height={h}/>
        {i < n - 1 && <Arrow delay={at[i + 1] - 6} vertical={!wide} size={gap}/>}
      </React.Fragment>)}
    </div>
  </div>;
}

function Step({item, index, delay, width, height}: {item: StepsVisual['items'][number]; index: number; delay: number; width: number; height: number}) {
  const {theme, u, wide} = useMotion();
  const p = useEnter(delay, true);
  const badge = 76 * u;
  return <div style={{opacity: Math.min(1, p * 2), transform: `scale(${0.92 + 0.08 * p})`}}>
    <Box width={width} height={height} delay={delay} seed={index + 3}>
      <div style={{display: 'flex', flexDirection: wide ? 'column' : 'row', alignItems: wide ? 'flex-start' : 'center', gap: 26 * u, padding: `${(wide ? 34 : 22) * u}px ${34 * u}px`, height: '100%', boxSizing: 'border-box'}}>
        <div style={{flex: 'none', width: badge, height: badge, borderRadius: '50%', display: 'grid', placeItems: 'center', background: theme.accent, color: theme.onAccent, fontSize: 40 * u, fontWeight: 800}}>
          {item.icon ? <MotionIcon name={item.icon} size={40 * u} color={theme.onAccent}/> : index + 1}
        </div>
        <div style={{display: 'grid', gap: 8 * u}}>
          <div style={{fontSize: 46 * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 700, lineHeight: 1.15, color: theme.ink}}>{item.label}</div>
          {item.detail && <div style={{fontSize: 32 * u * (theme.sketchy ? 1.1 : 1), lineHeight: 1.35, color: theme.muted}}>{item.detail}</div>}
        </div>
      </div>
    </Box>
  </div>;
}

function Arrow({delay, vertical, size}: {delay: number; vertical: boolean; size: number}) {
  const {theme} = useMotion();
  const draw = useDraw(delay, 12);
  return <div style={{alignSelf: 'center', width: vertical ? size * 1.6 : size, height: vertical ? size : size * 1.6, display: 'grid', placeItems: 'center'}}>
    <Canvas width={60} height={60} style={{width: '100%', height: '100%'}}>
      {vertical ? <SketchLine x1={30} y1={4} x2={30} y2={56} arrow progress={draw} color={theme.accent} width={5}/> : <SketchLine x1={4} y1={30} x2={56} y2={30} arrow progress={draw} color={theme.accent} width={5}/>}
    </Canvas>
  </div>;
}

export function IconsScene({v}: {v: IconsVisual}) {
  const {theme, u, wide} = useMotion();
  const at = useItemFrames(v.items);
  const cols = wide ? Math.min(v.items.length, 4) : v.items.length > 4 ? 2 : v.items.length <= 2 ? 1 : 2;
  return <div style={{display: 'grid', gap: 60 * u, alignContent: 'center', height: '100%'}}>
    <Headline text={v.headline} size={wide ? 84 : 76}/>
    <div style={{display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: `${56 * u}px ${40 * u}px`}}>
      {v.items.map((item, i) => <Cell key={i} item={item} delay={at[i]} seed={i + 7}/>)}
    </div>
  </div>;
}

function Cell({item, delay, seed}: {item: IconsVisual['items'][number]; delay: number; seed: number}) {
  const {theme, u} = useMotion();
  const pop = useEnter(delay, true);
  const ring = useDraw(delay, 16);
  const d = 190 * u;
  return <div style={{display: 'grid', justifyItems: 'center', gap: 22 * u, textAlign: 'center'}}>
    <div style={{position: 'relative', width: d, height: d, display: 'grid', placeItems: 'center'}}>
      <svg viewBox="0 0 200 200" width={d} height={d} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        {!theme.sketchy && <circle cx={100} cy={100} r={94} fill={theme.panel} opacity={ring}/>}
        <SketchCircle cx={100} cy={100} d={186} progress={ring} color={theme.sketchy ? theme.ink : theme.accent} width={theme.sketchy ? 3 : 2.5} seed={seed}/>
      </svg>
      <div style={{transform: `scale(${pop})`}}><MotionIcon name={item.icon} size={92 * u}/></div>
    </div>
    <div style={{fontSize: 40 * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 700, lineHeight: 1.2, color: theme.ink, opacity: pop, maxWidth: 440 * u}}>{item.label}</div>
  </div>;
}

export function StatScene({v}: {v: StatVisual}) {
  const {theme, u, wide} = useMotion();
  const count = useEnter(14);
  const ring = useDraw(10, 34);
  const label = useEnter(30);
  const shown = Number.isInteger(v.value) ? Math.round(v.value * count).toLocaleString('vi-VN') : (v.value * count).toLocaleString('vi-VN', {maximumFractionDigits: 1});
  const d = (wide ? 640 : 760) * u;
  // Long numbers ("15.000 km") shrink to stay inside the ring: about 0.62 em per character, the suffix at half size.
  const final = `${v.prefix ?? ''}${Number.isInteger(v.value) ? v.value.toLocaleString('vi-VN') : v.value.toLocaleString('vi-VN', {maximumFractionDigits: 1})}`;
  const size = Math.min(200 * u, (d * 270 / 400 * 0.92) / (0.62 * (final.length + 0.46 * (v.suffix ?? '').length)));
  return <div style={{display: 'grid', gap: 40 * u, alignContent: 'center', justifyItems: wide ? 'start' : 'center', height: '100%', textAlign: wide ? 'left' : 'center'}}>
    <Headline text={v.headline} size={wide ? 80 : 72}/>
    <div style={{position: 'relative', width: d, height: d * 0.72, display: 'grid', placeItems: 'center'}}>
      <svg viewBox="0 0 400 290" width={d} height={d * 0.72} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <SketchCircle cx={200} cy={145} d={270} progress={ring} color={theme.accent} width={theme.sketchy ? 5 : 4} seed={11}/>
      </svg>
      <div style={{fontFamily: theme.display, fontSize: size, fontWeight: 800, lineHeight: 1, color: theme.ink, whiteSpace: 'nowrap'}}>
        {v.prefix}{shown}<span style={{fontSize: size * 0.46, color: theme.accent}}>{v.suffix}</span>
      </div>
    </div>
    <div style={{opacity: label, transform: `translateY(${(1 - label) * 20}px)`, display: 'grid', gap: 10 * u, maxWidth: 900 * u}}>
      <div style={{fontSize: 46 * u * (theme.sketchy ? 1.1 : 1), fontWeight: theme.sketchy ? 400 : 700, color: theme.ink}}>{v.label}</div>
      {v.context && <div style={{fontSize: 32 * u * (theme.sketchy ? 1.1 : 1), color: theme.muted}}>{v.context}</div>}
    </div>
  </div>;
}

export function QuoteScene({v}: {v: QuoteVisual}) {
  const {theme, u, wide} = useMotion();
  const mark = useEnter(0, true);
  const text = useEnter(8);
  const sweep = useDraw(30, 22);
  return <div style={{display: 'grid', gap: 30 * u, alignContent: 'center', height: '100%', maxWidth: wide ? 1500 * u : undefined}}>
    <div style={{fontFamily: 'Georgia, serif', fontSize: 260 * u, lineHeight: 0.6, color: theme.accent, transform: `scale(${mark})`, transformOrigin: 'left bottom'}}>“</div>
    <div style={{fontFamily: theme.display, fontSize: (wide ? 76 : 68) * u * (theme.sketchy ? 1.12 : 1), fontWeight: theme.sketchy ? 400 : 600, lineHeight: 1.3, color: theme.ink, opacity: text, transform: `translateY(${(1 - text) * 24}px)`}}>
      <Highlighted text={v.text} phrase={v.highlight} progress={sweep}/>
    </div>
    {v.author && <Reveal delay={22}><div style={{fontSize: 36 * u, color: theme.muted}}>— {v.author}</div></Reveal>}
  </div>;
}

export function ImageScene({v}: {v: ImageVisual}) {
  const {theme, u, wide} = useMotion();
  const frame = useCurrentFrame();
  const frameDraw = useDraw(4, 20);
  const show = useEnter(6);
  const w = (wide ? 1100 : 900) * u;
  const h = (wide ? 640 : 720) * u;
  const zoom = interpolate(frame, [0, 300], [1.04, 1.16], {extrapolateRight: 'clamp'});
  if (!v.image) return <TitleScene v={{kind: 'title', headline: v.headline, sub: v.caption}}/>;
  return <div style={{display: 'grid', gap: 40 * u, alignContent: 'center', justifyItems: wide ? 'start' : 'center', height: '100%', gridTemplateColumns: wide ? '1fr auto' : undefined, alignItems: 'center', columnGap: 70 * u}}>
    <div style={{display: 'grid', gap: 22 * u}}>
      <Headline text={v.headline} size={wide ? 80 : 72}/>
      {v.caption && <Reveal delay={20}><div style={{fontSize: 36 * u * (theme.sketchy ? 1.1 : 1), lineHeight: 1.4, color: theme.muted, maxWidth: 820 * u}}>{v.caption}</div></Reveal>}
    </div>
    <div style={{position: 'relative', width: w, height: h, transform: `rotate(${theme.sketchy ? -1.5 : 0}deg)`}}>
      <div style={{position: 'absolute', inset: 14 * u, overflow: 'hidden', borderRadius: theme.sketchy ? 6 * u : 22 * u, opacity: show}}>
        <Img src={v.image.src.startsWith('http') ? v.image.src : staticFile(v.image.src)} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: v.image.focus === 'top' ? 'center 22%' : undefined, transform: `scale(${zoom})`}}/>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <SketchRect x={4} y={4} w={w - 8} h={h - 8} progress={frameDraw} color={theme.sketchy ? theme.ink : theme.accent} width={theme.sketchy ? 4 : 3} seed={21}/>
      </svg>
      <div style={{position: 'absolute', right: 26 * u, bottom: 24 * u, padding: `${6 * u}px ${14 * u}px`, borderRadius: 8 * u, background: 'rgba(0,0,0,.55)', color: '#fff', fontFamily: 'sans-serif', fontSize: 20 * u, opacity: show}}>Ảnh: {v.image.credit}</div>
    </div>
  </div>;
}

export function EndingScene({v}: {v: EndingVisual}) {
  const {theme, u} = useMotion();
  const pill = useEnter(24, true);
  const ring = useDraw(28, 18);
  return <div style={{display: 'grid', gap: 36 * u, alignContent: 'center', justifyItems: 'center', height: '100%', textAlign: 'center'}}>
    {v.icon && !v.image && <Emblem name={v.icon} delay={2} seed={17}/>}
    <Headline text={v.headline} size={v.image ? 80 : 96}/>
    {v.sub && <Reveal delay={12}><div style={{fontSize: 42 * u * (theme.sketchy ? 1.1 : 1), lineHeight: 1.4, color: theme.muted, maxWidth: 900 * u}}>{v.sub}</div></Reveal>}
    <div style={{position: 'relative', marginTop: 24 * u, padding: `${24 * u}px ${48 * u}px`, transform: `scale(${pill})`, fontSize: 40 * u * (theme.sketchy ? 1.1 : 1), fontWeight: 700,
      color: theme.sketchy ? theme.ink : theme.onAccent, background: theme.sketchy ? 'transparent' : theme.accent, borderRadius: 999}}>
      {theme.sketchy && <svg viewBox="0 0 400 110" preserveAspectRatio="none" style={{position: 'absolute', inset: -10 * u, width: `calc(100% + ${20 * u}px)`, height: `calc(100% + ${20 * u}px)`, overflow: 'visible'}}>
        <SketchRect x={4} y={4} w={392} h={102} progress={ring} color={theme.accent} width={5} fill={theme.marker} seed={31}/>
      </svg>}
      <span style={{position: 'relative'}}>Theo dõi để xem thêm</span>
    </div>
  </div>;
}
