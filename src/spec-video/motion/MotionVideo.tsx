/**
 * Kinora Motion: renders a motion/* spec. Each scene's `motion.kind` selects a
 * scene component; this file owns everything shared across scenes (background,
 * voice, transition sounds, progress bar, captions, safe areas).
 */
import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Sequence, Series, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {BackgroundMusic} from '../../components/BackgroundMusic';
import {TRANSITION_SFX} from '../../templates/creative/free-style-sfx';
import {Captions} from '../Frames';
import {MotionProvider} from './primitives';
import {WithPicture} from './picture';
import {EndingScene, IconsScene, ImageScene, QuoteScene, StatScene, StepsScene, TitleScene} from './scenes';
import {ChartScene} from './chart';
import {CompareScene} from './compare';
import {FlowScene} from './flow';
import {MapScene, TimelineScene} from './placeholders';
import {SortScene} from './sort';
import {TraceScene} from './trace';
import {MythScene, QuizScene, RankScene} from './lifestyle';
import {motionTheme, type MotionTheme} from './theme';
import type {MotionScene, MotionVisual, Word} from './types';

export type MotionSpec = {
  templateId: string;
  slug: string;
  fps?: number;
  totalFrames: number;
  output?: {aspect?: '9:16' | '16:9' | '1:1'; quality?: string};
  /** `voice: false` and `captions: false` are for previews without narration. */
  video: {title: string; date: string; bgMusic?: string | null; sfx?: boolean; voice?: boolean; captions?: boolean};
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
  const exit = interpolate(frame, [scene.durationFrames - 8, scene.durationFrames], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const pad = wide ? 140 * u : 84 * u;
  const [top, bottom] = (square ? [190, 260] : wide ? [150, 200] : [190, 300]).map((x) => x * u);
  return <MotionProvider value={{theme, scene, index, words, u, wide, inner: width - 2 * pad, innerHeight: height - top - bottom}}>
    <AbsoluteFill style={{opacity: exit, padding: `${top}px ${pad}px ${bottom}px`, fontFamily: theme.font, color: theme.ink}}>
      {/* The image kind lays out its own photo; every other kind gets its picture beside it. */}
      <WithPicture image={scene.motion.kind !== 'image' && 'image' in scene.motion ? scene.motion.image : undefined}><Visual v={scene.motion}/></WithPicture>
    </AbsoluteFill>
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

export const MotionVideo: React.FC<{slug: string; spec: MotionSpec}> = ({slug, spec}) => {
  const theme = motionTheme(spec.templateId);
  const voice = spec.video.voice !== false;
  const words = useWords(slug, voice);
  const sfx = spec.video.sfx !== false ? TRANSITION_SFX[theme.sketchy ? 'pageTurn' : 'whoosh'] : null;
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
    <Progress spec={spec} theme={theme}/>
    {voice && spec.video.captions !== false && <Captions slug={slug} c={{accent: theme.accent}}/>}
  </AbsoluteFill>;
};
