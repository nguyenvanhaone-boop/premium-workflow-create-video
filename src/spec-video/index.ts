// Standalone Remotion entry for the n8n pipeline: bundles only SpecVideo, so
// per-run coder files under src/scenes cannot break automated renders.
import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {SpecVideo, calculateSpecMetadata, type SpecVideoProps} from './SpecVideo';

const SpecRoot: React.FC = () =>
  React.createElement(Composition, {
    id: 'SpecVideo',
    component: SpecVideo as unknown as React.FC<Record<string, unknown>>,
    calculateMetadata: calculateSpecMetadata as never,
    durationInFrames: 150,
    fps: 30,
    width: 1080,
    height: 1920,
    defaultProps: {slug: 'auto-sample', spec: null} satisfies SpecVideoProps,
  });

registerRoot(SpecRoot);
