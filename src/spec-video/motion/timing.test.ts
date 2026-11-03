import {describe, expect, it} from 'vitest';
import {findCue, itemFrames, scriptWords} from './timing';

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

describe('script words for captions', () => {
  const heard = (text: string, from = 0) => text.split(' ').map((word, i) => ({word, start: from + i * 0.5, end: from + i * 0.5 + 0.4}));
  const scene = (text: string, start: number, seconds: number) => ({startFrame: start * 30, durationFrames: seconds * 30, audioSegment: {text}});

  it('keeps the script spelling with the voice timing', () => {
    // From a test video: Whisper heard "Riley" for Rayleigh.
    const words = scriptWords([scene('Đó là tán xạ Rayleigh.', 0, 3)], heard('Đó là tán xạ Riley.'), 30);
    expect(words.map((w) => w.word)).toEqual(['Đó', 'là', 'tán', 'xạ', 'Rayleigh.']);
    expect(words[4].start).toBeGreaterThanOrEqual(words[3].end);
    expect(words[4].end).toBe(2.4);
  });

  it('spreads words Whisper wrote as one number over its time', () => {
    const words = scriptWords([scene('vô địch năm hai nghìn hai mươi hai rồi', 0, 5)], heard('vô địch năm 2022 rồi'), 30);
    expect(words.map((w) => w.word)).toEqual(['vô', 'địch', 'năm', 'hai', 'nghìn', 'hai', 'mươi', 'hai', 'rồi']);
    const spread = words.slice(3, 8);
    expect(spread[0].start).toBeCloseTo(1.4);
    expect(spread[4].end).toBeCloseTo(2);
    expect(spread.every((w, i) => i === 0 || w.start >= spread[i - 1].start)).toBe(true);
  });

  it('times each scene from its own words and keeps what was heard when the script does not match', () => {
    const said = [...heard('một hai ba', 0), ...heard('x y z w', 2)];
    const words = scriptWords([scene('một hai ba', 0, 2), scene('bốn năm sáu bảy', 2, 2)], said, 30);
    expect(words.slice(0, 3).map((w) => w.word)).toEqual(['một', 'hai', 'ba']);
    expect(words.slice(3).map((w) => w.word)).toEqual(['x', 'y', 'z', 'w']);
  });
});

