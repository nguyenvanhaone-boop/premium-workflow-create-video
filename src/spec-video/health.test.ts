import {describe, expect, it} from 'vitest';
import {splitAccent, toHealthScene} from './health';
import type {AutoScene} from './SpecVideo';

const at = {startFrame: 0, durationFrames: 90};
const body = (extra: Partial<NonNullable<AutoScene['body']>>): AutoScene => ({...at, type: 'body', body: {badge: {type: 'analysis'}, headline: 'Ngủ đủ {7 giờ}', body: 'Người lớn cần ngủ 7–9 giờ.', ...extra}});

describe('splitAccent', () => {
  it('drops braces and keeps the braced phrases as accents', () => {
    expect(splitAccent('Uống đủ {2 lít} nước mỗi {ngày}')).toEqual({headline: 'Uống đủ 2 lít nước mỗi ngày', accentWords: ['2 lít', 'ngày']});
  });

  it('reads the *…* markers of older specs', () => {
    expect(splitAccent('AI đang thay đổi cách *làm video*')).toEqual({headline: 'AI đang thay đổi cách làm video', accentWords: ['làm video']});
  });
});

describe('toHealthScene', () => {
  it('opens with the hook and closes with the ending', () => {
    expect(toHealthScene({...at, type: 'hook', hook: {badge: {type: 'breaking'}, headline: 'Thiếu ngủ {nguy hiểm}', lead: 'Ba điều cần biết', tags: ['giacngu']}}, '31/10/2026'))
      .toEqual({variant: 'opening', meta: 'TIN NÓNG · 31/10/2026', headline: 'Thiếu ngủ nguy hiểm', accentWords: ['nguy hiểm'], body: 'Ba điều cần biết', hashtags: '#giacngu'});
    expect(toHealthScene({...at, type: 'ending', ending: {headline: 'Ngủ sớm hơn', body: 'Hỏi bác sĩ khi cần'}}, '31/10/2026'))
      .toMatchObject({variant: 'closing', meta: 'KHUYẾN CÁO · 31/10/2026', headline: 'Ngủ sớm hơn', body: 'Hỏi bác sĩ khi cần'});
  });

  it('turns a stat into the stat panel with a Vietnamese number', () => {
    expect(toHealthScene(body({stat: {value: 1250.5, suffix: ' người', label: 'ca mỗi năm'}}), '')).toMatchObject({variant: 'stat', meta: 'PHÂN TÍCH', stat: {value: '1.250,5', unit: 'người', label: 'ca mỗi năm'}});
  });

  it('shows an image as evidence media', () => {
    expect(toHealthScene(body({image: {src: 'https://upload.wikimedia.org/a.jpg', credit: 'Wikimedia Commons'}}), '').media)
      .toEqual({src: 'https://upload.wikimedia.org/a.jpg', credit: 'Wikimedia Commons', mediaType: 'ẢNH'});
  });

  it('keeps chart and comparison data as text', () => {
    expect(toHealthScene(body({chart: {bars: [{label: 'Trẻ em', value: 10}, {label: 'Người lớn', value: 7}], unit: 'giờ'}}), '').body2).toBe('Trẻ em: 10 giờ · Người lớn: 7 giờ');
    expect(toHealthScene(body({compare: {leftLabel: 'Ngủ đủ', leftItems: ['tỉnh táo'], rightLabel: 'Thiếu ngủ', rightItems: ['mệt', 'kém tập trung']}}), '').body2)
      .toBe('Ngủ đủ: tỉnh táo · Thiếu ngủ: mệt, kém tập trung');
  });

  it('falls back to a text card', () => {
    expect(toHealthScene(body({}), '')).toMatchObject({variant: 'evidence', headline: 'Ngủ đủ 7 giờ', accentWords: ['7 giờ']});
  });
});
