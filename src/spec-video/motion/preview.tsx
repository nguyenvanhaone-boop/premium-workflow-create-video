// Remotion Studio for building Kinora Motion scenes: npm run motion:preview
// Every scene kind gets its own composition in both looks and three frames, so
// you can scrub the one you are working on without running the n8n pipeline.
import React from 'react';
import {Composition, Folder, registerRoot} from 'remotion';
import {MotionVideo, type MotionSpec} from './MotionVideo';
import {SAMPLE_VISUALS, sampleSpec} from './samples';
import {COMPARE_SAMPLES} from './compare-samples';
import {LOOK_SHOWCASE} from './look-samples';
import {MOTION_TEMPLATES, type MotionVisual} from './types';

const SIZES = {'9x16': [1080, 1920], '16x9': [1920, 1080], '1x1': [1080, 1080]} as const;
const ASPECT = {'9x16': '9:16', '16x9': '16:9', '1x1': '1:1'} as const;
const Preview = MotionVideo as unknown as React.FC<Record<string, unknown>>;
/** The Studio's sample clip for a look (ui/looks): the core scene kinds in order. */
const showcase = (templateId: (typeof MOTION_TEMPLATES)[number], size: keyof typeof SIZES): MotionSpec => {
  const visuals = LOOK_SHOWCASE[templateId] ?? LOOK_SHOWCASE['motion/night']!;
  const base = sampleSpec(templateId, visuals.map((v) => v.kind), ASPECT[size]);
  return {...base, scenes: base.scenes.map((scene, i) => ({...scene, motion: visuals[i]}))};
};

const PreviewRoot: React.FC = () => <>
  {MOTION_TEMPLATES.map((templateId) => <Folder key={templateId} name={templateId.replace('/', '-')}>
    {(Object.keys(SIZES) as (keyof typeof SIZES)[]).map((size) => {
      const all: MotionSpec = sampleSpec(templateId, undefined, ASPECT[size]);
      return <Folder key={size} name={size}>
        {Object.entries(COMPARE_SAMPLES).map(([name, motion]) => {
          const base = sampleSpec(templateId, ['compare'], ASPECT[size]);
          const spec = {...base, scenes: [{...base.scenes[0], motion}]};
          return <Composition key={name} id={`${templateId.replace('/', '-')}-${size}-compare-${name}`} component={Preview} durationInFrames={spec.totalFrames} fps={30} width={SIZES[size][0]} height={SIZES[size][1]} defaultProps={{slug: 'motion-preview', spec}}/>;
        })}
        <Composition id={`${templateId.replace('/', '-')}-${size}-showcase`} component={Preview} durationInFrames={showcase(templateId, size).totalFrames} fps={30} width={SIZES[size][0]} height={SIZES[size][1]} defaultProps={{slug: 'motion-preview', spec: showcase(templateId, size)}}/>
        <Composition id={`${templateId.replace('/', '-')}-${size}-all`} component={Preview} durationInFrames={all.totalFrames} fps={30} width={SIZES[size][0]} height={SIZES[size][1]} defaultProps={{slug: 'motion-preview', spec: all}}/>
        {(Object.keys(SAMPLE_VISUALS) as MotionVisual['kind'][]).map((kind) => {
          const spec = sampleSpec(templateId, [kind], ASPECT[size]);
          return <Composition key={kind} id={`${templateId.replace('/', '-')}-${size}-${kind}`} component={Preview} durationInFrames={spec.totalFrames} fps={30} width={SIZES[size][0]} height={SIZES[size][1]} defaultProps={{slug: 'motion-preview', spec}}/>;
        })}
      </Folder>;
    })}
  </Folder>)}
</>;

registerRoot(PreviewRoot);
