/**
 * Kinora Motion: renders a motion/* spec. Each scene's `motion.kind` selects a
 * scene component; this file owns everything shared across scenes (background,
 * voice, transition sounds, progress bar, captions, safe areas).
 */
import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Sequence, Series, cancelRender, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {BackgroundMusic} from '../../components/BackgroundMusic';
import {TRANSITION_SFX} from '../../templates/creative/free-style-sfx';
import {Captions} from '../Frames';
import {MotionProvider} from './primitives';
import {WithPicture} from './picture';
import {PhotoScene} from './photo';
import {EndingScene, IconsScene, ImageScene, QuoteScene, StatScene, StepsScene, TitleScene} from './scenes';
import {ChartScene} from './chart';
import {DiagramScene} from './diagram';
import {FormulaScene, RuleScene} from './lecture';
import {CompareScene} from './compare';
import {FlowScene} from './flow';
import {MapScene, TimelineScene} from './placeholders';
import {SortScene} from './sort';
import {TraceScene} from './trace';
import {MythScene, QuizScene, RankScene} from './lifestyle';
import {motionTheme, type MotionTheme} from './theme';
import {scriptWords} from './timing';
import type {MotionScene, MotionVisual, Word} from './types';

export type MotionSpec = {
  templateId: string;
  slug: string;
  fps?: number;
  totalFrames: number;
  output?: {aspect?: '9:16' | '16:9' | '1:1'; quality?: string};
  /**
   * `voice: false` and `captions: false` are for previews without narration.
   * `kicker` is the short topic the lecture look prints above every scene ("BRESENHAM / 03").
   */
  video: {title: string; date: string; kicker?: string; bgMusic?: string | null; sfx?: boolean; voice?: boolean; captions?: boolean};
  scenes: MotionScene[];
};

export function Visual({v}: {v: MotionVisual}) {
  switch (v.kind) {
    case 'title': return <TitleScene v={v}/>;
    case 'steps': return <StepsScene v={v}/>;
    case 'icons': return <IconsScene v={v}/>;
    case 'stat': return <StatScene v={v}/>;
    case 'quote': return <QuoteScene v={v}/>;
    case 'image': return <ImageScene v={v}/>;
    // SceneFrame draws photos full-frame; anywhere else one is a framed image.
    case 'photo': return <ImageScene v={{...v, kind: 'image'}}/>;
    case 'ending': return <EndingScene v={v}/>;
    case 'chart': return <ChartScene v={v}/>;
    case 'map': return <MapScene v={v}/>;
    case 'compare': return <CompareScene v={v}/>;
    case 'timeline': return <TimelineScene v={v}/>;
    case 'flow': return <FlowScene v={v}/>;
    case 'sort': return <SortScene v={v}/>;
    case 'trace': return <TraceScene v={v}/>;
    case 'quiz': return <QuizScene v={v}/>;
    case 'rank': return <RankScene v={v}/>;
    case 'myth': return <MythScene v={v}/>;
    case 'diagram': return <DiagramScene v={v}/>;
    case 'formula': return <FormulaScene v={v}/>;
    case 'rule': return <RuleScene v={v}/>;
  }
}

/** Word timestamps for cue timing; a preview without a timeline just uses even spacing. */
function useWords(slug: string, enabled: boolean) {
  const [words, setWords] = useState<Word[]>([]);
  const [handle] = useState(() => (enabled ? delayRender('motion timeline') : null));
  useEffect(() => {
    if (handle === null) return;
    fetch(staticFile(`${slug}/timeline.json`))
      .then((r) => (r.ok ? r.json() : {words: []}))
      .then((t) => { setWords(t.words || []); continueRender(handle); })
      .catch((error) => cancelRender(error));
  }, [slug, handle]);
  return words;
}

