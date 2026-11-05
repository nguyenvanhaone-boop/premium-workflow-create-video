/**
 * The Studio's sample clip for each look (ui/looks): five scenes written for
 * the genre the look is made for, so a finance look shows money and a travel
 * look shows a trip. Numbers here are arithmetic or common knowledge, never
 * made-up statistics. Looks without an entry show the shared coffee samples.
 */
import {SAMPLE_VISUALS} from './samples';
import type {MotionTemplateId, MotionVisual} from './types';

const S = SAMPLE_VISUALS;

export const LOOK_SHOWCASE: Partial<Record<MotionTemplateId, MotionVisual[]>> = {
  'motion/paper': [S.title, S.steps, S.icons, S.stat, S.quote, S.ending],
  'motion/night': [S.title, S.steps, S.icons, S.stat, S.quote, S.ending],
  'motion/lecture': [S.title, S.steps, S.trace, S.flow, S.ending],
  'motion/pop': [S.title, S.photo, S.quiz, S.stat, S.ending],
  'motion/lecture-light': [
    {kind: 'title', headline: 'Định lý Pythagoras', highlight: 'Pythagoras', sub: 'Ba hình vuông trên ba cạnh của một tam giác vuông.', icon: 'Target'},
    {kind: 'diagram', headline: 'Tam giác 3-4-5', grid: {w: 9, h: 9}, items: [
      {type: 'polygon', points: [[1, 5], [5, 5], [5, 8]], label: 'tam giác vuông'},
      {type: 'polygon', points: [[1, 5], [5, 5], [5, 1], [1, 1]], label: 'b² = 16'},
      {type: 'polygon', points: [[5, 5], [8, 5], [8, 8], [5, 8]], label: 'a² = 9'},
    ], note: '9 + 16 = 25'},
    {kind: 'formula', headline: 'Từ hình ra công thức', lines: [{expr: 'a² + b² = c²'}, {expr: '3² + 4² = 9 + 16'}], result: {expr: 'c = 5', label: 'Cạnh huyền'}},
    {kind: 'rule', headline: 'Tam giác có vuông không?', subject: 'So a² + b² với c² (c là cạnh dài nhất)', cases: [
      {when: 'a² + b² = c²', then: 'tam giác vuông'}, {when: 'a² + b² > c²', then: 'tam giác nhọn'}, {when: 'a² + b² < c²', then: 'tam giác tù'},
    ]},
    {kind: 'ending', headline: 'Ba hình vuông, một định lý', sub: 'Thử lại với tam giác 5-12-13.', icon: 'CircleCheck'},
  ],
  'motion/magazine': [
    {kind: 'title', headline: 'Đêm nhạc của năm', highlight: 'của năm', sub: 'Mọi thứ bạn cần biết trước giờ mở màn.', icon: 'Music'},
    S.photo,
    {kind: 'rank', headline: 'Bản hit mở màn', rank: 1, total: 5, detail: 'Cả khán đài hát theo từ câu đầu tiên.', icon: 'Music'},
    {kind: 'quote', text: 'Sân khấu là nơi tôi được là chính mình.', highlight: 'là chính mình'},
    {kind: 'ending', headline: 'Hẹn bạn ở hàng ghế đầu', sub: 'Theo dõi để không lỡ tin mới.', icon: 'Star'},
  ],
  'motion/cinema': [
    {kind: 'title', headline: 'Bạn không cần phải vội', highlight: 'không cần phải vội', sub: 'Một câu chuyện về nhịp sống của riêng mình.', icon: 'Moon'},
    {kind: 'quote', text: 'Ai cũng có một múi giờ của riêng mình.', highlight: 'múi giờ của riêng mình'},
    {kind: 'steps', headline: 'Ba điều nên giữ lại', items: [{label: 'Một giấc ngủ đủ', icon: 'Moon'}, {label: 'Một người để gọi', icon: 'Heart'}, {label: 'Một việc làm mỗi ngày', icon: 'Sun'}]},
    {kind: 'myth', myth: 'Thành công phải đến trước tuổi 30', truth: 'Mỗi người đi một con đường với tốc độ khác nhau.', verdict: 'false'},
    {kind: 'ending', headline: 'Đi chậm, nhưng đừng dừng lại', icon: 'Activity'},
  ],
  'motion/cinema-light': [
    {kind: 'title', headline: 'Những điều nhỏ làm nên một ngày', highlight: 'điều nhỏ', sub: 'Buổi sáng chậm lại một chút.', icon: 'Sun'},
    {kind: 'quote', text: 'Hạnh phúc là thói quen, không phải đích đến.', highlight: 'thói quen'},
    {kind: 'icons', headline: 'Một buổi sáng đủ đầy', items: [{icon: 'Coffee', label: 'Ly cà phê'}, {icon: 'BookOpen', label: 'Trang sách'}, {icon: 'Leaf', label: 'Chậu cây'}, {icon: 'Music', label: 'Bản nhạc'}]},
    {kind: 'steps', headline: 'Bắt đầu từ hôm nay', items: [{label: 'Dậy sớm 15 phút', icon: 'Clock'}, {label: 'Viết ra một điều biết ơn', icon: 'BookOpen'}]},
    {kind: 'ending', headline: 'Sống chậm là sống kỹ', icon: 'Heart'},
  ],
  'motion/calm': [
    {kind: 'title', headline: 'Hít thở cùng thiên nhiên', highlight: 'Hít thở', sub: 'Một phút để lòng lắng lại.', icon: 'Leaf'},
    {kind: 'steps', headline: 'Thở bốn nhịp', items: [{label: 'Hít vào 4 giây', icon: 'Cloud'}, {label: 'Giữ 4 giây', icon: 'Clock'}, {label: 'Thở ra 4 giây', icon: 'Cloud'}, {label: 'Nghỉ 4 giây', icon: 'Moon'}]},
    {kind: 'quote', text: 'Bình an không ở đâu xa, nó ở ngay hơi thở này.', highlight: 'ngay hơi thở này'},
    {kind: 'icons', headline: 'Những âm thanh chữa lành', items: [{icon: 'Droplet', label: 'Tiếng mưa'}, {icon: 'Leaf', label: 'Tiếng chim'}, {icon: 'Cloud', label: 'Gió qua lá'}]},
    {kind: 'ending', headline: 'Nhẹ lòng, rồi bước tiếp', icon: 'Sun'},
  ],
  'motion/podcast': [
    {kind: 'title', headline: 'Tập 12: Nỗi sợ thất bại', highlight: 'Nỗi sợ', sub: 'Câu chuyện của những người đã làm lại từ đầu.', icon: 'Music'},
    {kind: 'quote', text: 'Tôi sợ thất bại đến mức không dám bắt đầu.', highlight: 'không dám bắt đầu'},
    {kind: 'steps', headline: 'Điều họ đã làm', items: [{label: 'Gọi tên nỗi sợ', icon: 'MessageCircle'}, {label: 'Làm một bước thật nhỏ', icon: 'Activity'}, {label: 'Kể cho một người bạn', icon: 'Users'}]},
    {kind: 'myth', myth: 'Người thành công không biết sợ', truth: 'Họ vẫn sợ, nhưng vẫn làm.', verdict: 'false'},
    {kind: 'ending', headline: 'Hẹn bạn ở tập sau', sub: 'Gửi câu chuyện của bạn cho chúng tôi.', icon: 'Music'},
  ],
  'motion/finance': [
    {kind: 'title', headline: 'Lãi kép: tiền đẻ ra tiền', highlight: 'Lãi kép', sub: 'Vì sao bắt đầu sớm lại quan trọng đến thế.', icon: 'TrendingUp'},
    {kind: 'chart', headline: '10 triệu, lãi 7% mỗi năm', chart: 'line', unit: 'triệu', points: [{label: 'Năm 0', value: 10}, {label: 'Năm 5', value: 14}, {label: 'Năm 10', value: 19.7}, {label: 'Năm 20', value: 38.7}]},
    {kind: 'stat', headline: 'Sau 10 năm', value: 97, suffix: '%', label: 'tiền tăng thêm', context: '10 × 1,07¹⁰ ≈ 19,7 triệu'},
    {kind: 'compare', headline: 'Gửi tiết kiệm hay để tiền nằm yên?', left: {label: 'Có lãi kép', items: ['Lãi sinh thêm lãi', 'Tăng nhanh dần theo thời gian']}, right: {label: 'Để yên', items: ['Không sinh lời', 'Mất giá theo lạm phát']}},
    {kind: 'ending', headline: 'Thời gian là đồng minh', sub: 'Bắt đầu nhỏ, nhưng bắt đầu sớm.', icon: 'Clock'},
  ],
  'motion/finance-dark': [
    {kind: 'title', headline: 'Đòn bẩy: con dao hai lưỡi', highlight: 'hai lưỡi', sub: 'Lãi nhân lên, lỗ cũng vậy.', icon: 'TrendingUp'},
    {kind: 'chart', headline: 'Giá giảm 10%, vốn mất bao nhiêu?', chart: 'bar', unit: '%', points: [{label: 'x1', value: 10}, {label: 'x2', value: 20}, {label: 'x5', value: 50}, {label: 'x10', value: 100}]},
    {kind: 'stat', headline: 'Đòn bẩy x10', value: 10, suffix: '%', label: 'giá đi ngược là mất trắng', context: '10% × 10 = 100% vốn'},
    {kind: 'myth', myth: 'Đòn bẩy cao thì lãi chắc hơn', truth: 'Đòn bẩy chỉ phóng to kết quả, không làm nó chắc hơn.', verdict: 'false'},
    {kind: 'ending', headline: 'Quản trị rủi ro trước, lợi nhuận sau', icon: 'Shield'},
  ],
  'motion/sports': [
    {kind: 'title', headline: 'Trận cầu nghẹt thở', highlight: 'nghẹt thở', sub: 'Mọi thứ được quyết định ở những phút cuối.', icon: 'Trophy'},
    S.photo,
    {kind: 'stat', headline: 'Một trận bóng đá', value: 90, suffix: ' phút', label: 'chưa tính bù giờ', context: 'Hai hiệp, mỗi hiệp 45 phút'},
    {kind: 'rank', headline: 'Khoảnh khắc đáng nhớ nhất', rank: 1, total: 3, detail: 'Bàn thắng ở phút bù giờ cuối cùng.', icon: 'Zap'},
    {kind: 'ending', headline: 'Bóng lăn còn chưa dừng', sub: 'Theo dõi để xem trận tiếp theo.', icon: 'Flag'},
  ],
  'motion/travel': [
    {kind: 'title', headline: 'Ba ngày ở Hạ Long', highlight: 'Hạ Long', sub: 'Lịch trình gọn cho chuyến đi đầu tiên.', icon: 'MapPin'},
    {kind: 'stat', headline: 'Vịnh Hạ Long có', value: 1969, label: 'hòn đảo lớn nhỏ', context: 'Di sản thiên nhiên thế giới'},
    {kind: 'steps', headline: 'Lịch trình', items: [{label: 'Ngày 1: du thuyền trên vịnh', icon: 'Ship'}, {label: 'Ngày 2: chèo kayak, thăm hang', icon: 'Landmark'}, {label: 'Ngày 3: chợ hải sản', icon: 'Utensils'}]},
    {kind: 'icons', headline: 'Nhớ mang theo', items: [{icon: 'Sun', label: 'Kem chống nắng'}, {icon: 'Camera', label: 'Máy ảnh'}, {icon: 'Briefcase', label: 'Áo khoác mỏng'}, {icon: 'Coins', label: 'Tiền mặt'}]},
    {kind: 'ending', headline: 'Xách ba lô lên và đi', icon: 'Plane'},
  ],
  'motion/auto': [
    {kind: 'title', headline: 'Xe điện có thật sự rẻ hơn?', highlight: 'rẻ hơn', sub: 'Tính đủ chi phí sau 5 năm sử dụng.', icon: 'Car'},
    {kind: 'compare', headline: 'Xe điện hay xe xăng?', left: {label: 'Xe điện', items: ['Chi phí sạc thấp', 'Ít bảo dưỡng', 'Cần chỗ sạc']}, right: {label: 'Xe xăng', items: ['Đổ xăng nhanh', 'Trạm ở khắp nơi', 'Bảo dưỡng định kỳ']}},
    {kind: 'stat', headline: 'Quãng đường mỗi năm', value: 15000, suffix: ' km', label: 'mức đi lại phổ biến', context: 'Dùng để so chi phí nhiên liệu'},
    {kind: 'steps', headline: 'Trước khi mua', items: [{label: 'Kiểm tra chỗ sạc gần nhà', icon: 'Battery'}, {label: 'Lái thử đường quen', icon: 'MapPin'}, {label: 'Hỏi kỹ chính sách pin', icon: 'Battery'}]},
    {kind: 'ending', headline: 'Chọn xe theo cách bạn đi', icon: 'Gauge'},
  ],
  'motion/estate': [
    {kind: 'title', headline: 'Nhà ống 4 mét, sống rộng', highlight: 'sống rộng', sub: 'Ánh sáng và gió là vật liệu rẻ nhất.', icon: 'House'},
    {kind: 'steps', headline: 'Ba nguyên tắc thiết kế', items: [{label: 'Giếng trời giữa nhà', icon: 'Sun'}, {label: 'Cầu thang thoáng', icon: 'Building'}, {label: 'Ít tường ngăn', icon: 'Sun'}]},
    {kind: 'stat', headline: 'Mặt tiền', value: 4, suffix: ' m', label: 'phổ biến ở nhà phố', context: 'Chiều sâu thường gấp 4–5 lần'},
    {kind: 'quote', text: 'Ngôi nhà đẹp nhất là ngôi nhà có ánh sáng đi qua.', highlight: 'ánh sáng đi qua'},
    {kind: 'ending', headline: 'Thiết kế cho cách bạn sống', icon: 'Scale'},
  ],
  'motion/beauty': [
    {kind: 'title', headline: 'Chăm da buổi tối đúng cách', highlight: 'đúng cách', sub: 'Ba bước, không cần mười.', icon: 'Star'},
    {kind: 'steps', headline: 'Thứ tự các bước', items: [{label: 'Làm sạch', detail: 'Tẩy trang rồi rửa mặt', icon: 'Droplet'}, {label: 'Dưỡng', detail: 'Từ lỏng đến đặc', icon: 'Droplet'}, {label: 'Khoá ẩm', detail: 'Kem dưỡng sau cùng', icon: 'Shield'}]},
    {kind: 'myth', myth: 'Da dầu không cần dưỡng ẩm', truth: 'Thiếu ẩm khiến da tiết thêm dầu để bù lại.', verdict: 'false'},
    {kind: 'quote', text: 'Làn da đẹp đến từ sự đều đặn, không phải từ món đắt nhất.', highlight: 'sự đều đặn'},
    {kind: 'ending', headline: 'Đều đặn mỗi tối', sub: 'Da nhạy cảm, hỏi bác sĩ da liễu trước.', icon: 'Moon'},
  ],
  'motion/product': [
    {kind: 'title', headline: 'Bình giữ nhiệt cho cả ngày', highlight: 'cả ngày', sub: 'Nóng buổi sáng, vẫn ấm đến chiều.', icon: 'Coffee'},
    {kind: 'icons', headline: 'Điểm nổi bật', items: [{icon: 'Flame', label: 'Hai lớp chân không'}, {icon: 'Lock', label: 'Nắp chống tràn'}, {icon: 'Hand', label: 'Nhẹ, vừa tay'}, {icon: 'Recycle', label: 'Dùng lại lâu năm'}]},
    {kind: 'steps', headline: 'Dùng thế nào', items: [{label: 'Tráng nước nóng trước', icon: 'Droplet'}, {label: 'Rót đồ uống, đóng chặt nắp', icon: 'Lock'}]},
    {kind: 'stat', headline: 'Dung tích', value: 500, suffix: ' ml', label: 'vừa hai ly cà phê', context: 'Bỏ vừa túi bên ba lô'},
    {kind: 'ending', headline: 'Đặt ngay hôm nay', sub: 'Nhấn vào link để xem giá.', icon: 'ShoppingCart'},
  ],
  'motion/whiteboard': [
    {kind: 'title', headline: 'Internet hoạt động thế nào?', highlight: 'Internet', sub: 'Vẽ ra trong một phút.', icon: 'Globe'},
    {kind: 'flow', headline: 'Một lần mở trang web', layout: 'line', items: [{label: 'Gõ địa chỉ', icon: 'Laptop'}, {label: 'DNS tìm IP', icon: 'Search'}, {label: 'Máy chủ trả trang', icon: 'Server'}, {label: 'Trình duyệt hiển thị', icon: 'Laptop'}]},
    {kind: 'steps', headline: 'Dữ liệu đi thành gói', items: [{label: 'Chia nhỏ thành gói tin', icon: 'Gift'}, {label: 'Mỗi gói tự tìm đường', icon: 'MapPin'}, {label: 'Ghép lại ở máy bạn', icon: 'Settings'}]},
    {kind: 'quiz', headline: 'DNS giống với thứ gì nhất?', options: ['Danh bạ điện thoại', 'Ổ cứng', 'Bàn phím'], answer: 0, explain: 'Nó đổi tên miền thành địa chỉ số.'},
    {kind: 'ending', headline: 'Mỗi cú nhấp là một chuyến đi', icon: 'Globe'},
  ],
  'motion/atlas': [
    {kind: 'title', headline: 'Eo biển nhỏ, ảnh hưởng lớn', highlight: 'ảnh hưởng lớn', sub: 'Vì sao các tuyến hàng hải là chuyện của cả thế giới.', icon: 'Globe'},
    {kind: 'flow', headline: 'Một con tàu đi qua eo biển', layout: 'line', items: [{label: 'Cảng xuất phát', icon: 'Ship'}, {label: 'Eo biển hẹp', icon: 'Ship'}, {label: 'Cảng đích', icon: 'Flag'}]},
    {kind: 'quote', text: 'Ai kiểm soát tuyến đường, người đó có tiếng nói.', highlight: 'tuyến đường'},
    {kind: 'steps', headline: 'Khi tuyến bị tắc', items: [{label: 'Tàu phải đi vòng', icon: 'MapPin'}, {label: 'Cước vận tải tăng', icon: 'TrendingUp'}, {label: 'Giá hàng hoá tăng theo', icon: 'ShoppingCart'}]},
    {kind: 'ending', headline: 'Bản đồ kể chuyện quyền lực', icon: 'MapPin'},
  ],
  'motion/versus': [
    {kind: 'title', headline: 'iOS hay Android?', highlight: 'hay', sub: 'Chọn theo cách bạn dùng, không theo số đông.', icon: 'Smartphone'},
    {kind: 'compare', headline: 'Khác nhau ở đâu?', left: {label: 'iOS', items: ['Đồng bộ thiết bị Apple', 'Cập nhật đều', 'Ít tuỳ biến']}, right: {label: 'Android', items: ['Nhiều mức giá', 'Tuỳ biến sâu', 'Nhiều hãng']}},
    {kind: 'quiz', headline: 'Bạn hay làm gì nhất?', options: ['Chụp ảnh, nhắn tin', 'Tuỳ chỉnh, chơi game', 'Làm việc'], answer: 0, explain: 'Không có đáp án sai, chỉ có lựa chọn hợp hơn.'},
    {kind: 'myth', myth: 'Máy đắt hơn luôn tốt hơn', truth: 'Hợp nhu cầu mới là tốt nhất.', verdict: 'partly'},
    {kind: 'ending', headline: 'Máy tốt nhất là máy bạn hiểu', icon: 'CircleCheck'},
  ],
  'motion/space': [
    {kind: 'title', headline: 'Từ ý tưởng đến sản phẩm', highlight: 'sản phẩm', sub: 'Năm chặng của một startup.', icon: 'Rocket'},
    {kind: 'flow', headline: 'Năm chặng', layout: 'line', items: [{label: 'Ý tưởng', icon: 'Lightbulb'}, {label: 'Thử nghiệm', icon: 'Droplet'}, {label: 'Ra mắt', icon: 'Rocket'}, {label: 'Mở rộng', icon: 'Globe'}]},
    {kind: 'steps', headline: 'Chặng khó nhất', items: [{label: 'Tìm người dùng đầu tiên', icon: 'Users'}, {label: 'Lắng nghe họ', icon: 'Users'}, {label: 'Sửa thật nhanh', icon: 'Wrench'}]},
    {kind: 'quote', text: 'Bắt đầu nhỏ, học nhanh, đi xa.', highlight: 'học nhanh'},
    {kind: 'ending', headline: 'Bước tiếp theo là của bạn', icon: 'Star'},
  ],
};
