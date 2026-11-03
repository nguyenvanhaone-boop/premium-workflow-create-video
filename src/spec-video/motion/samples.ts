/**
 * Sample data for every scene kind, used by the preview Studio
 * (npm run motion:preview) and by the tests. When you build a scene kind,
 * tune its sample here so the preview shows realistic content.
 */
import type {MotionTemplateId, MotionVisual} from './types';
import type {MotionSpec} from './MotionVideo';

export const SAMPLE_VISUALS: Record<MotionVisual['kind'], MotionVisual> = {
  title: {kind: 'title', headline: 'Vì sao cà phê làm bạn tỉnh táo?', highlight: 'tỉnh táo', sub: 'Câu trả lời nằm ở một phân tử tên adenosine.', icon: 'Coffee'},
  steps: {kind: 'steps', headline: 'Caffeine chặn cơn buồn ngủ thế nào', items: [
    {label: 'Adenosine tích tụ', detail: 'Não càng làm việc, càng nhiều adenosine', icon: 'Brain'},
    {label: 'Caffeine chiếm chỗ', detail: 'Gắn vào thụ thể thay adenosine', icon: 'Coffee'},
    {label: 'Não vẫn tỉnh', detail: 'Tín hiệu “mệt” không được gửi đi', icon: 'Zap'},
  ]},
  icons: {kind: 'icons', headline: 'Caffeine có trong', items: [
    {icon: 'Coffee', label: 'Cà phê'}, {icon: 'Leaf', label: 'Trà xanh'}, {icon: 'Droplet', label: 'Nước tăng lực'}, {icon: 'Gift', label: 'Sô-cô-la'},
  ]},
  stat: {kind: 'stat', headline: 'Lượng an toàn mỗi ngày', value: 400, suffix: ' mg', label: 'cho người trưởng thành', context: 'Khoảng 4 tách cà phê pha phin'},
  quote: {kind: 'quote', text: 'Caffeine không tạo ra năng lượng, nó chỉ che đi cảm giác mệt.', highlight: 'che đi cảm giác mệt'},
  image: {kind: 'image', headline: 'Hạt cà phê rang', caption: 'Một hạt cà phê chứa khoảng 1–2% caffeine.'},
  photo: {kind: 'photo', headline: 'Đêm nhạc cháy vé sau 5 phút', highlight: 'cháy vé', caption: 'Hơn 40 nghìn khán giả phủ kín sân vận động.', image: {src: 'motion-preview/photo.jpg', credit: 'Shixart1985 · CC BY 2.0 · Wikimedia Commons'}},
  ending: {kind: 'ending', headline: 'Uống đúng lúc, tỉnh đúng cách', sub: 'Tránh cà phê 6 tiếng trước khi ngủ.', icon: 'Moon'},
  flow: {kind: 'flow', headline: 'Từ hạt cà phê đến ly cà phê', layout: 'line', items: [
    {label: 'Thu hoạch quả', icon: 'Leaf'}, {label: 'Phơi và rang', icon: 'Flame'}, {label: 'Xay hạt', icon: 'Settings'}, {label: 'Pha phin', icon: 'Coffee'},
  ]},
  sort: {kind: 'sort', headline: 'Bubble sort đẩy số lớn lên cuối', algorithm: 'bubble', values: [5, 1, 4, 2, 8, 3]},
  trace: {kind: 'trace', headline: 'Tìm kiếm nhị phân chia đôi mỗi lần', algorithm: 'binary-search', values: [2, 5, 8, 12, 16, 23, 38, 56], target: 23},
  quiz: {kind: 'quiz', headline: 'Một tách cà phê phin có bao nhiêu caffeine?', options: ['Khoảng 10 mg', 'Khoảng 95 mg', 'Khoảng 500 mg'], answer: 1, explain: 'Gần bằng một phần tư lượng an toàn mỗi ngày.'},
  rank: {kind: 'rank', headline: 'Uống nước ngay khi thức dậy', rank: 3, total: 5, detail: 'Bù lại lượng nước mất đi sau một đêm ngủ.', icon: 'Droplet'},
  // The Bresenham choice at one column: the ideal line passes between two candidate pixels.
  diagram: {kind: 'diagram', headline: 'Pixel nào gần đường hơn?', grid: {w: 6, h: 4}, axes: true, items: [
    {type: 'line', from: [0, 0.5], to: [6, 2.9], label: 'đường lý tưởng'},
    {type: 'cell', at: [3, 1], style: 'outline', tone: 'muted', label: 'dưới'},
    {type: 'cell', at: [3, 2], style: 'outline', tone: 'muted', label: 'trên'},
    {type: 'point', at: [3, 1.7], tone: 'ink'},
    {type: 'measure', from: [3, 1], to: [3, 1.7], label: 'd₁'},
    {type: 'measure', from: [3, 1.7], to: [3, 2], label: 'd₂', tone: 'accent2'},
    {type: 'cell', at: [3, 2]},
  ], note: 'd₁ > d₂ → chọn pixel trên'},
  // Bresenham's decision variable: from comparing distances to an integer-only start value.
  formula: {kind: 'formula', headline: 'Giữ dấu, bỏ số thực', lines: [
    {expr: 'pᵢ = Δx(d₁ − d₂)', note: 'Δx > 0 nên dấu không đổi'},
    {expr: 'm = Δy / Δx'},
    {expr: 'pᵢ = 2Δy·xᵢ − 2Δx·yᵢ + c', note: 'c là hằng số của đoạn thẳng'},
  ], result: {expr: 'p₁ = 2Δy − Δx', label: 'Khởi tạo ở điểm đầu'}},
  rule: {kind: 'rule', headline: 'Sai số dẫn đường', subject: 'Mỗi bước, x tăng 1 và xét dấu của p', cases: [
    {when: 'p < 0', then: 'đi ngang', detail: 'p mới = p + 2Δy'},
    {when: 'p ≥ 0', then: 'đi chéo, y tăng 1', detail: 'p mới = p + 2(Δy − Δx)'},
  ]},
  myth: {kind: 'myth', myth: 'Uống cà phê làm bạn mất nước', truth: 'Lượng nước trong ly cà phê bù lại phần lớn tác dụng lợi tiểu của caffeine.', verdict: 'false'},
  chart: {kind: 'chart', headline: 'Caffeine trong mỗi ly', chart: 'bar', unit: 'mg', points: [
    {label: 'Espresso', value: 63}, {label: 'Cà phê phin', value: 95}, {label: 'Trà xanh', value: 28}, {label: 'Nước tăng lực', value: 80},
  ]},
  map: {kind: 'map', headline: 'Nơi trồng nhiều cà phê nhất', countries: [
    {name: 'Brazil', label: '#1'}, {name: 'Vietnam', label: '#2'}, {name: 'Colombia', label: '#3'}, {name: 'Indonesia', label: '#4'},
  ], note: 'Theo sản lượng hằng năm'},
  compare: {kind: 'compare', headline: 'Cà phê hay trà?', left: {label: 'Cà phê', items: ['Nhiều caffeine hơn', 'Tỉnh nhanh', 'Dễ mất ngủ']}, right: {label: 'Trà', items: ['Ít caffeine hơn', 'Tỉnh từ từ', 'Có L-theanine giúp thư giãn']}},
  timeline: {kind: 'timeline', headline: 'Hành trình của cà phê', items: [
    {when: 'Thế kỷ 9', label: 'Phát hiện ở Ethiopia'}, {when: '1500s', label: 'Quán cà phê ở Trung Đông'}, {when: '1857', label: 'Người Pháp mang vào Việt Nam'}, {when: 'Nay', label: 'Việt Nam xuất khẩu thứ 2 thế giới'},
  ]},
};

const SECONDS_PER_SCENE = 5;

/** One scene per kind (or only `kinds`), five seconds each, without narration. */
export function sampleSpec(templateId: MotionTemplateId, kinds = Object.keys(SAMPLE_VISUALS) as MotionVisual['kind'][], aspect: '9:16' | '16:9' | '1:1' = '9:16'): MotionSpec {
  const fps = 30;
  const length = SECONDS_PER_SCENE * fps;
  return {
    templateId, slug: 'motion-preview', fps, totalFrames: kinds.length * length,
    output: {aspect, quality: '1080p'},
    video: {title: 'Kinora Motion · bản xem trước', date: '29/10/2026', kicker: 'Kinora', bgMusic: null, sfx: false, voice: false, captions: false},
    // `source` only shows in the lecture look.
    scenes: kinds.map((kind, i) => ({type: i === 0 ? 'hook' : i === kinds.length - 1 ? 'ending' : 'body', startFrame: i * length, durationFrames: length, source: `Tài liệu mẫu · trang ${i + 1}`, motion: SAMPLE_VISUALS[kind]})),
  };
}