function Background({theme}: {theme: MotionTheme}) {
  const frame = useCurrentFrame();
  if (theme.sketchy) {
    return <AbsoluteFill style={{background: theme.bg, backgroundImage: `radial-gradient(${theme.line} 1.6px, transparent 1.6px)`, backgroundSize: '44px 44px'}}/>;
  }
  if (theme.pop) {
    // Two bright lights circling the stage over slow diagonal stripes.
    const a = frame / 40;
    return <AbsoluteFill style={{background: `radial-gradient(1100px 900px at ${50 + Math.cos(a) * 30}% ${30 + Math.sin(a) * 18}%, ${theme.accent2}55, transparent 60%), radial-gradient(1000px 800px at ${50 - Math.cos(a) * 30}% ${75 - Math.sin(a) * 15}%, ${theme.accent}30, transparent 60%), repeating-linear-gradient(135deg, transparent 0 70px, rgba(255,255,255,.035) 70px 140px), ${theme.bg}`,
      backgroundPosition: `0 0, 0 0, ${frame * 1.2}px 0, 0 0`}}/>;
  }
  // A still board: one soft light in the top corner, so long reading holds feel calm.
  if (theme.slide) return <AbsoluteFill style={{background: `radial-gradient(1500px 1200px at 82% 14%, ${theme.accent2}2E, transparent 62%), ${theme.bg}`}}/>;
  const drift = Math.sin(frame / 90) * 6;
  return <AbsoluteFill style={{background: `radial-gradient(1200px 900px at ${30 + drift}% 20%, ${theme.accent}14, transparent 60%), radial-gradient(900px 700px at ${80 - drift}% 85%, ${theme.accent2}18, transparent 60%), ${theme.bg}`}}/>;
}

