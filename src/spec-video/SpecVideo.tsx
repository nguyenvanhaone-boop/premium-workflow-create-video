/**
 * SpecVideo — generic, data-driven composition used by the n8n pipeline.
 *
 * The n8n Director agent emits a spec.json (same scene schema as the news
 * templates: hook / body / ending). This composition renders any such spec
 * without generating code per video. Spec + slug arrive as input props.
 */
import React from 'react';
import {AbsoluteFill, Audio, Series, staticFile, type CalculateMetadataFunction} from 'remotion';
import * as TechDark from '../templates/news/tech-dark';
import * as TechLight from '../templates/news/tech-light';
import * as CurrentAffairsDark from '../templates/news/current-affairs-dark';
import * as CurrentAffairsLight from '../templates/news/current-affairs-light';
import * as Health from '../templates/news/health-briefing-light';
import {toHealthScene} from './health';
import {FramesVideo} from './Frames';
import {ASPECT_CANVAS, specMetadata} from './layout';
import {MotionVideo, type MotionSpec} from './motion/MotionVideo';
import type {MotionScene} from './motion/types';

type SceneKit = Pick<typeof TechDark, 'Layout' | 'SceneHook' | 'SceneBody' | 'SceneEnding'>;

export const SPEC_TEMPLATES: Record<string, SceneKit> = {
  'news/tech-dark': TechDark,
  'news/tech-light': TechLight,
  'news/current-affairs-dark': CurrentAffairsDark as unknown as SceneKit,
  'news/current-affairs-light': CurrentAffairsLight as unknown as SceneKit,
};

const HEALTH_TEMPLATE = 'news/health-briefing-light';

export interface AutoScene {
  type: 'hook' | 'body' | 'ending';
  startFrame: number;
  durationFrames: number;
  audioSegment?: {start: number; end: number; text: string};
  /** Declarative visual selected by the Director; renderers must not infer it from copy. */
  illustration?: {type: 'none' | 'scanline'};
  hook?: TechDark.SceneHookProps;
  body?: TechDark.SceneBodyProps;
  ending?: TechDark.SceneEndingProps;
  /** motion/* templates only (src/spec-video/motion). */
  motion?: MotionScene['motion'];
}

export interface AutoSpec {
  templateId: string;
  slug: string;
  fps?: number;
  totalFrames: number;
  output?: {aspect?: '9:16' | '16:9' | '1:1'; quality?: string};
  video: {title: string; date: string; bgMusic?: string | null; sfx?: boolean; voice?: boolean; captions?: boolean};
  scenes: AutoScene[];
}

export type SpecVideoProps = {
  slug: string;
  spec: AutoSpec | null;
};

export {ASPECT_CANVAS};

export const calculateSpecMetadata: CalculateMetadataFunction<SpecVideoProps> = ({props}) => specMetadata(props.spec);

export const SpecVideo: React.FC<SpecVideoProps> = ({slug, spec}) => {
  if (!spec) {
    return <AbsoluteFill style={{background: '#0B0C10', color: '#fff', justifyContent: 'center', alignItems: 'center', fontSize: 48}}>No spec provided</AbsoluteFill>;
  }
  // Kinora Motion draws every aspect itself.
  if (spec.templateId.startsWith('motion/')) return <MotionVideo slug={slug} spec={spec as unknown as MotionSpec}/>;
  // Wide and square videos get layouts made for their frame, in the template's palette.
  if (spec.output?.aspect && spec.output.aspect !== '9:16') return <FramesVideo slug={slug} spec={spec}/>;
  // Health has its own scene component; the Director's news scenes are adapted to it.
  if (spec.templateId === HEALTH_TEMPLATE) {
    return (
      <Health.Layout slug={slug} bgMusic={spec.video.bgMusic ?? null}>
        <Audio src={staticFile(`${slug}/voice.mp3`)} />
        <Series>
          {spec.scenes.map((scene, i) => (
            <Series.Sequence key={i} durationInFrames={Math.max(1, scene.durationFrames)} premountFor={30}>
              <Health.HealthScene {...toHealthScene(scene, spec.video.date)} durationFrames={Math.max(1, scene.durationFrames)} />
            </Series.Sequence>
          ))}
        </Series>
      </Health.Layout>
    );
  }
  const kit = SPEC_TEMPLATES[spec.templateId] ?? SPEC_TEMPLATES['news/tech-dark'];
  const {Layout, SceneHook, SceneBody, SceneEnding} = kit;
  return (
    <Layout slug={slug} bgMusic={spec.video.bgMusic ?? null}>
      <Audio src={staticFile(`${slug}/voice.mp3`)} />
      <AbsoluteFill>
        <Series>
          {spec.scenes.map((scene, i) => (
            <Series.Sequence key={i} durationInFrames={Math.max(1, scene.durationFrames)} premountFor={30}>
              {scene.type === 'hook' && scene.hook && <SceneHook {...scene.hook} />}
              {scene.type === 'body' && scene.body && <SceneBody {...scene.body} />}
              {scene.type === 'ending' && scene.ending && <SceneEnding {...scene.ending} />}
            </Series.Sequence>
          ))}
        </Series>
      </AbsoluteFill>
    </Layout>
  );
};
