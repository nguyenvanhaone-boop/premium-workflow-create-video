/**
 * Frames — native 16:9 and 1:1 layouts for the n8n pipeline.
 *
 * The news templates are drawn for a 1080×1920 canvas. Rather than letterboxing
 * them, wide and square videos are composed here from the same spec data, in
 * the selected template's palette and type, with a layout made for the frame.
 */
import React, {useEffect, useMemo, useState} from 'react';
import {AbsoluteFill, Audio, Series, continueRender, delayRender, cancelRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {BackgroundMusic} from '../components/BackgroundMusic';
import {parseAccent} from '../templates/news/shared/parseAccent';
import {BADGE_LABELS} from '../templates/news/shared/types';
import {FONT_MAIN} from '../templates/news/tech-dark/tokens';
import type {AutoScene, AutoSpec} from './SpecVideo';
import {frameLayout} from './layout';

type Palette = {bg: string; panel: string; text: string; muted: string; sub: string; accent: string; accent2: string; line: string; onAccent: string};
const PALETTES: Record<string, Palette> = {
  'news/tech-dark': {bg: '#0B0C10', panel: '#14161D', text: '#EEF0F8', muted: '#9AA3B5', sub: '#C9CFDC', accent: '#00D4FF', accent2: '#4F7FFF', line: 'rgba(255,255,255,.10)', onAccent: '#04121A'},
  'news/tech-light': {bg: '#F5F4F2', panel: '#FFFFFF', text: '#1A1A2E', muted: '#5B6070', sub: '#3A3F4E', accent: '#CC1B1B', accent2: '#1A2744', line: 'rgba(26,26,46,.12)', onAccent: '#FFFFFF'},
  'news/current-affairs-dark': {bg: '#08111C', panel: '#111B27', text: '#F3F0E8', muted: '#9AA6B2', sub: '#CDD3DA', accent: '#F0B429', accent2: '#38BDF8', line: 'rgba(255,255,255,.11)', onAccent: '#1A1405'},
  'news/health-briefing-light': {bg: '#F8FCFA', panel: '#FFFFFF', text: '#17302D', muted: '#78908B', sub: '#415B57', accent: '#0E8F83', accent2: '#E85D75', line: 'rgba(23,48,45,.14)', onAccent: '#FFFFFF'},
  'news/current-affairs-light': {bg: '#F7F2E8', panel: '#FFFDF8', text: '#171C26', muted: '#5E6470', sub: '#383E4B', accent: '#B3261E', accent2: '#183A59', line: 'rgba(23,28,38,.13)', onAccent: '#FFFFFF'},
};

const useLayout = () => {
  const {width, height} = useVideoConfig();
  // Design unit: 1 at 1080px on the short side, so 720p renders scale cleanly.
  return frameLayout(width, height);
};

const enter = (frame: number, fps: number, delay = 0) => spring({frame: frame - delay, fps, config: {damping: 200, mass: 0.7}});

function Rich({text, color}: {text: string; color: string}) {
  return <>{parseAccent(text).map((part, i) => <span key={i} style={part.accent ? {color} : undefined}>{part.text}</span>)}</>;
}

function Reveal({delay = 0, from = 40, children, style}: {delay?: number; from?: number; children: React.ReactNode; style?: React.CSSProperties}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = enter(frame, fps, delay);
  return <div style={{...style, opacity: p, transform: `translateY(${(1 - p) * from}px)`}}>{children}</div>;
}

function Tags({tags, c, u}: {tags?: string[]; c: Palette; u: number}) {
  if (!tags?.length) return null;
  return <div style={{display: 'flex', gap: 12 * u, flexWrap: 'wrap'}}>
    {tags.map((tag) => <span key={tag} style={{padding: `${8 * u}px ${18 * u}px`, borderRadius: 999, border: `${2 * u}px solid ${c.line}`, color: c.muted, fontSize: 26 * u, fontWeight: 600}}>#{tag.replace(/^#/, '')}</span>)}
  </div>;
}

function StatBlock({stat, c, u, wide}: {stat: NonNullable<NonNullable<AutoScene['body']>['stat']>; c: Palette; u: number; wide: boolean}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = enter(frame, fps, 10);
  const shown = stat.displayValue ?? (Number.isInteger(stat.value) ? Math.round(stat.value * p) : (stat.value * p).toFixed(1));
  return <div style={{padding: `${40 * u}px ${44 * u}px`, borderRadius: 28 * u, background: c.panel, border: `${2 * u}px solid ${c.line}`, opacity: p, transform: `translateX(${(1 - p) * 60}px)`}}>
    <div style={{fontSize: (wide ? 180 : 140) * u, fontWeight: 800, lineHeight: 1, letterSpacing: '-.03em', color: c.accent}}>{stat.prefix}{shown}<span style={{fontSize: (wide ? 72 : 56) * u}}>{stat.suffix}</span></div>
    <div style={{marginTop: 18 * u, fontSize: 32 * u, fontWeight: 600, color: c.text}}>{stat.label}</div>
    {stat.context && <div style={{marginTop: 6 * u, fontSize: 24 * u, color: c.muted}}>{stat.context}</div>}
  </div>;
}

function SceneMark({index, total, c, u}: {index: number; total: number; c: Palette; u: number}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = enter(frame, fps, 6);
  return <div style={{opacity: p, transform: `translateX(${(1 - p) * 60}px)`, display: 'grid', gap: 18 * u, justifyItems: 'start'}}>
    <div style={{fontSize: 420 * u, fontWeight: 800, lineHeight: .82, letterSpacing: '-.05em', color: 'transparent', WebkitTextStroke: `${3 * u}px ${c.accent2}`}}>{String(index + 1).padStart(2, '0')}</div>
    <div style={{width: 120 * u, height: 8 * u, borderRadius: 4 * u, background: c.accent}}/>
    <div style={{fontSize: 26 * u, color: c.muted, fontWeight: 600}}>{index + 1} / {total}</div>
  </div>;
}

/** A small deterministic Scanline Fill diagram for educational algorithm videos. */
function ScanlineIllustration({index, c, u}: {index: number; c: Palette; u: number}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const p = enter(frame, fps, 4);
  const phase = index % 4;
  const scanY = 184 - ((frame * 1.8 + phase * 34) % 116);
  const left = 86 + (scanY - 92) * 0.23;
  const right = 332 - (scanY - 92) * 0.18;
  const fill = phase === 0 || phase === 2;
  const points = '112,70 300,74 372,184 286,304 108,278 58,168';
  return <div style={{opacity: p, width: 360 * u, padding: 18 * u, borderRadius: 24 * u, background: c.panel, border: `${2 * u}px solid ${c.line}`, boxSizing: 'border-box'}}>
    <svg viewBox="0 0 430 360" width="100%" role="img" aria-label="Minh hoạ đa giác và đường quét Scanline Fill">
      <defs>
        <linearGradient id={`scan-fill-${index}`} x1="0" x2="1">
          <stop offset="0" stopColor={c.accent} stopOpacity=".18"/>
          <stop offset="1" stopColor={c.accent2} stopOpacity=".42"/>
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="428" height="358" rx="20" fill="none" stroke={c.line}/>
      {[56, 112, 168, 224, 280].map((y) => <line key={y} x1="34" x2="396" y1={y} y2={y} stroke={c.line} strokeDasharray="5 8"/>) }
      {[72, 144, 216, 288, 360].map((x) => <line key={x} x1={x} x2={x} y1="30" y2="326" stroke={c.line} strokeDasharray="5 8"/>)}
      {fill && <polygon points={points} fill={`url(#scan-fill-${index})`} opacity=".95"/>}
      <polygon points={points} fill="none" stroke={c.text} strokeWidth="5" strokeLinejoin="round"/>
      <line x1="34" x2="396" y1={scanY} y2={scanY} stroke={c.accent} strokeWidth="5"/>
      <circle cx={left} cy={scanY} r="8" fill={c.accent}/><circle cx={right} cy={scanY} r="8" fill={c.accent}/>
      {fill && <line x1={left} x2={right} y1={scanY} y2={scanY} stroke={c.accent} strokeWidth="14" strokeLinecap="round" opacity=".65"/>}
      <text x="34" y="342" fill={c.muted} fontSize="18" fontWeight="700">{fill ? 'TÔ GIỮA CẶP GIAO ĐIỂM' : 'TÌM GIAO ĐIỂM TRÊN CẠNH'}</text>
    </svg>
  </div>;
}

function Scene({scene, index, total, c, date}: {scene: AutoScene; index: number; total: number; c: Palette; date: string}) {
  const {wide, u} = useLayout();
  const frame = useCurrentFrame();
  const exit = interpolate(frame, [scene.durationFrames - 8, scene.durationFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const data = scene.hook || scene.body || scene.ending;
  if (!data) return null;
  const headline = data.headline;
  const text = scene.hook?.lead ?? scene.body?.body ?? scene.ending?.body ?? '';
  const badge = (scene.hook?.badge || scene.body?.badge)?.type;
  const stat = scene.body?.stat;
  const tags = scene.hook?.tags || scene.body?.tags;
  const scanline = scene.illustration?.type === 'scanline';
  const pad = wide ? 120 * u : 84 * u;

  if (scene.type === 'ending') {
    return <AbsoluteFill style={{opacity: exit, alignItems: 'center', justifyContent: 'center', padding: `0 ${pad}px ${wide ? 120 * u : 200 * u}px`, textAlign: 'center'}}>
      <Reveal><div style={{fontSize: (wide ? 104 : 86) * u, fontWeight: 800, lineHeight: 1.08, letterSpacing: '-.02em', maxWidth: wide ? 1400 * u : 900 * u}}><Rich text={headline} color={c.accent}/></div></Reveal>
      <Reveal delay={8}><div style={{marginTop: 30 * u, fontSize: 38 * u, color: c.sub, maxWidth: 1100 * u}}>{text}</div></Reveal>
      <Reveal delay={16}><div style={{marginTop: 46 * u, display: 'inline-flex', alignItems: 'center', gap: 16 * u, padding: `${22 * u}px ${40 * u}px`, borderRadius: 999, background: c.accent, color: c.onAccent, fontSize: 34 * u, fontWeight: 700}}>
        <svg width={34 * u} height={34 * u} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>
        Theo dõi để xem thêm
      </div></Reveal>
    </AbsoluteFill>;
  }

  const copy = <div style={{display: 'grid', gap: 28 * u, alignContent: wide ? 'end' : 'center'}}>
    {badge && <Reveal from={20}><span style={{display: 'inline-flex', alignItems: 'center', gap: 12 * u, fontSize: 26 * u, fontWeight: 700, color: c.accent, letterSpacing: '.08em', textTransform: 'uppercase'}}><span style={{width: 14 * u, height: 14 * u, borderRadius: 4 * u, background: c.accent}}/>{BADGE_LABELS[badge as keyof typeof BADGE_LABELS] || badge}{scene.type === 'hook' && <span style={{color: c.muted, fontWeight: 500, letterSpacing: 0, textTransform: 'none'}}> · {date}</span>}</span></Reveal>}
    <Reveal delay={4}><div style={{fontSize: (scene.type === 'hook' ? (wide ? 136 : 96) : (wide ? 112 : 80)) * u, fontWeight: 800, lineHeight: 1.04, letterSpacing: '-.03em'}}><Rich text={headline} color={c.accent}/></div></Reveal>
    <Reveal delay={10}><div style={{width: 110 * u, height: 8 * u, borderRadius: 4 * u, background: c.accent}}/></Reveal>
    {text && <Reveal delay={14}><div style={{fontSize: (wide ? 40 : 34) * u, lineHeight: 1.45, color: c.sub, maxWidth: wide ? 1050 * u : 920 * u}}>{text}</div></Reveal>}
    {scene.type === 'hook' && <Reveal delay={20}><Tags tags={tags} c={c} u={u}/></Reveal>}
  </div>;
  const side = scanline ? <ScanlineIllustration index={index} c={c} u={u}/> : stat ? <StatBlock stat={stat} c={c} u={u} wide={wide}/> : <SceneMark index={index} total={total} c={c} u={u}/>;

  return <AbsoluteFill style={{opacity: exit, padding: wide ? `${150 * u}px ${pad}px ${230 * u}px` : `${150 * u}px ${pad}px ${250 * u}px`}}>
    {wide
      ? <div style={{display: 'grid', gridTemplateColumns: stat ? '1.35fr 1fr' : '1.9fr 1fr', gap: 80 * u, alignItems: 'end', height: '100%'}}>{copy}<div style={{display: 'grid', justifyItems: stat ? 'start' : 'end', alignSelf: stat ? 'end' : 'center'}}>{side}</div></div>
      : <div style={{display: 'grid', gap: 44 * u, alignContent: 'center', height: '100%'}}>{copy}{(stat || scanline) && side}</div>}
  </AbsoluteFill>;
}

type Word = {word: string; start: number; end: number};
/** Caption bar with word highlight; sits on its own backdrop so it reads on light and dark palettes. */
export function Captions({slug, c, words: given}: {slug: string; c: Pick<Palette, 'accent'>; words?: readonly Word[]}) {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {wide, u} = useLayout();
  const [loaded, setWords] = useState<Word[]>([]);
  const words = given ?? loaded;
  useEffect(() => {
    if (given) return;
    const handle = delayRender('captions timeline');
    fetch(staticFile(`${slug}/timeline.json`)).then((r) => r.json()).then((t) => { setWords(t.words || []); continueRender(handle); }).catch((e) => cancelRender(e));
  }, [slug, given]);
  const chunks = useMemo(() => {
    const out: Word[][] = []; let cur: Word[] = [];
    words.forEach((w, i) => { const gap = i > 0 ? w.start - words[i - 1].end : 0; if (cur.length && (cur.length >= (wide ? 9 : 6) || gap > 0.45)) { out.push(cur); cur = []; } cur.push(w); });
    if (cur.length) out.push(cur);
    return out;
  }, [words, wide]);
  const t = frame / fps;
  const chunk = [...chunks].reverse().find((ch) => ch[0].start <= t);
  if (!chunk || t > chunk[chunk.length - 1].end + 0.6) return null;
  return <div style={{position: 'absolute', left: 0, right: 0, bottom: (wide ? 70 : 90) * u, display: 'flex', justifyContent: 'center', zIndex: 20}}>
    <div style={{display: 'flex', gap: 14 * u, padding: `${14 * u}px ${30 * u}px`, borderRadius: 18 * u, background: 'rgba(8,10,14,.78)', fontSize: (wide ? 42 : 40) * u, fontWeight: 700}}>
      {chunk.map((w, i) => <span key={i} style={{color: w.start <= t && t < w.end + 0.08 ? c.accent : w.end < t ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.92)'}}>{w.word}</span>)}
    </div>
  </div>;
}

function Chrome({spec, c}: {spec: AutoSpec; c: Palette}) {
  const frame = useCurrentFrame();
  const {u, wide} = useLayout();
  const index = spec.scenes.findIndex((s) => frame >= s.startFrame && frame < s.startFrame + s.durationFrames);
  const pad = wide ? 120 * u : 84 * u;
  return <>
    <div style={{position: 'absolute', top: 0, left: 0, right: 0, height: 10 * u, background: c.accent}}/>
    <div style={{position: 'absolute', top: 58 * u, left: pad, right: pad, display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 26 * u, fontWeight: 600, color: c.muted}}>
      <span style={{maxWidth: '70%', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{spec.video.title}</span>
      <span style={{display: 'flex', gap: 10 * u}}>{spec.scenes.map((_, i) => <span key={i} style={{width: (i === index ? 46 : 18) * u, height: 8 * u, borderRadius: 4 * u, background: i <= index ? c.accent : c.line}}/>)}</span>
    </div>
  </>;
}

export const FramesVideo: React.FC<{slug: string; spec: AutoSpec}> = ({slug, spec}) => {
  const c = PALETTES[spec.templateId] ?? PALETTES['news/tech-dark'];
  return <AbsoluteFill style={{background: c.bg, color: c.text, fontFamily: FONT_MAIN}}>
    <BackgroundMusic src={spec.video.bgMusic ?? null}/>
    <Audio src={staticFile(`${slug}/voice.mp3`)}/>
    <Series>
      {spec.scenes.map((scene, i) => <Series.Sequence key={i} durationInFrames={Math.max(1, scene.durationFrames)} premountFor={30}>
        <Scene scene={scene} index={i} total={spec.scenes.length} c={c} date={spec.video.date}/>
      </Series.Sequence>)}
    </Series>
    <Chrome spec={spec} c={c}/>
    <Captions slug={slug} c={c}/>
  </AbsoluteFill>;
};
