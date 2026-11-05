import {describe, expect, it} from 'vitest';
import {MOTION_KINDS, MOTION_TEMPLATES, TRACE_ALGORITHMS, buildScene, validateMotionVisual} from './ui-motion.mjs';
import {validateAutoSpec} from './ui-pipeline.mjs';
import {MOTION_TEMPLATES as RENDER_TEMPLATES} from '../src/spec-video/motion/types';
import {SAMPLE_VISUALS, sampleSpec} from '../src/spec-video/motion/samples';
import {TRACE_ALGORITHMS as RENDER_TRACE} from '../src/spec-video/motion/trace-steps';
import {LOOK_SHOWCASE} from '../src/spec-video/motion/look-samples';
import {TEMPLATE_REGISTRY} from '../src/templates/registry';
import {TEMPLATE_LOOKS} from '../ui/api';
import {IMAGE_STYLES} from './ui-media.mjs';
import {existsSync} from 'node:fs';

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

  it('gives every look a registry entry, a Studio swatch, a drawing style, sample clips and valid sample scenes', () => {
    for (const id of MOTION_TEMPLATES) {
      expect(TEMPLATE_REGISTRY.find((t) => t.id === id), id).toBeTruthy();
      expect(TEMPLATE_LOOKS[id]?.group, id).toBeTruthy();
      expect(IMAGE_STYLES[id], id).toBeTruthy();
      const slug = id.split('/')[1];
      for (const file of [`${slug}.webp`, `${slug}.mp4`, `${slug}-16x9.mp4`, `${slug}-1x1.mp4`]) expect(existsSync(new URL(`../ui/looks/${file}`, import.meta.url)), file).toBe(true);
      for (const v of LOOK_SHOWCASE[id] ?? []) expect(validateMotionVisual(v), `${id} ${v.kind}`).toEqual([]);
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

  it('repairs trace inputs so every algorithm has a run to show', () => {
    expect(TRACE_ALGORITHMS).toEqual([...RENDER_TRACE]);
    // Binary search and two pointers need sorted, distinct values; a missing target is picked from the array.
    expect(motion({kind: 'trace', headline: 'Tìm {nhị phân}', algorithm: 'binary-search', values: [9, 3, 3, 7, 1, 12]}))
      .toEqual({kind: 'trace', headline: 'Tìm nhị phân', algorithm: 'binary-search', values: [1, 3, 7, 9, 12], target: 9});
    expect(motion({kind: 'trace', headline: 'X', algorithm: 'two-sum', values: [8, 2, 5, 11], target: 13})).toMatchObject({values: [2, 5, 8, 11], target: 13});
    expect(motion({kind: 'trace', headline: 'X', algorithm: 'bubble-sort', values: [1, 2, 3, 4]}).values).toEqual([4, 3, 2, 1]);
    expect(motion({kind: 'trace', headline: 'X', algorithm: 'is-subsequence', s: 'A-c!', t: 'ahbgdc'})).toEqual({kind: 'trace', headline: 'X', algorithm: 'is-subsequence', s: 'ac', t: 'ahbgdc'});
    expect(motion({kind: 'trace', headline: 'X', algorithm: 'quick-sort', values: [3, 1, 2, 5]}).kind).toBe('title');
    expect(validateMotionVisual({kind: 'trace', headline: 'X', algorithm: 'reverse', values: [1, 2]})).toHaveLength(1);
  });

  it('builds quiz, countdown and myth scenes from the Director answer', () => {
    expect(motion({kind: 'quiz', headline: 'Bao nhiêu {caffeine}?', options: ['10 mg', '95 mg', ''], answer: 1, text: 'Gần một phần tư', cue: 'chín mươi lăm'}))
      .toEqual({kind: 'quiz', headline: 'Bao nhiêu caffeine?', options: ['10 mg', '95 mg'], answer: 1, explain: 'Gần một phần tư', cue: 'chín mươi lăm'});
    expect(motion({kind: 'quiz', headline: 'X', options: ['A', 'B'], answer: 5}).kind).toBe('title');
    expect(motion({kind: 'rank', headline: 'Uống nước sớm', rank: 3, total: 2, text: 'Bù nước', icon: 'Droplet'}))
      .toEqual({kind: 'rank', headline: 'Uống nước sớm', rank: 3, total: 3, detail: 'Bù nước', icon: 'Droplet'});
    expect(motion({kind: 'myth', headline: 'Cà phê làm mất nước', text: 'Không đáng kể', verdict: 'maybe'}))
      .toEqual({kind: 'myth', myth: 'Cà phê làm mất nước', truth: 'Không đáng kể', verdict: 'false'});
    expect(validateMotionVisual({kind: 'quiz', headline: 'X', options: ['A', 'B'], answer: 2})).toHaveLength(1);
    expect(validateMotionVisual({kind: 'rank', headline: 'X', rank: 4, total: 3})).toHaveLength(1);
  });

  it('puts the fetched picture beside word scenes but not diagrams', () => {
    const pic = {src: 'x/media/scene-1.jpg', credit: 'Ảnh minh hoạ tạo bằng AI'};
    expect(motion({kind: 'rank', headline: 'Uống nước', rank: 2, total: 5}, pic).image).toEqual(pic);
    expect(motion({kind: 'myth', myth: 'A', truth: 'B', verdict: 'false'}, pic).image).toEqual(pic);
    expect(buildScene({type: 'hook', startFrame: 0, durationFrames: 90}, {kind: 'title', headline: 'Mở'}, pic, 'motion/paper', '').motion).toMatchObject({kind: 'title', image: pic});
    expect(buildScene({type: 'ending', startFrame: 0, durationFrames: 90}, {kind: 'title', headline: 'Kết'}, pic, 'motion/paper', '').motion).toMatchObject({kind: 'ending', image: pic});
    expect(motion({kind: 'flow', headline: 'X', layout: 'line', items: [{label: 'A'}, {label: 'B'}]}, pic).image).toBeUndefined();
    expect(validateMotionVisual({kind: 'rank', headline: 'X', rank: 1, total: 3, image: {src: 'a.jpg'}})).toEqual(['ảnh cần src và credit']);
  });

  it('gives a body scene with items a picture instead of a bare title', () => {
    expect(motion({kind: 'image', headline: 'Không ảnh', items: [{label: 'A', icon: 'Sun'}, {label: 'B'}]})).toMatchObject({kind: 'steps', items: [{label: 'A', icon: 'Sun'}, {label: 'B'}]});
  });

  it('drops characters the fonts cannot draw', () => {
    expect(motion({kind: 'icons', headline: 'Có trong', items: [{icon: 'Gift', label: 'Sô-cô-لا'}, {icon: 'Coffee', label: 'Cà phê ☕'}]}).items.map((i) => i.label)).toEqual(['Sô-cô-', 'Cà phê']);
  });

  it('builds a diagram from the Director answer, keeping maths symbols and dropping broken elements', () => {
    const d = motion({kind: 'diagram', headline: 'Pixel nào {gần hơn}', text: 'd₁ > d₂ → chọn trên', cue: 'chọn điểm trên', grid: {w: 6.4, h: 40}, axes: true, items: [
      {type: 'line', from: [0, 0.5], to: [6, 2.9], label: 'đường lý tưởng', cue: 'đường lý tưởng'},
      {type: 'cell', at: [3, 1], style: 'outline', tone: 'muted'},
      {type: 'measure', from: [3, 1], to: [3, 1.7], label: 'd₁', tone: 'neon'},
      {type: 'point', at: [30, -9], label: 'xa'},
      {type: 'text', at: [1, 1]},
      {type: 'line', from: [2, 2], to: [2, 2]},
      {type: 'box', from: [1, 1], to: [1, 3]},
      {type: 'circle', at: [1, 1]},
      {type: 'arrow', from: [0, 0], to: ['x', 1]},
    ]});
    // The 12-cell height asked for is fitted down to the drawing, which reaches y = 3.
    expect(d).toEqual({kind: 'diagram', headline: 'Pixel nào gần hơn', grid: {w: 6, h: 4}, axes: true, note: 'd₁ > d₂ → chọn trên', cue: 'chọn điểm trên', items: [
      {type: 'line', from: [0, 0.5], to: [6, 2.9], label: 'đường lý tưởng', cue: 'đường lý tưởng'},
      {type: 'cell', at: [3, 1], style: 'outline', tone: 'muted'},
      {type: 'measure', from: [3, 1], to: [3, 1.7], label: 'd₁'},
      // Points far off the grid are pulled back to just past its edge.
      {type: 'point', at: [6.5, -0.5], label: 'xa'},
    ]});
    expect(validateMotionVisual(d)).toEqual([]);
    expect(motion({kind: 'diagram', headline: 'Một nét', items: [{type: 'point', at: [1, 1]}]})).toMatchObject({kind: 'title'});
    expect(validateMotionVisual({kind: 'diagram', headline: 'X', grid: {w: 4, h: 3}, items: [{type: 'line', from: [0, 0]}]}))
      .toEqual(['diagram cần grid w, h 1–12 và 1–12 phần tử có toạ độ hợp lệ']);
  });

  it('builds a derivation and a branching rule, keeping maths characters', () => {
    expect(motion({kind: 'formula', headline: 'Giữ {dấu}', lines: [{expr: 'pᵢ = Δx(d₁ − d₂)', note: 'Δx > 0', cue: 'không đổi dấu'}, {expr: ''}, {expr: 'm = Δy / Δx'}], result: {expr: 'p₁ = 2Δy − Δx', label: 'Điểm đầu'}}))
      .toEqual({kind: 'formula', headline: 'Giữ dấu', lines: [{expr: 'pᵢ = Δx(d₁ − d₂)', note: 'Δx > 0', cue: 'không đổi dấu'}, {expr: 'm = Δy / Δx'}], result: {expr: 'p₁ = 2Δy − Δx', label: 'Điểm đầu'}});
    expect(motion({kind: 'formula', headline: 'Một dòng', lines: [{expr: 'E = mc²'}], result: {expr: 'E ≈ 9·10¹⁶ J'}}).kind).toBe('formula');
    expect(motion({kind: 'formula', headline: 'Trơ trọi', lines: [{expr: 'E = mc²'}]})).toMatchObject({kind: 'title'});
    expect(motion({kind: 'rule', headline: 'Sai số', subject: 'Xét dấu p', cases: [{when: 'p < 0', then: 'đi ngang', detail: 'p + 2Δy'}, {when: 'ngược lại', then: 'đi chéo'}, {when: 'x', then: ''}, {when: 'thừa', then: 'bỏ'}]}))
      .toEqual({kind: 'rule', headline: 'Sai số', subject: 'Xét dấu p', cases: [{when: 'p < 0', then: 'đi ngang', detail: 'p + 2Δy'}, {when: 'ngược lại', then: 'đi chéo'}]});
    expect(motion({kind: 'rule', headline: 'Một nhánh', cases: [{when: 'a', then: 'b'}]})).toMatchObject({kind: 'title'});
    expect(validateMotionVisual({kind: 'formula', headline: 'X', lines: []})).toEqual(['formula cần 1–6 dòng có expr']);
    expect(validateMotionVisual({kind: 'rule', headline: 'X', cases: [{when: 'a', then: 'b'}]})).toEqual(['rule cần 2–3 nhánh có when và then']);
  });

  it('puts a found photo full-frame, keeping the person and cropping portraits from the top', () => {
    const found = {src: 'clip/media/scene-1.jpg', credit: 'Wikipedia (vi) · Sơn Tùng M-TP', focus: 'top'};
    expect(motion({kind: 'photo', headline: 'Kỷ lục {mới}', text: 'Đêm nhạc cháy vé', person: '  Sơn Tùng M-TP '}, found))
      .toEqual({kind: 'photo', headline: 'Kỷ lục mới', highlight: 'mới', caption: 'Đêm nhạc cháy vé', person: 'Sơn Tùng M-TP', image: found});
    expect(motion({kind: 'photo', headline: 'Vịnh Hạ Long'}, {src: 'a.jpg', credit: 'Commons'}).image).toEqual({src: 'a.jpg', credit: 'Commons'});
    expect(motion({kind: 'photo', headline: 'Không có ảnh', person: 'Ai đó'})).toMatchObject({kind: 'title', headline: 'Không có ảnh'});
    // The opening scene may be a photo too.
    const hook = {type: 'hook', startFrame: 0, durationFrames: 90};
    expect(buildScene(hook, {kind: 'photo', headline: 'Mở màn'}, found, 'motion/pop', '').motion.kind).toBe('photo');
    expect(buildScene(hook, {kind: 'photo', headline: 'Mở màn'}, null, 'motion/pop', '').motion.kind).toBe('title');
  });

  it('turns LaTeX-style maths into Unicode in formulas, rules and diagram labels', () => {
    expect(motion({kind: 'formula', headline: 'P', lines: [{expr: 'p_{i+1} = p_i + 2\\Delta y - 2\\Delta x', note: 'a \\cdot b \\leq c'}, {expr: 'x_{max}^2'}], result: {expr: 'p_1 = 2\\Delta y - \\Delta x'}}))
      .toMatchObject({lines: [{expr: 'pᵢ₊₁ = pᵢ + 2Δy - 2Δx', note: 'a · b ≤ c'}, {expr: 'xₘₐₓ²'}], result: {expr: 'p₁ = 2Δy - Δx'}});
    // Unknown commands and letters without a small form stay as written.
    expect(motion({kind: 'formula', headline: 'P', lines: [{expr: '\\foo + p_{ij}'}, {expr: 'a^b'}]}).lines.map((l) => l.expr)).toEqual(['\\foo + p_{ij}', 'a^b']);
    expect(motion({kind: 'rule', headline: 'R', cases: [{when: 'p_i < 0', then: 'y_{k+1} = y_k'}, {when: 'p_i \\geq 0', then: 'tăng y'}]}).cases[1].when).toBe('pᵢ ≥ 0');
    expect(motion({kind: 'diagram', headline: 'D', items: [{type: 'measure', from: [1, 1], to: [1, 2], label: 'd_1'}, {type: 'point', at: [2, 2], label: 'P_0'}]}).items.map((i) => i.label)).toEqual(['d₁', 'P₀']);
  });

  it('keeps units and signs on a stat but not words or a second number', () => {
    const stat = (prefix, suffix) => motion({kind: 'stat', headline: 'X', value: 3, prefix, suffix, label: 'L'});
    expect(stat('Cạnh', ' và 4')).not.toHaveProperty('prefix');
    expect(stat('Cạnh', ' và 4')).not.toHaveProperty('suffix');
    expect(stat('US$', ' tỷ USD')).toMatchObject({prefix: 'US$', suffix: ' tỷ USD'});
    expect(stat('~', '/10')).toMatchObject({prefix: '~', suffix: '/10'});
  });

  it('repairs a Bresenham line to go right with a slope from 0 to 1', () => {
    const line = (values) => motion({kind: 'trace', headline: 'B', algorithm: 'bresenham', values}).values;
    expect(line([0, 0, 7, 3])).toEqual([0, 0, 7, 3]);
    expect(line([7, 3, 0, 0])).toEqual([0, 0, 7, 3]);
    expect(line([0, 0, 3, 9])).toEqual([0, 0, 3, 3]);
    expect(line([1, 1, 20, 2])).toEqual([1, 1, 9, 2]);
    expect(line([2])).toEqual([0, 0, 7, 3]);
    expect(validateMotionVisual(motion({kind: 'trace', headline: 'B', algorithm: 'bresenham', values: [0, 0, 7, 3]}))).toEqual([]);
  });

  it('fits a diagram grid to what is drawn on it', () => {
    const grid = (items, size = {w: 5, h: 5}) => motion({kind: 'diagram', headline: 'D', grid: size, axes: true, items}).grid;
    // From a production video: three pixels near the origin on a 5×5 grid.
    expect(grid([{type: 'cell', at: [2, 1]}, {type: 'cell', at: [3, 1]}, {type: 'cell', at: [3, 2]}])).toEqual({w: 4, h: 3});
    expect(grid([{type: 'line', from: [0, 0.5], to: [6, 2.9]}, {type: 'cell', at: [3, 2]}], {w: 6, h: 4})).toEqual({w: 6, h: 4});
    expect(grid([{type: 'point', at: [0, 0]}, {type: 'point', at: [0.5, 0.5]}])).toEqual({w: 2, h: 2});
  });

  it('builds squares on the sides of a triangle, facing out, and moves the drawing onto the grid', () => {
    const d = motion({kind: 'diagram', headline: 'Pythagoras', grid: {w: 6, h: 6}, items: [
      {type: 'polygon', points: [[0, 0], [4, 0], [4, 3]], label: 'tam giác'},
      {type: 'square', from: [0, 0], to: [4, 0], label: 'b² = 16'},
      {type: 'square', from: [4, 0], to: [4, 3], label: 'a² = 9'},
      {type: 'square', from: [0, 0], to: [4, 3], label: 'c² = 25'},
    ]});
    const side = (pts) => Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
    const area = (pts) => Math.abs(pts.reduce((s, p, k) => s + p[0] * pts[(k + 1) % pts.length][1] - pts[(k + 1) % pts.length][0] * p[1], 0)) / 2;
    expect(d.items.map((i) => i.type)).toEqual(['polygon', 'polygon', 'polygon', 'polygon']);
    expect(d.items.slice(1).map((i) => area(i.points))).toEqual([16, 9, 25]);
    expect(d.items.slice(1).map((i) => side(i.points))).toEqual([4, 3, 5]);
    // Every corner is on the grid, and no square overlaps the triangle (each lies outside it).
    const all = d.items.flatMap((i) => i.points);
    expect(all.every(([x, y]) => x >= 0 && y >= 0 && x <= d.grid.w && y <= d.grid.h)).toBe(true);
    expect(d.grid).toEqual({w: 10, h: 11});
    const [tri] = d.items;
    const c = [(tri.points[0][0] + tri.points[1][0] + tri.points[2][0]) / 3, (tri.points[0][1] + tri.points[1][1] + tri.points[2][1]) / 3];
    for (const sq of d.items.slice(1)) {
      const m = [sq.points.reduce((s, p) => s + p[0], 0) / 4, sq.points.reduce((s, p) => s + p[1], 0) / 4];
      expect(Math.hypot(m[0] - c[0], m[1] - c[1])).toBeGreaterThan(side(sq.points) / 2);
    }
    expect(validateMotionVisual(d)).toEqual([]);
  });

  it('drops flat or broken polygons and shrinks drawings too big for 12 cells', () => {
    expect(motion({kind: 'diagram', headline: 'D', items: [{type: 'polygon', points: [[0, 0], [1, 1], [2, 2]]}, {type: 'point', at: [1, 1]}]})).toMatchObject({kind: 'title'});
    const big = motion({kind: 'diagram', headline: 'D', items: [{type: 'polygon', points: [[0, 0], [20, 0], [20, 10]]}, {type: 'square', from: [0, 0], to: [20, 0]}]});
    expect(Math.max(...big.items.flatMap((i) => i.points.flat()))).toBeLessThanOrEqual(12);
    expect(big.grid.w).toBeLessThanOrEqual(12);
  });

  it('tidies a credit whose author was written in another script', () => {
    const credit = (c) => motion({kind: 'image', headline: 'x'}, {src: 'a.jpg', credit: c}).image.credit;
    expect(credit('TV10 (티비텐) · CC BY 3.0 · Wikimedia Commons')).toBe('TV10 · CC BY 3.0 · Wikimedia Commons');
    expect(credit('はうはいなん · CC BY-SA 4.0 · Wikimedia Commons')).toBe('CC BY-SA 4.0 · Wikimedia Commons');
    expect(credit('한국')).toBe('Wikimedia Commons');
  });

  it('falls back to a title card when the data is not usable', () => {
    expect(motion({kind: 'steps', headline: 'Chỉ một', items: [{label: 'Một'}]})).toMatchObject({kind: 'title', headline: 'Chỉ một'});
    expect(motion({kind: 'stat', headline: 'Không số', value: null})).toMatchObject({kind: 'title'});
    expect(motion({kind: 'image', headline: 'Không ảnh'})).toMatchObject({kind: 'title'});
    expect(motion({kind: 'nonsense', headline: 'Lạ'})).toMatchObject({kind: 'title'});
  });

  it('keeps the rank card when a countdown ends on its first entry', () => {
    const ending = {type: 'ending', startFrame: 0, durationFrames: 90};
    expect(buildScene(ending, {kind: 'rank', headline: 'Viết ba ưu tiên', rank: 1, total: 5, icon: 'Target'}, null, 'motion/paper', '').motion)
      .toEqual({kind: 'rank', headline: 'Viết ba ưu tiên', rank: 1, total: 5, icon: 'Target'});
    expect(buildScene(ending, {kind: 'flow', headline: 'Kết'}, null, 'motion/paper', '').motion.kind).toBe('ending');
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
