import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {Video, type VideoProps} from './Video';
import {ShortVideo} from './ShortVideo';
import {Thumbnail} from './bresenham/Thumbnail';

// These values are updated by the coder agent after each video generation.
const defaultSlug = '2026-10-01-bresenham-explained';
const defaultDuration = 16286;
const defaultWidth = 1920;
const defaultHeight = 1080;

export const RemotionRoot: React.FC = () => (
  <>
  <Composition id="Thumbnail" component={Thumbnail} durationInFrames={1} fps={30} width={1920} height={1080} />
  <Composition id="BresenhamShort" component={ShortVideo as any} durationInFrames={1950} fps={30} width={1080} height={1920} defaultProps={{slug: "2026-10-01-bresenham-short"}} />
  <Composition
    id="Video"
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component={Video as any}
    durationInFrames={defaultDuration}
    fps={30}
    width={defaultWidth}
    height={defaultHeight}
    defaultProps={{slug: defaultSlug} satisfies VideoProps}
  />
  </>
);

registerRoot(RemotionRoot);
