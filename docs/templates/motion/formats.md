# Dạng video · Video formats

Kinora học cách làm video từ những nguồn làm tốt nhất ở từng lĩnh vực. Mỗi lĩnh vực có một **cơ chế**
làm video của họ đáng tin hoặc cuốn hút; tài liệu này ghi lại cơ chế đó, Kinora đã áp dụng tới đâu,
và việc còn lại cho nhóm.

Cơ chế chung của các nguồn tốt:

1. **Một ví dụ cụ thể** thay vì nói chung chung.
2. **Trạng thái do code tính**, không vẽ tay và không để AI đoán (con trỏ, phép so sánh, kết quả mô phỏng).
3. **Một trình phát dùng chung** vẽ mọi trạng thái; mỗi bài chỉ khác dữ liệu.
4. **Lời giảng theo từng bước**, và nhịp hình theo giọng đọc (Kinora tạo giọng trước rồi mới thiết kế hình).

Với nội dung đời sống, giải trí, phần làm nên chất lượng là **khung nhịp cố định** của từng dạng
(đếm ngược, câu đố, hiểu lầm…): AI chỉ điền nội dung, còn nhịp và hiệu ứng đã định sẵn.

## Trong pipeline

`n8n/build-motion-agent.mjs` khai báo `FORMATS`:

- **Planner** chọn `format` (và `demo` cho thuật toán).
- **Writer** viết theo khung của format đó.
- **Director** dùng cảnh tương ứng (luật "Theo DẠNG VIDEO").

| format | Khung lời đọc | Cảnh chính |
|---|---|---|
| `giai-thich` | Câu hỏi → cơ chế → ví dụ → điều nên nhớ | `flow`, `image`, `stat`, `chart` |
| `dem-nguoc` | Nêu N → mỗi mục một cảnh, đếm từ N về 1 → lời khuyên | `rank` |
| `hieu-lam` | "Nhiều người tin…" → đúng/sai → dữ kiện → nên làm gì | `myth` |
| `cau-do` | Hỏi → đọc lựa chọn → "bạn chọn gì?" → đáp án → giải thích | `quiz` |
| `thuat-toan` | Bài toán → ý tưởng → chạy DEMO từng bước → độ phức tạp | `trace`, `sort`, `flow` |
| `huong-dan` | Chuẩn bị → các bước → mẹo | `steps` |
| `moc-thoi-gian` | Mỗi cảnh một mốc | `timeline` |
| `so-sanh` | Từng tiêu chí A/B → khi nào chọn bên nào | `compare` |

## Theo lĩnh vực

| Lĩnh vực | Nguồn | Cơ chế | Ở Kinora |
|---|---|---|---|
| Thuật toán | [AlgoMaster](https://algomaster.io/animations), [VisuAlgo](https://visualgo.net/) | Bộ tính bước cho từng bài kèm trình phát chung; mỗi bước có một câu mô tả (VisuAlgo gọi là e-Lecture) | ✅ `trace` (7 bài), `sort` |
| Toán | [3Blue1Brown](https://www.3blue1brown.com/faq/) (Manim) | Clip dựng bằng code, lời ghép ở khâu dựng; các công cụ cộng đồng tạo giọng trước rồi canh hình | ✅ Thứ tự giọng trước, hình sau; ⏳ cảnh biến đổi công thức, vẽ đồ thị |
| Xác suất, thống kê | [Seeing Theory](https://seeing-theory.brown.edu/) (ĐH Brown, D3) | Tung đồng xu, xúc xắc thật; tần suất hội tụ dần | ⏳ cảnh mô phỏng có seed cố định |
| AI, học máy | [R2D3](http://www.r2d3.us/) | Dữ liệu được chia dần qua từng điều kiện của cây quyết định | ⏳ cảnh chia nhóm điểm dữ liệu |
| Vật lý, hoá, sinh | [PhET](https://phet.colorado.edu/) | Mô phỏng hạt có nút dừng và chạy từng bước; cân bằng phương trình | ⏳ cảnh hạt phản ứng, cảnh cân bằng hệ số |
| Kỹ thuật | [Bartosz Ciechanowski](https://ciechanow.ski/) | Lắp vật thể từ từng bộ phận | ⏳ cảnh lắp ráp |
| Kinh tế, xã hội | [Nicky Case: The Evolution of Trust](https://ncase.me/trust/) | Lý thuyết trò chơi chạy qua nhiều vòng | ⏳ cảnh giả lập nhiều vòng |
| Khoa học phổ thông | [Kurzgesagt](https://kurzgesagt.org/youtube/) | Nghiên cứu sâu, mỗi video có bảng nguồn và chuyên gia kiểm tra; giọng đọc quyết định nhịp hoạt hình | ✅ Planner tra Wikipedia, Critic chấm độ chính xác; ⏳ hiện nguồn cuối video |
| Lịch sử, địa lý | Các kênh bản đồ timelapse | Bản đồ đổi theo năm | ⏳ `map` (Lâm), `timeline` (Khang) |
| Đời sống: đếm ngược | Hướng dẫn Shorts không lộ mặt | "N điều bạn chưa biết", mục mạnh nhất để cuối | ✅ `rank` |
| Đời sống: hiểu lầm | Như trên | "Ai cũng nói X… thực ra" | ✅ `myth` |
| Đời sống: câu đố | Như trên | Người xem dừng lại đoán trước khi lộ đáp án | ✅ `quiz` |
| Ẩm thực, mẹo | [Tasty](https://www.cnbc.com/2017/07/27/why-buzzfeeds-tasty-food-videos-are-so-addictive.html) | Chỉ đưa bước chính, nhịp nhanh, chữ ở từng bước, 30–70 giây | `steps`; ⏳ cảnh công thức (nguyên liệu tự tick, đồng hồ hẹn giờ) |
| Cơ thể sau X phút/ngày | Video giải thích cơ thể | Theo mốc thời gian, cơ quan sáng lên | ⏳ hình người kèm `timeline` |
| "Điều gì xảy ra nếu…" | Zack D. Films (3D bằng Blender, iClone) | Tình huống 3D 20–45 giây | ❌ cần dựng 3D; gần đúng bằng `image` + `flow` |

Kinora chỉ học **cách làm** từ các nguồn trên và tự viết lại từ đầu. Không chép code, hình, chữ hay
template của bất kỳ nguồn nào, kể cả template trả phí của Trạm AI.

## Thêm một dạng hoặc một cảnh mới

1. Nếu cảnh có trạng thái (thuật toán, mô phỏng): viết bộ tính bước thuần TypeScript có test, như
   `trace-steps.ts`. AI chỉ chọn input; code tính kết quả.
2. Viết cảnh trong `src/spec-video/motion/`, khai báo kiểu trong `types.ts`, thêm mẫu vào `samples.ts`.
3. Thêm nhánh vào `buildScene` và `validateMotionVisual` (`scripts/ui-motion.mjs`): sửa input hỏng
   thay vì làm hỏng lượt chạy.
4. Thêm luật và trường dữ liệu cho Director (và một dòng `FORMATS` nếu là dạng video mới) trong
   `n8n/build-motion-agent.mjs`, rồi chạy `node n8n/build-motion-agent.mjs`.
