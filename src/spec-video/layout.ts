/**
 * Pure frame math for SpecVideo and Frames: no React, no Remotion, so it can be
 * tested without rendering a video.
 */
export type Aspect = '9:16' | '16:9' | '1:1';

/** Compose at 1080p on the short side; 720p is produced with --scale. */
export const ASPECT_CANVAS = {'9:16': [1080, 1920], '16:9': [1920, 1080], '1:1': [1080, 1080]} as const;

type MetadataSpec = {fps?: number; totalFrames?: number; output?: {aspect?: Aspect}} | null | undefined;

/** Canvas size, fps and length for a spec; a missing spec renders a short 9:16 placeholder. */
export function specMetadata(spec: MetadataSpec) {
  const [width, height] = ASPECT_CANVAS[spec?.output?.aspect ?? '9:16'] ?? ASPECT_CANVAS['9:16'];
  return {durationInFrames: Math.max(30, spec?.totalFrames ?? 150), fps: spec?.fps ?? 30, width, height};
}

/** Layout of a frame: wide when clearly landscape; design unit 1 = 1080px on the short side. */
export function frameLayout(width: number, height: number) {
  return {wide: width / height > 1.2, u: Math.min(width, height) / 1080, width, height};
}
