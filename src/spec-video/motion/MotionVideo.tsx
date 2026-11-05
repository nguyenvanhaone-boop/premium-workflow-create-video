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
import {MapScene} from './map';
import {TimelineScene} from './timeline';
import {SortScene} from './sort';
import {TraceScene} from './trace';
import {MythScene, QuizScene, RankScene} from './lifestyle';
import {motionTheme, type MotionTheme} from './theme';
import {Backdrop, LookChrome} from './looks';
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

function SceneFrame({scene, index, theme, words}: {scene: MotionScene; index: number; theme: MotionTheme; words: readonly Word[]}) {
  const frame = useCurrentFrame();
  const {width, height} = useVideoConfig();
  const wide = width / height > 1.2;
  // Square frames have the short side's width but far less height than 9:16, so everything is drawn smaller.
  const square = !wide && height / width < 1.2;
  const u = (Math.min(width, height) / 1080) * (square ? 0.7 : 1);
  // Each look cuts at its own speed; how a scene arrives is the look's too (theme.enter).
  const out = theme.cut;
  const exit = interpolate(frame, [scene.durationFrames - out, scene.durationFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const arrive = spring({frame, fps: 30, config: {damping: 14, stiffness: 160}});
  const transform = theme.enter === 'punch' ? `scale(${1.06 - 0.06 * arrive})`
    // Settles from slightly large over the first second and a half.
    : theme.enter === 'drift' ? `scale(${interpolate(frame, [0, 45], [1.035, 1], {extrapolateRight: 'clamp'})})`
    // Flies in from deep in the frame and out past the camera.
    : theme.enter === 'depth' ? `perspective(${1400 * u}px) translateZ(${interpolate(spring({frame, fps: 30, config: {damping: 20, stiffness: 90}}), [0, 1], [-900 * u, 0]) + (1 - exit) * 500 * u}px)`
    : 'none';
  const pad = wide ? 140 * u : 84 * u;
  // Pop captions sit higher and bigger, so scenes leave them more room at the bottom.
  const big = theme.captions === 'pop';
  const [top, bottom] = (square ? [190, big ? 360 : 260] : wide ? [150, big ? 230 : 200] : [190, big ? 380 : 300]).map((x) => x * u);
  const m = scene.motion;
  return <MotionProvider value={{theme, scene, index, words, u, wide, inner: width - 2 * pad, innerHeight: height - top - bottom}}>
    {m.kind === 'photo' ? <AbsoluteFill style={{opacity: exit, transform, fontFamily: theme.font, color: theme.ink}}><PhotoScene v={m} pad={pad} top={top} bottom={bottom}/></AbsoluteFill>
      : <AbsoluteFill style={{opacity: exit, transform, padding: `${top}px ${pad}px ${bottom}px`, fontFamily: theme.font, color: theme.ink}}>
        {/* The image kind lays out its own photo; every other kind gets its picture beside it. */}
        <WithPicture image={m.kind !== 'image' && 'image' in m ? m.image : undefined}><Visual v={m}/></WithPicture>
      </AbsoluteFill>}
  </MotionProvider>;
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
  const sfx = spec.video.sfx !== false && theme.sfx ? TRANSITION_SFX[theme.sfx] : null;
  return <AbsoluteFill style={{fontFamily: theme.font}}>
    <Backdrop theme={theme}/>
    <BackgroundMusic src={spec.video.bgMusic ?? null}/>
    {voice && <Audio src={staticFile(`${slug}/voice.mp3`)}/>}
    {sfx && spec.scenes.slice(1).map((s, i) => <Sequence key={i} from={Math.max(0, s.startFrame - 4)} durationInFrames={45}><Audio src={sfx} volume={0.14}/></Sequence>)}
    <Series>
      {spec.scenes.map((scene, i) => <Series.Sequence key={i} durationInFrames={Math.max(1, scene.durationFrames)} premountFor={30}>
        <SceneFrame scene={scene} index={i} theme={theme} words={words}/>
      </Series.Sequence>)}
    </Series>
    {theme.slide ? <SlideChrome spec={spec} theme={theme}/> : <LookChrome spec={spec} theme={theme} slug={slug} voice={voice}/>}
    {voice && spec.video.captions !== false && (theme.captions === 'pop' ? <PopCaptions words={words} theme={theme}/> : <Captions slug={slug} c={{accent: theme.accent}} words={words}/>)}
  </AbsoluteFill>;
};
