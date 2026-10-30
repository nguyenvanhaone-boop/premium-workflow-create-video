/**
 * Scene kinds for everyday and entertainment topics, built on the short-video
 * formats that keep viewers watching (docs/templates/motion/formats.md):
 * a quiz with a countdown before the answer, one entry of a countdown list,
 * and a common belief stamped true or false before the fact appears.
 */
import React from 'react';
import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {Headline, MotionIcon, SketchCircle, SketchRect, useDraw, useEnter, useMotion} from './primitives';
import {findCue} from './timing';
import type {MythVisual, QuizVisual, RankVisual} from './types';

/** Frame (from the scene start) at which `cue` is spoken, or `fallback` when it is not. */
function useCueFrame(cue: string | undefined, fallback: number, lead = 4) {
  const {scene, words} = useMotion();
  const {fps} = useVideoConfig();
  if (!cue) return fallback;
  const at = findCue(words, cue, scene.startFrame / fps, (scene.startFrame + scene.durationFrames) / fps);
  return at === null ? fallback : Math.max(0, Math.round((at - scene.startFrame / fps) * fps) - lead);
}

const LETTERS = ['A', 'B', 'C', 'D'];
/** Seconds of countdown before the answer when the scene is long enough. */
const COUNTDOWN = 3;

export function QuizScene({v}: {v: QuizVisual}) {
  const {theme, u, wide, inner, scene} = useMotion();
  const {fps} = useVideoConfig();
  const frame = useCurrentFrame();
  const n = v.options.length;
  const shown = 14 + n * 8 + 6;
  // The answer is revealed when it is spoken, else a little past the middle; never before the options are read.
  const reveal = Math.max(shown + fps, useCueFrame(v.cue, Math.round(scene.durationFrames * 0.6)));
  const tick = Math.max(shown, reveal - COUNTDOWN * fps);
  const left = Math.ceil((reveal - frame) / fps);
  const counting = frame >= tick && frame < reveal;
  const done = frame >= reveal;
  const explain = useEnter(reveal + 14);
  const gap = 26 * u;
  const cardW = wide ? (inner - gap) / 2 : inner;
  const cardH = (wide ? 150 : n > 3 ? 140 : 160) * u;

  return <div style={{display: 'grid', gap: 44 * u, alignContent: 'center', height: '100%'}}>
    <div style={{display: 'flex', alignItems: 'center', gap: 30 * u}}>
      <div style={{flex: 1}}><Headline text={v.headline} size={wide ? 70 : 74}/></div>
      <Countdown left={Math.min(COUNTDOWN, left)} progress={counting ? (frame - tick) / Math.max(1, reveal - tick) : done ? 1 : 0} visible={frame >= tick - 8} done={done}/>
    </div>
    <div style={{display: 'grid', gridTemplateColumns: wide ? '1fr 1fr' : '1fr', gap}}>
      {v.options.map((option, i) => <Option key={i} letter={LETTERS[i]} text={option} delay={14 + i * 8} width={cardW} height={cardH}
        state={!done ? 'idle' : i === v.answer ? 'right' : 'wrong'} index={i}/>)}
    </div>
    {v.explain && <div style={{fontSize: 40 * u * (theme.sketchy ? 1.12 : 1), lineHeight: 1.35, color: theme.ink, opacity: explain, transform: `translateY(${(1 - explain) * 24}px)`}}>
      {v.explain}
    </div>}
  </div>;
}

function Countdown({left, progress, visible, done}: {left: number; progress: number; visible: boolean; done: boolean}) {
  const {theme, u} = useMotion();
  const d = 150 * u;
  const pop = useEnter(0);
  if (!visible) return <div style={{width: d, height: d, flex: 'none'}}/>;
  return <div style={{position: 'relative', width: d, height: d, flex: 'none', display: 'grid', placeItems: 'center', opacity: pop}}>
    <svg viewBox="0 0 100 100" width={d} height={d} style={{position: 'absolute', inset: 0, overflow: 'visible', transform: 'rotate(-90deg)'}}>
      <circle cx={50} cy={50} r={44} fill={theme.panel} stroke={theme.line} strokeWidth={6}/>
      <circle cx={50} cy={50} r={44} fill="none" stroke={done ? theme.accent2 : theme.accent} strokeWidth={7} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={progress}/>
    </svg>
    <div style={{position: 'relative', fontFamily: theme.display, fontWeight: 800, fontSize: 64 * u * (theme.sketchy ? 1.12 : 1), color: done ? theme.accent2 : theme.ink}}>
      {done ? <MotionIcon name="Check" size={70 * u} color={theme.accent2} stroke={3}/> : left}
    </div>
  </div>;
}

