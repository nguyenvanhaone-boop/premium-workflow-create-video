import {describe, expect, it} from 'vitest';
import {MOTION_KINDS, MOTION_TEMPLATES, buildScene, validateMotionVisual} from './ui-motion.mjs';
import {validateAutoSpec} from './ui-pipeline.mjs';
import {MOTION_TEMPLATES as RENDER_TEMPLATES} from '../src/spec-video/motion/types';
import {SAMPLE_VISUALS, sampleSpec} from '../src/spec-video/motion/samples';

const body = {type: 'body', startFrame: 0, durationFrames: 90};
const motion = (v, media = null) => buildScene(body, v, media, 'motion/night', '29/10/2026').motion;

describe('Kinora Motion scene data', () => {
  it('matches the renderer on templates and kinds, and every sample renders', () => {
    expect(MOTION_TEMPLATES).toEqual([...RENDER_TEMPLATES]);
    expect(Object.keys(SAMPLE_VISUALS).sort()).toEqual([...MOTION_KINDS].sort());
    for (const v of Object.values(SAMPLE_VISUALS)) expect(validateMotionVisual(v), v.kind).toEqual([]);
    for (const id of MOTION_TEMPLATES) {
      const spec = sampleSpec(id);
      expect(validateAutoSpec({...spec, slug: 'x'}, 'x')).toEqual([]);
    }
  });

  it('turns the Director answer into each kind and keeps cues', () => {
    expect(motion({kind: 'steps', headline: 'Ba {bước}', items: [{label: 'Một', icon: 'Brain', cue: 'đầu tiên'}, {label: 'Hai', detail: 'chi tiết'}]}))
      .toEqual({kind: 'steps', headline: 'Ba bước', items: [{label: 'Một', icon: 'Brain', cue: 'đầu tiên'}, {label: 'Hai', detail: 'chi tiết'}]});
    expect(motion({kind: 'stat', headline: 'Lượng an toàn', value: 400, suffix: ' mg', label: 'mỗi ngày'})).toMatchObject({kind: 'stat', value: 400, suffix: ' mg'});
    expect(motion({kind: 'chart', headline: 'So sánh', chart: 'line', points: [{label: 'A', value: 1}, {label: 'B', value: 2}]})).toMatchObject({kind: 'chart', chart: 'line'});
    expect(motion({kind: 'compare', headline: 'A hay B', left: {label: 'A', items: ['x']}, right: {label: 'B', items: ['y']}})).toMatchObject({kind: 'compare'});
    expect(motion({kind: 'map', headline: 'Nơi trồng', countries: [{name: 'Vietnam', label: '#2'}], text: 'Theo sản lượng'})).toMatchObject({kind: 'map', note: 'Theo sản lượng'});
    expect(motion({kind: 'timeline', headline: 'Lịch sử', items: [{when: '1857', label: 'Vào Việt Nam'}, {label: 'Nay'}]}).items[1]).toEqual({when: '—', label: 'Nay'});
    expect(motion({kind: 'image', headline: 'Hạt cà phê', text: 'Rang vừa'}, {src: 'x/media/scene-1.jpg', credit: 'A · CC BY 4.0'})).toMatchObject({kind: 'image', image: {src: 'x/media/scene-1.jpg'}});
  });

  it('builds flow and sort scenes, and keeps sort data an honest example', () => {
    expect(motion({kind: 'flow', headline: 'Mưa {hình thành}', layout: 'cycle', items: [{label: 'Bốc hơi', icon: 'Sun', cue: 'bốc hơi'}, {label: 'Mưa', icon: 'Droplet'}]}))
      .toEqual({kind: 'flow', headline: 'Mưa hình thành', layout: 'cycle', items: [{label: 'Bốc hơi', icon: 'Sun', cue: 'bốc hơi'}, {label: 'Mưa', icon: 'Droplet'}]});
    expect(motion({kind: 'flow', headline: 'X', layout: 'zigzag', items: [{label: 'A'}, {label: 'B'}]}).layout).toBe('line');
    expect(motion({kind: 'sort', headline: 'Bubble', algorithm: 'bubble', values: [5, 1, 4, 2, 8]})).toEqual({kind: 'sort', headline: 'Bubble', algorithm: 'bubble', values: [5, 1, 4, 2, 8]});
    // Out-of-range, fractional and already sorted input still gives a run worth watching.
    expect(motion({kind: 'sort', headline: 'X', algorithm: 'quick', values: [-1, 2.4, 3, 300]})).toEqual({kind: 'sort', headline: 'X', algorithm: 'bubble', values: [99, 3, 2, 1]});
    expect(motion({kind: 'sort', headline: 'Ít số', algorithm: 'bubble', values: [3, 1]})).toMatchObject({kind: 'title'});
    expect(validateMotionVisual({kind: 'flow', headline: 'X', layout: 'line', items: [{label: 'A'}]})).toEqual(['flow cần layout line|cycle và 2–6 khối có label']);
    expect(validateMotionVisual({kind: 'sort', headline: 'X', algorithm: 'bubble', values: [1, 2]})).toEqual(['sort cần thuật toán bubble|selection|insertion và 4–8 số']);
  });

  it('gives a body scene with items a picture instead of a bare title', () => {
    expect(motion({kind: 'image', headline: 'Không ảnh', items: [{label: 'A', icon: 'Sun'}, {label: 'B'}]})).toMatchObject({kind: 'steps', items: [{label: 'A', icon: 'Sun'}, {label: 'B'}]});
  });

  it('drops characters the fonts cannot draw', () => {
    expect(motion({kind: 'icons', headline: 'Có trong', items: [{icon: 'Gift', label: 'Sô-cô-لا'}, {icon: 'Coffee', label: 'Cà phê ☕'}]}).items.map((i) => i.label)).toEqual(['Sô-cô-', 'Cà phê']);
  });

  it('falls back to a title card when the data is not usable', () => {
    expect(motion({kind: 'steps', headline: 'Chỉ một', items: [{label: 'Một'}]})).toMatchObject({kind: 'title', headline: 'Chỉ một'});
    expect(motion({kind: 'stat', headline: 'Không số', value: null})).toMatchObject({kind: 'title'});
    expect(motion({kind: 'image', headline: 'Không ảnh'})).toMatchObject({kind: 'title'});
    expect(motion({kind: 'nonsense', headline: 'Lạ'})).toMatchObject({kind: 'title'});
  });

  it('uses fixed kinds for the first and last scenes and reads {highlight}', () => {
    expect(buildScene({...body, type: 'hook'}, {kind: 'steps', headline: 'Vì sao {cà phê} làm tỉnh', text: 'Mở đầu'}, null, 'motion/paper', '').motion)
      .toEqual({kind: 'title', headline: 'Vì sao cà phê làm tỉnh', highlight: 'cà phê', sub: 'Mở đầu'});
    expect(buildScene({...body, type: 'ending'}, {kind: 'chart', headline: 'Hết', text: 'Cảm ơn'}, null, 'motion/paper', '').motion).toEqual({kind: 'ending', headline: 'Hết', sub: 'Cảm ơn'});
    expect(buildScene({...body, type: 'hook'}, {kind: 'title', headline: 'Mưa', icon: 'CloudRain'}, null, 'motion/paper', '').motion).toEqual({kind: 'title', headline: 'Mưa', icon: 'CloudRain'});
  });

  it('adds charts, comparisons and images to news cards', () => {
    const news = (v, media = null) => buildScene(body, v, media, 'news/tech-dark', '29/10/2026').body;
    expect(news({kind: 'chart', headline: 'X', text: 't', badge: 'analysis', points: [{label: 'A', value: 1}, {label: 'B', value: 2}], unit: '%'}).chart).toEqual({bars: [{label: 'A', value: 1}, {label: 'B', value: 2}], unit: '%'});
    expect(news({kind: 'compare', headline: 'X', left: {label: 'A', items: ['a']}, right: {label: 'B', items: ['b']}}).compare).toEqual({leftLabel: 'A', leftItems: ['a'], rightLabel: 'B', rightItems: ['b']});
    expect(news({kind: 'image', headline: 'X'}, {src: 's/media/scene-2.jpg', credit: 'C'}).image).toEqual({src: 's/media/scene-2.jpg', credit: 'C', mediaType: 'ẢNH'});
    expect(news({kind: 'stat', headline: 'X', value: 12, suffix: '%', label: 'tăng'}).stat).toEqual({value: 12, suffix: '%', label: 'tăng'});
    expect(news({kind: 'text', headline: 'X', badge: 'summary'})).toEqual({badge: {type: 'summary', date: '29/10/2026'}, headline: 'X', body: '', tags: []});
  });

  it('rejects broken motion scenes before rendering', () => {
    expect(validateMotionVisual({kind: 'steps', headline: 'X', items: [{label: 'a'}]})).toEqual(['steps cần 2–5 bước có label']);
    expect(validateMotionVisual({kind: 'video'})).toEqual(['motion.kind không hợp lệ: video']);
    const spec = sampleSpec('motion/paper', ['title', 'steps']);
    spec.scenes[1].motion = {kind: 'stat', headline: 'X', value: 'nhiều', label: 'y'};
    expect(validateAutoSpec({...spec, slug: 'x'}, 'x')).toEqual(['scene 1: stat cần value là số và label']);
  });
});
