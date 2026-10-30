import {describe, expect, it} from 'vitest';
import {ASPECT_CANVAS, frameLayout, specMetadata} from './layout';
// @ts-expect-error -- plain JS server module without type declarations
import {validateAutoSpec} from '../../scripts/ui-pipeline.mjs';

/** Smallest spec the n8n Director can emit that the renderer accepts. */
const sampleSpec = (aspect?: '9:16' | '16:9' | '1:1') => ({
  templateId: 'news/tech-dark',
  slug: 'sample',
  fps: 30,
  totalFrames: 150,
  ...(aspect ? {output: {aspect}} : {}),
  video: {title: 'Mẫu', date: '2026-10-30'},
  scenes: [
    {type: 'hook', startFrame: 0, durationFrames: 90, hook: {headline: 'Mở đầu'}},
    {type: 'ending', startFrame: 90, durationFrames: 60, ending: {cta: 'Hết'}},
  ],
});

describe('spec-video frame math', () => {
  it('composes each aspect at 1080px on the short side', () => {
    expect(ASPECT_CANVAS['9:16']).toEqual([1080, 1920]);
    expect(ASPECT_CANVAS['16:9']).toEqual([1920, 1080]);
    expect(ASPECT_CANVAS['1:1']).toEqual([1080, 1080]);
  });

  it.each([
    ['9:16', 1080, 1920],
    ['16:9', 1920, 1080],
    ['1:1', 1080, 1080],
  ] as const)('gives a %s spec a %ix%i canvas with its own length and fps', (aspect, width, height) => {
    expect(specMetadata(sampleSpec(aspect))).toEqual({durationInFrames: 150, fps: 30, width, height});
  });

  it('defaults to a 9:16 canvas when the spec names no aspect', () => {
    expect(specMetadata(sampleSpec())).toMatchObject({width: 1080, height: 1920});
  });

  it('renders a short 9:16 placeholder when there is no spec, and never under 1 second', () => {
    expect(specMetadata(null)).toEqual({durationInFrames: 150, fps: 30, width: 1080, height: 1920});
    expect(specMetadata({totalFrames: 5}).durationInFrames).toBe(30);
  });

  it('lays out 16:9 as wide and 9:16 / 1:1 as tall, with the design unit tied to the short side', () => {
    expect(frameLayout(1920, 1080)).toMatchObject({wide: true, u: 1});
    expect(frameLayout(1080, 1920)).toMatchObject({wide: false, u: 1});
    expect(frameLayout(1080, 1080)).toMatchObject({wide: false, u: 1});
    // 720p renders scale everything by 2/3.
    expect(frameLayout(1280, 720).u).toBeCloseTo(720 / 1080);
  });

  it('accepts the minimal sample spec in every aspect', () => {
    for (const aspect of ['9:16', '16:9', '1:1'] as const) expect(validateAutoSpec(sampleSpec(aspect), 'sample')).toEqual([]);
  });
});