function Option({letter, text, delay, width, height, state, index}: {letter: string; text: string; delay: number; width: number; height: number; state: 'idle' | 'right' | 'wrong'; index: number}) {
  const {theme, u} = useMotion();
  const p = useEnter(delay, true);
  const right = state === 'right';
  const badge = 74 * u;
  return <div style={{position: 'relative', width, height, opacity: Math.min(1, p * 2) * (state === 'wrong' ? 0.38 : 1), transform: `translateX(${(1 - p) * 60 * u}px) scale(${right ? 1.03 : 1})`}}>
    <svg width={width} height={height} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
      {!theme.sketchy && <rect x={2} y={2} width={width - 4} height={height - 4} rx={24 * u} fill={right ? `${theme.accent2}2E` : theme.panel}/>}
      <SketchRect x={3} y={3} w={width - 6} h={height - 6} r={24 * u} progress={1} color={right ? theme.accent2 : theme.sketchy ? theme.ink : theme.line}
        width={right ? 5 : theme.sketchy ? 3 : 2} fill={right && theme.sketchy ? theme.marker : undefined} seed={index + 41}/>
    </svg>
    <div style={{position: 'relative', height: '100%', display: 'flex', alignItems: 'center', gap: 26 * u, padding: `0 ${30 * u}px`}}>
      <div style={{flex: 'none', width: badge, height: badge, borderRadius: '50%', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 38 * u,
        background: right ? theme.accent2 : theme.accent, color: theme.sketchy ? '#FFFFFF' : theme.onAccent}}>
        {right ? <MotionIcon name="Check" size={42 * u} color={theme.sketchy ? '#FFFFFF' : theme.onAccent} stroke={3}/> : letter}
      </div>
      <div style={{fontSize: 42 * u * (theme.sketchy ? 1.12 : 1), lineHeight: 1.2, fontWeight: theme.sketchy ? 400 : 700, color: theme.ink}}>{text}</div>
    </div>
  </div>;
}

export function RankScene({v}: {v: RankVisual}) {
  const {theme, u, wide, innerHeight} = useMotion();
  const frame = useCurrentFrame();
  const slam = useEnter(2, true);
  const icon = useEnter(14, true);
  const detail = useEnter(22);
  const ring = useDraw(4, 20);
  // Smaller when a picture shares the frame.
  const big = Math.min((wide ? 300 : 340) * u, innerHeight * (wide ? 0.5 : 0.34));
  const number = <div style={{position: 'relative', width: big, height: big, flex: 'none', display: 'grid', placeItems: 'center'}}>
    <svg viewBox="0 0 200 200" width={big} height={big} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
      {!theme.sketchy && <circle cx={100} cy={100} r={92} fill={theme.panel} opacity={ring}/>}
      <SketchCircle cx={100} cy={100} d={184} progress={ring} color={theme.accent} width={theme.sketchy ? 5 : 4} fill={theme.sketchy ? theme.marker : undefined} seed={v.rank + 3}/>
    </svg>
    <div style={{position: 'relative', fontFamily: theme.display, fontWeight: 800, fontSize: big * 0.5 * (theme.sketchy ? 1.12 : 1), lineHeight: 1, color: theme.accent,
      transform: `scale(${2.2 - 1.2 * slam}) rotate(${(1 - slam) * -14}deg)`, opacity: Math.min(1, slam * 2)}}>
      <span style={{fontSize: '0.45em', verticalAlign: '0.7em', color: theme.muted}}>#</span>{v.rank}
    </div>
    {v.icon && <div style={{position: 'absolute', right: -10 * u, bottom: -6 * u, width: 110 * u, height: 110 * u, borderRadius: '50%', display: 'grid', placeItems: 'center',
      background: theme.accent2, transform: `scale(${icon})`, boxShadow: theme.sketchy ? 'none' : `0 0 ${30 * u}px ${theme.accent2}55`}}>
      <MotionIcon name={v.icon} size={58 * u} color={theme.sketchy ? '#FFFFFF' : theme.onAccent}/>
    </div>}
  </div>;
  // Countdown progress: entries already told (higher numbers) are filled, this one is lit.
  const dots = <div style={{display: 'flex', gap: 14 * u, alignItems: 'center'}}>
    {Array.from({length: v.total}, (_, i) => v.total - i).map((r) => <div key={r} style={{
      width: (r === v.rank ? 60 : 26) * u, height: 26 * u, borderRadius: 13 * u, display: 'grid', placeItems: 'center',
      fontSize: 18 * u, fontWeight: 800, color: theme.sketchy ? '#FFFFFF' : theme.onAccent,
      background: r === v.rank ? theme.accent : r > v.rank ? theme.accent2 : theme.line, opacity: interpolate(frame, [6 + (v.total - r) * 3, 14 + (v.total - r) * 3], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})}}>
      {r === v.rank ? r : ''}
    </div>)}
  </div>;
  const words = <div style={{display: 'grid', gap: 28 * u, justifyItems: wide ? 'start' : 'center', textAlign: wide ? 'left' : 'center'}}>
    {dots}
    <Headline text={v.headline} size={wide ? 84 : 86} delay={10}/>
    {v.detail && <div style={{fontSize: 44 * u * (theme.sketchy ? 1.12 : 1), lineHeight: 1.38, color: theme.muted, opacity: detail, transform: `translateY(${(1 - detail) * 24}px)`, maxWidth: 900 * u}}>{v.detail}</div>}
  </div>;
  return <div style={{display: 'flex', flexDirection: wide ? 'row' : 'column', gap: (wide ? 90 : 60) * u, alignItems: 'center', justifyContent: 'center', height: '100%'}}>
    {number}{words}
  </div>;
}

