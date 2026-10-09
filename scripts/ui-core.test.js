import {describe, expect, it} from 'vitest';
import {applyEdits, editableFields, parseRange, revisionOf} from './ui-core.mjs';

const validators = {
  resolveMotionCues: (motion) => motion,
  validateMotionVideo: () => ({beatCount: 1, targetCount: 1}),
};

const spec = {
  fps: 30,
  scenes: [{id: 1, startFrame: 0, durationFrames: 20}],
  motion: {version: 1, beats: [{id: 'beat-a', sceneId: 1, target: 'scene.target', kind: 'reveal', startFrame: 2, durationInFrames: 4}]},
};

describe('Motion Desk safety boundaries', () => {
  it('parses bounded byte ranges and rejects traversal-like ranges', () => {
    expect(parseRange('bytes=10-19', 100)).toEqual({start: 10, end: 19});
    expect(parseRange('bytes=-10', 100)).toEqual({start: 90, end: 99});
    expect(() => parseRange('bytes=100-110', 100)).toThrow('Invalid range');
  });

  it('only exposes fields supported by the selected beat', () => {
    expect(editableFields(spec.motion.beats[0])).toEqual(['startFrame', 'anchor', 'durationInFrames']);
    expect(revisionOf('{"a":1}')).toHaveLength(64);
  });

  it('rejects semantic target changes while allowing validated timing edits', () => {
    expect(() => applyEdits(spec, {...spec.motion, beats: [{...spec.motion.beats[0], target: 'other'}]}, {}, validators)).toThrow('Không hỗ trợ sửa target');
    const next = applyEdits(spec, {...spec.motion, beats: [{...spec.motion.beats[0], startFrame: 5}]}, {}, validators);
    expect(next.motion.beats[0].startFrame).toBe(5);
  });
});
