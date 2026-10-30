import type {CompareVisual} from './types';

/** Additional fixtures for visual QA; the default 3-3 sample stays unchanged. */
export const COMPARE_SAMPLES: Record<string, CompareVisual> = {
  single: {kind: 'compare', headline: 'Chọn nhịp sống phù hợp',
    left: {label: 'Cà phê', items: ['Tỉnh táo nhanh']}, right: {label: 'Trà', items: ['Khởi đầu nhẹ nhàng']}},
  uneven: {kind: 'compare', headline: 'Hai cách bắt đầu ngày mới',
    left: {label: 'Cà phê', items: ['Nhiều caffeine hơn', 'Pha chế nhanh']},
    right: {label: 'Trà', items: ['Ít caffeine hơn', 'Nghi thức chậm rãi', 'Nhiều hương vị', 'Uống nóng hoặc lạnh', 'Vị thanh nhẹ']}},
  long: {kind: 'compare', headline: 'So sánh kỹ trước khi chọn thức uống mỗi ngày',
    left: {label: 'Một ly cà phê đậm vị buổi sáng', items: [
      'Thức uống đậm hơn giúp bạn tỉnh táo vào đầu ngày',
      'Hãy cân nhắc khẩu phần và độ nhạy caffeine của bạn',
    ]},
    right: {label: 'Một tách trà được pha vừa độ', items: [
      'Lựa chọn nhẹ nhàng với nhiều loại trà và cách pha',
      'Dành thời gian chọn hương vị hợp với thói quen của bạn',
      'Điều chỉnh thời gian ủ để kiểm soát độ đậm của trà',
      'Thử uống không đường để cảm nhận vị tự nhiên',
      'Lượng caffeine thay đổi tùy từng loại trà',
    ]}},
  empty: {kind: 'compare', headline: 'Chờ thông tin để so sánh', left: {label: 'Lựa chọn A', items: []}, right: {label: 'Lựa chọn B', items: []}},
};