const VERDICT: Record<MythVisual['verdict'], {label: string; icon: string}> = {
  false: {label: 'SAI', icon: 'X'},
  true: {label: 'ĐÚNG', icon: 'Check'},
  partly: {label: 'CHƯA ĐỦ', icon: 'TriangleAlert'},
};

export function MythScene({v}: {v: MythVisual}) {
  const {theme, u, wide, inner, scene} = useMotion();
  const myth = useEnter(4);
  const stampAt = Math.max(30, useCueFrame(v.cue, Math.round(scene.durationFrames * 0.36)));
  const stamp = useEnter(stampAt, true);
  const strike = useDraw(stampAt + 2, 12);
  const truth = useEnter(stampAt + 18);
  const verdict = VERDICT[v.verdict];
  const color = v.verdict === 'false' ? theme.accent : theme.accent2;
  const boxH = (wide ? 200 : 300) * u;
  const label = (text: string, tint: string) => <div style={{fontSize: 28 * u, fontWeight: 800, letterSpacing: '.14em', color: tint}}>{text}</div>;

  return <div style={{display: 'grid', gap: 44 * u, alignContent: 'center', height: '100%'}}>
    <div style={{display: 'grid', gap: 16 * u, opacity: myth, transform: `translateY(${(1 - myth) * 30}px)`}}>
      {label('NHIỀU NGƯỜI VẪN TIN', theme.muted)}
      <div style={{position: 'relative', width: inner, minHeight: boxH, display: 'grid', alignItems: 'center'}}>
        <div style={{fontFamily: theme.display, fontWeight: theme.headlineWeight, fontSize: (wide ? 72 : 78) * u * (theme.sketchy ? 1.12 : 1), lineHeight: 1.15, color: theme.ink,
          opacity: v.verdict === 'false' ? 1 - 0.4 * strike : 1}}>
          {/* A background stroke (not an overlay) so the strike follows the text onto every line it wraps to. */}
          <span style={v.verdict === 'false' ? {backgroundImage: `linear-gradient(${theme.accent}, ${theme.accent})`, backgroundRepeat: 'no-repeat', backgroundPosition: '0 58%',
            backgroundSize: `${strike * 100}% 0.08em`, boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone'} : undefined}>“{v.myth}”</span>
        </div>
        <div style={{position: 'absolute', right: 0, top: -96 * u, opacity: Math.min(1, stamp * 3), transform: `rotate(-12deg) scale(${2.4 - 1.4 * stamp})`, transformOrigin: 'center'}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 10 * u, padding: `${10 * u}px ${24 * u}px`, border: `${7 * u}px solid ${color}`, borderRadius: 16 * u,
            color, fontWeight: 800, fontSize: 56 * u, letterSpacing: '.06em', background: theme.sketchy ? 'transparent' : `${theme.bg}CC`}}>
            <MotionIcon name={verdict.icon} size={52 * u} color={color} stroke={3.2}/>{verdict.label}
          </div>
        </div>
      </div>
    </div>
    <div style={{display: 'grid', gap: 16 * u, opacity: truth, transform: `translateY(${(1 - truth) * 40}px)`}}>
      {label('SỰ THẬT', theme.accent2)}
      <div style={{display: 'flex', gap: 24 * u, alignItems: 'flex-start'}}>
        <div style={{flex: 'none', width: 74 * u, height: 74 * u, borderRadius: '50%', background: theme.accent2, display: 'grid', placeItems: 'center'}}>
          <MotionIcon name="Lightbulb" size={42 * u} color={theme.sketchy ? '#FFFFFF' : theme.onAccent}/>
        </div>
        <div style={{fontSize: 46 * u * (theme.sketchy ? 1.12 : 1), lineHeight: 1.35, color: theme.ink}}>{v.truth}</div>
      </div>
    </div>
  </div>;
}