function SceneFrame({scene, index, theme, words}: {scene: MotionScene; index: number; theme: MotionTheme; words: readonly Word[]}) {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const wide = width / height > 1.2;
  // Square frames have the short side's width but far less height than 9:16, so everything is drawn smaller.
  const square = !wide && height / width < 1.2;
  const u = (Math.min(width, height) / 1080) * (square ? 0.7 : 1);
  // Pop cuts faster and lands each scene with a small zoom punch.
  const out = theme.pop ? 5 : 8;
  const exit = interpolate(frame, [scene.durationFrames - out, scene.durationFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const punch = theme.pop ? 1.06 - 0.06 * spring({frame, fps: 30, config: {damping: 14, stiffness: 160}}) : 1;
  const pad = wide ? 140 * u : 84 * u;
  // Pop captions sit higher and bigger, so scenes leave them more room at the bottom.
  const [top, bottom] = (square ? [190, theme.pop ? 360 : 260] : wide ? [150, theme.pop ? 230 : 200] : [190, theme.pop ? 380 : 300]).map((x) => x * u);
  const m = scene.motion;
  return <MotionProvider value={{theme, scene, index, words, u, wide, inner: width - 2 * pad, innerHeight: height - top - bottom}}>
    {m.kind === 'photo' ? <AbsoluteFill style={{opacity: exit, transform: `scale(${punch})`, fontFamily: theme.font, color: theme.ink}}><PhotoScene v={m} pad={pad} top={top} bottom={bottom}/></AbsoluteFill>
      : <AbsoluteFill style={{opacity: exit, transform: `scale(${punch})`, padding: `${top}px ${pad}px ${bottom}px`, fontFamily: theme.font, color: theme.ink}}>
        {/* The image kind lays out its own photo; every other kind gets its picture beside it. */}
        <WithPicture image={m.kind !== 'image' && 'image' in m ? m.image : undefined}><Visual v={m}/></WithPicture>
      </AbsoluteFill>}
  </MotionProvider>;
}

function Progress({spec, theme}: {spec: MotionSpec; theme: MotionTheme}) {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const wide = width / height > 1.2;
  const u = Math.min(width, height) / 1080;
  const index = spec.scenes.findIndex((s) => frame >= s.startFrame && frame < s.startFrame + s.durationFrames);
  const pad = wide ? 140 * u : 84 * u;
  return <div style={{position: 'absolute', top: 70 * u, left: pad, right: pad, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 30 * u, fontFamily: theme.font, fontSize: 28 * u * (theme.sketchy ? 1.15 : 1), color: theme.muted}}>
    <span style={{whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}>{spec.video.title}</span>
    <span style={{display: 'flex', gap: 10 * u, flex: 'none'}}>{spec.scenes.map((_, i) => <span key={i} style={{width: (i === index ? 44 : 16) * u, height: 8 * u, borderRadius: 4 * u, background: i <= index ? theme.accent : theme.line}}/>)}</span>
  </div>;
}

/**
 * Lecture chrome: "TOPIC / 03" above the scene and, when the Director names
 * one, the source page under it (between the scene and the captions).
 */
function SlideChrome({spec, theme}: {spec: MotionSpec; theme: MotionTheme}) {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const wide = width / height > 1.2;
  const square = !wide && height / width < 1.2;
  const u = (Math.min(width, height) / 1080) * (square ? 0.7 : 1);
  const index = spec.scenes.findIndex((s) => frame >= s.startFrame && frame < s.startFrame + s.durationFrames);
  const scene = spec.scenes[index];
  if (!scene) return null;
  const pad = wide ? 140 * u : 84 * u;
  const local = frame - scene.startFrame;
  const fade = interpolate(local, [0, 12, scene.durationFrames - 8, scene.durationFrames], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const kicker = (spec.video.kicker || spec.video.title).toUpperCase();
  const line: React.CSSProperties = {position: 'absolute', left: pad, right: pad, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: theme.font};
  return <>
    <div style={{...line, top: (wide ? 70 : 110) * u, fontSize: 26 * u, fontWeight: 600, letterSpacing: 3 * u, color: theme.accent}}>
      {kicker} / {String(index + 1).padStart(2, '0')}
    </div>
    {scene.source && <div style={{...line, bottom: (wide ? 150 : 215) * u, fontSize: 24 * u, color: theme.muted, opacity: fade}}>Theo {scene.source}</div>}
  </>;
}

/**
 * Pop captions: two to four words at a time, large and centred, white with a
 * dark outline; the word being said turns yellow and bounces.
 */
function PopCaptions({words, theme}: {words: readonly Word[]; theme: MotionTheme}) {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const wide = width / height > 1.2;
  // Square frames draw everything smaller (see SceneFrame), captions included.
  const square = !wide && height / width < 1.2;
  const u = (Math.min(width, height) / 1080) * (square ? 0.7 : 1);
  const chunks = React.useMemo(() => {
    const out: Word[][] = []; let cur: Word[] = [];
    words.forEach((w, i) => { const gap = i > 0 ? w.start - words[i - 1].end : 0; if (cur.length && (cur.length >= (wide ? 5 : 3) || gap > 0.35)) { out.push(cur); cur = []; } cur.push(w); });
    if (cur.length) out.push(cur);
    return out;
  }, [words, wide]);
  const t = frame / fps;
  const chunk = [...chunks].reverse().find((ch) => ch[0].start <= t);
  if (!chunk || t > chunk[chunk.length - 1].end + 0.4) return null;
  const stroke = `${5 * u}px`;
  return <div style={{position: 'absolute', left: 60 * u, right: 60 * u, bottom: (wide ? 80 : 150) * u, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: `${4 * u}px ${20 * u}px`, zIndex: 20,
    fontFamily: theme.display, fontWeight: 800, fontSize: (wide ? 70 : 84) * u, lineHeight: 1.15, textTransform: 'uppercase'}}>
    {chunk.map((w, i) => {
      const on = w.start <= t && t < w.end + 0.08;
      const pop = on ? 1 + 0.12 * Math.max(0, 1 - (t - w.start) / 0.18) : 1;
      return <span key={i} style={{color: on ? theme.accent : '#FFFFFF', transform: `scale(${pop})`, display: 'inline-block',
        WebkitTextStroke: `${stroke} #000`, paintOrder: 'stroke fill', textShadow: `0 ${6 * u}px 0 rgba(0,0,0,.45)`}}>{w.word}</span>;
    })}
  </div>;
}

export const MotionVideo: React.FC<{slug: string; spec: MotionSpec}> = ({slug, spec}) => {
  const theme = motionTheme(spec.templateId);
  const voice = spec.video.voice !== false;
  const heard = useWords(slug, voice);
  // Captions and cues read the script's spelling, timed by what Whisper heard.
  const words = React.useMemo(() => scriptWords(spec.scenes, heard, spec.fps ?? 30), [spec.scenes, heard, spec.fps]);
  const sfx = spec.video.sfx !== false ? TRANSITION_SFX[theme.sketchy ? 'pageTurn' : theme.pop ? 'whip' : 'whoosh'] : null;
  return <AbsoluteFill style={{fontFamily: theme.font}}>
    <Background theme={theme}/>
    <BackgroundMusic src={spec.video.bgMusic ?? null}/>
    {voice && <Audio src={staticFile(`${slug}/voice.mp3`)}/>}
    {sfx && spec.scenes.slice(1).map((s, i) => <Sequence key={i} from={Math.max(0, s.startFrame - 4)} durationInFrames={45}><Audio src={sfx} volume={0.14}/></Sequence>)}
    <Series>
      {spec.scenes.map((scene, i) => <Series.Sequence key={i} durationInFrames={Math.max(1, scene.durationFrames)} premountFor={30}>
        <SceneFrame scene={scene} index={i} theme={theme} words={words}/>
      </Series.Sequence>)}
    </Series>
    {theme.slide ? <SlideChrome spec={spec} theme={theme}/> : <Progress spec={spec} theme={theme}/>}
    {voice && spec.video.captions !== false && (theme.pop ? <PopCaptions words={words} theme={theme}/> : <Captions slug={slug} c={{accent: theme.accent}} words={words}/>)}
  </AbsoluteFill>;
};
