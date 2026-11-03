import {describe, expect, it} from 'vitest';
import {GLYPH, compareLayout, compareTiming} from './compare-layout';
import {spring} from 'remotion';
import type {CompareVisual} from './types';

const visual = (left: number, right: number, text = 'Compare this point'): CompareVisual => ({
  kind: 'compare', headline: 'Two options compared',
  left: {label: 'Option A', items: Array.from({length: left}, (_, i) => `${i + 1}: ${text}`)},
  right: {label: 'Option B', items: Array.from({length: right}, (_, i) => `${i + 1}: ${text}`)},
});

describe('comparison layout', () => {
  for (const [left, right] of [[1, 1], [3, 3], [2, 5], [0, 0], [0, 5]]) {
    it(`preserves ordering and blank partners for ${left}-${right} lists`, () => {
      const v = visual(left, right);
      const layout = compareLayout(v, 912, 1430, true);
      expect(layout.pairs).toHaveLength(Math.max(left, right));
      expect(layout.pairs.map((pair) => pair.left)).toEqual(Array.from({length: Math.max(left, right)}, (_, i) => v.left.items[i]));
      expect(layout.pairs.map((pair) => pair.right)).toEqual(Array.from({length: Math.max(left, right)}, (_, i) => v.right.items[i]));
      expect(layout.rowHeights).toHaveLength(layout.pairs.length);
      expect(Number.isFinite(layout.totalHeight)).toBe(true);
    });
  }

  for (const [aspect, width, height, portrait] of [
    ['9:16', 912, 1430, true], ['16:9', 1640, 730, false], ['1:1', 1080 / 0.7 - 168, 1080 / 0.7 - 450, false],
  ] as const) {
    it(`fits the safe area for ${aspect}, including maximum server copy`, () => {
      const v = visual(2, 5, 'A'.repeat(67));
      v.headline = 'Headline '.repeat(13).slice(0, 120);
      v.left.label = 'A'.repeat(40);
      v.right.label = 'B'.repeat(40);
      const layout = compareLayout(v, width, height, portrait);
      expect(layout.totalHeight).toBeLessThanOrEqual(height);
      expect(layout.panelWidth).toBeGreaterThan(0);
      expect(layout.font).toBeGreaterThanOrEqual(20);
      expect(layout.stacked).toBe(portrait);
      expect(layout.stacked ? layout.panelWidth : layout.panelWidth * 2 + layout.gap).toBeCloseTo(width);
    });
  }

  it('keeps short portrait copy side by side and never stacks square or landscape', () => {
    expect(compareLayout(visual(3, 3), 912, 1430, true).stacked).toBe(false);
    expect(compareLayout(visual(5, 5, 'long '.repeat(14)), 1640, 730, false).stacked).toBe(false);
  });

  it('leaves room for a second line where bold Vietnamese copy wraps', () => {
    // From a production video: "8 Quả Bóng Vàng" wraps at this width, and the next point used to sit on top of it.
    const v: CompareVisual = {kind: 'compare', headline: 'So sánh thành tích sự nghiệp',
      left: {label: 'Lionel Messi', items: ['8 Quả Bóng Vàng', 'Vô địch World Cup 2022', 'Hơn 900 bàn thắng']},
      right: {label: 'Cristiano Ronaldo', items: ['5 Quả Bóng Vàng', 'Kỷ lục ghi bàn nhiều nhất', 'Hơn 900 bàn thắng']}};
    const layout = compareLayout(v, 912, 1430, true);
    expect(layout.stacked).toBe(false);
    expect(layout.rowHeights[0]).toBeGreaterThanOrEqual(2 * layout.font * 1.3);
    // The narrower hand-drawn face keeps it on one line.
    const hand = compareLayout(v, 912, 1430, true, GLYPH.hand);
    expect(hand.rowHeights[0]).toBeLessThan(2 * hand.font * 1.3);
  });

  it('does not silently discard extra input rows', () => {
    expect(compareLayout(visual(6, 7), 1640, 730, false).pairs).toHaveLength(7);
  });

  it('sizes stacked panels from their own content', () => {
    const layout = compareLayout(visual(2, 5, 'Nội dung tiếng Việt có dấu để kiểm tra xuống dòng'), 912, 1430, true);
    expect(layout.stacked).toBe(true);
    expect(layout.leftPanelHeight).toBeLessThan(layout.rightPanelHeight);
    expect(layout.boardHeight).toBe(layout.leftPanelHeight + layout.rightPanelHeight + layout.gap);
  });
});

describe('comparison timing', () => {
  for (const fps of [24, 30, 60]) {
    for (const seconds of [1, 2, 5, 12]) {
      it(`finishes a five-pair reveal within 70% of ${seconds}s at ${fps}fps`, () => {
        const duration = seconds * fps;
        const timing = compareTiming(duration, fps, 5);
        expect(timing.pairs).toHaveLength(5);
        expect(timing.pairs.every((frame, i) => i === 0 || frame > timing.pairs[i - 1])).toBe(true);
        expect(timing.pairs[0]).toBeGreaterThanOrEqual(timing.right + timing.enter);
        expect(timing.pairs[4] + timing.enter).toBeLessThanOrEqual(duration * 0.7);
        expect(timing.vs + timing.enter).toBeLessThanOrEqual(duration * 0.7);
        for (const delay of [timing.left, timing.right, timing.vs, ...timing.pairs]) {
          expect(spring({frame: timing.finish - delay, fps, durationInFrames: timing.enter, config: {damping: 200, mass: 0.7}})).toBeCloseTo(1, 2);
        }
        expect(compareTiming(duration, fps, 5)).toEqual(timing);
      });
    }
  }
  it('supports empty and single-pair comparisons', () => {
    expect(compareTiming(150, 30, 0).pairs).toEqual([]);
    expect(compareTiming(150, 30, 1).pairs).toHaveLength(1);
  });
});
