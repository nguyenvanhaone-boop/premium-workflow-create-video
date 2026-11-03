import {describe, expect, it} from 'vitest';
import {findCue, itemFrames} from './timing';

const words = [
  {word: 'Đầu', start: 1.0, end: 1.2}, {word: 'tiên,', start: 1.2, end: 1.5}, {word: 'adenosine', start: 1.6, end: 2.2},
  {word: 'tích', start: 2.3, end: 2.5}, {word: 'tụ.', start: 2.5, end: 2.8}, {word: 'Sau', start: 4.0, end: 4.2}, {word: 'đó', start: 4.2, end: 4.4},
  {word: 'caffeine', start: 4.5, end: 5.0}, {word: 'chiếm', start: 5.1, end: 5.4}, {word: 'chỗ.', start: 5.4, end: 5.8},
];

describe('Kinora Motion cue timing', () => {
  it('finds a phrase regardless of accents, case and punctuation', () => {
    expect(findCue(words, 'dau tien', 0, 10)).toBe(1.0);
    expect(findCue(words, 'Caffeine chiếm chỗ', 0, 10)).toBe(4.5);
    expect(findCue(words, 'caffeine', 0, 4)).toBeNull();
    expect(findCue(words, 'không có', 0, 10)).toBeNull();
  });

  it('shows cued items when they are spoken and spreads the rest', () => {
    const scene = {startFrame: 0, durationFrames: 210};
    const [a, b, c] = itemFrames([{}, {cue: 'adenosine tích tụ'}, {cue: 'caffeine'}], scene, words, 30);
    expect(a).toBe(18);
    expect(b).toBe(Math.round(1.6 * 30) - 6);
    expect(c).toBe(Math.round(4.5 * 30) - 6);
  });

  it('never leaves a scene empty waiting for the first cue', () => {
    const scene = {startFrame: 0, durationFrames: 210};
    const [a, b, c] = itemFrames([{cue: 'caffeine'}, {cue: 'chiếm chỗ'}, {}], scene, words, 30);
    expect(a).toBe(18);
    expect(b).toBe(Math.round(5.1 * 30) - 6);
    expect(c).toBeGreaterThan(b);
    expect(c).toBeLessThan(210);
  });

  it('keeps items in order when a cue is missing or spoken too early', () => {
    const frames = itemFrames([{cue: 'caffeine'}, {cue: 'đầu tiên'}, {cue: 'không có'}], {startFrame: 0, durationFrames: 300}, words, 30);
    expect(frames[1]).toBeGreaterThan(frames[0]);
    expect(frames[2]).toBeGreaterThan(frames[1]);
  });

  it('spreads items evenly without a timeline', () => {
    const frames = itemFrames([{}, {}, {}], {startFrame: 300, durationFrames: 150}, [], 30);
    expect(frames[0]).toBe(18);
    expect(frames[2]).toBe(105);
  });
});
