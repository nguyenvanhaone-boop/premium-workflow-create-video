# Kinora Motion (`motion/*`)

Video giải thích bằng hình động, dựng từ dữ liệu (không sinh code cho từng video).
22 giao diện dùng chung một bộ cảnh. Ngoài bảng màu, mỗi giao diện chọn nền chuyển động (`backdrop`), lớp trang trí trên mọi cảnh (`chrome`), font, cách cảnh xuất hiện (`enter`), tốc độ cắt (`cut`) và tiếng chuyển cảnh; khai báo trong `src/spec-video/motion/theme.ts`, vẽ trong `looks.tsx`. Mỗi giao diện thể loại có luật Director riêng (`LOOK_RULES` trong `n8n/build-motion-agent.mjs`), kiểu ảnh vẽ riêng (`IMAGE_STYLES` trong `scripts/ui-media.mjs`) và clip mẫu viết theo đúng lĩnh vực (`look-samples.ts`).

| Template | Giao diện |
|---|---|
| `motion/paper` | Nền giấy chấm, chữ viết tay (Patrick Hand), nét vẽ tay bằng rough.js |
| `motion/night` | Nền tối, chữ Be Vietnam Pro, nét vector sạch, điểm nhấn xanh ngọc |
| `motion/lecture` | Bài giảng dạng slide: nền bảng xanh đậm, nhấn vàng ấm và xanh lơ, nhãn `CHỦ ĐỀ / 03` trên mỗi cảnh, dòng `Theo <tài liệu> · trang N` dưới cảnh |
| `motion/pop` | Giải trí kiểu short: nền tím rực có hai đốm đèn chạy và sọc chéo, nhấn vàng và hồng, phụ đề lớn giữa khung (2–4 từ, từ đang đọc vàng và nảy lên), cắt cảnh nhanh có cú zoom nhẹ |
| `motion/lecture-light` | Bài giảng slide trên trang sáng, nhấn đỏ gạch và xanh dầu (Toán, Lý đọc ban ngày) |
| `motion/magazine` | Giải trí kiểu tạp chí sáng: serif Playfair, hồng rực và xanh ngọc, cột báo và chấm in lưới xoay, thanh chương |
| `motion/cinema` | Nhân sinh tông tối: hạt film, vệt sáng hổ phách, vignette, serif Playfair và Lora, cảnh lắng dần, cắt chậm |
| `motion/cinema-light` | Nhân sinh tông sáng ấm: giấy kem, đất nung và xanh rêu, cùng nhịp film chậm |
| `motion/calm` | An nhiên, chữa lành: xanh lá xô thơm và cát, sương mờ và đốm sáng trôi lên, Cormorant, cắt chậm nhất, không tiếng chuyển cảnh |
| `motion/podcast` | Podcast kể chuyện: nền studio tối, đèn mic cam nhấp nháy, sóng âm vẽ từ `voice.mp3` (`@remotion/media-utils`), đồng hồ thời lượng |
| `motion/finance` | Tài chính kiểu sổ cái: giấy kẻ dòng và cột, mực cobalt, xanh lá cho tăng, sparkline tự vẽ, dải ticker chạy tiêu đề các cảnh |
| `motion/finance-dark` | Chứng khoán, crypto: màn hình giao dịch tối xanh và đỏ, cùng ticker |
| `motion/sports` | Thể thao: sân đêm có đèn pha quét và mặt sân kẻ sọc, Barlow Condensed, bảng tỉ số góc màn hình với đồng hồ chạy, phụ đề lớn, cắt nhanh |
| `motion/travel` | Du lịch kiểu bưu thiếp: viền thư máy bay, tem đục lỗ và dấu bưu điện xoay theo cảnh, đường lộ trình chấm, Fraunces |
| `motion/auto` | Xe cộ: showroom tối, đèn rọi và sàn bóng, vàng champagne, đồng hồ tốc độ chạy theo tiến độ video |
| `motion/estate` | Bất động sản, kiến trúc: đá ấm, màu đồng, Josefin Sans mảnh trên lưới bản vẽ có đường dựng hình |
| `motion/beauty` | Làm đẹp luxury: mận và espresso, vàng champagne và hồng phấn, lụa chuyển động, Cormorant |
| `motion/product` | Bán hàng: góc studio có nắng cửa sổ và kệ, đất nung, Fraunces, cảnh cuối là lời kêu gọi mua |
| `motion/whiteboard` | Bảng trắng vẽ tay: khung nhôm, bút đỏ và xanh, nét rough.js, chữ Patrick Hand |
| `motion/atlas` | Địa lý, chính trị: bàn hải đồ navy, kinh tuyến xoay chậm, la bàn, mực giấy da |
| `motion/versus` | So sánh: khung chia chéo xanh và cam với chữ VS mờ, ưu tiên cảnh `compare` |
| `motion/space` | Bay qua không gian: sao lao về camera, mỗi cảnh bay từ xa tới (`enter: depth`) rồi vụt qua |

Cảnh `stat` tự thu nhỏ số dài (vd `15.000 km`) cho vừa vòng tròn.

### Bài giảng (`motion/lecture`)

- `video.kicker`: chủ đề 1–3 từ, Director ghi ở cảnh đầu (trường `kicker`). Không có thì dùng tiêu đề video.
- `scene.source`: nguồn của cảnh trong tài liệu đính kèm, ví dụ `CG.3 – 2D Graphics · trang 12`. Director chỉ ghi khi ý của cảnh lấy từ tài liệu có đánh dấu trang. PDF đính kèm được đọc theo từng trang (`Trang N:`), PPTX theo từng slide (`Slide N:`).
- Director nhận thêm luật riêng cho bài giảng (`LECTURE_RULES` trong `n8n/build-motion-agent.mjs`) với ví dụ mẫu 7 cảnh lấy từ video Bresenham làm tay: hook → diagram đường thẳng thành pixel → diagram so sánh d₁, d₂ → formula → rule → trace bresenham → ending.
- Các template khác bỏ qua `source` và `kicker`.

### Giải trí (`motion/pop`) và ảnh người thật

- Cảnh `photo`: ảnh tràn màn hình, zoom và lia chậm suốt cảnh (Ken Burns, cảnh chẵn zoom vào, cảnh lẻ zoom ra), chữ lớn trên dải tối ở đáy. Dùng được ở mọi template, Director được dặn ưu tiên ở `motion/pop`.
- `person`: Director ghi tên đầy đủ của người thật mà cảnh nói tới. Ảnh của người đó **chỉ lấy từ ảnh có sẵn** (Wikipedia, Wikimedia Commons, Openverse, trang web tìm qua Google Search), **không bao giờ vẽ bằng AI**. Ảnh chỉ được nhận khi tiêu đề trang, chú thích hoặc tên file có tên người đó (không nhận diện khuôn mặt). Không tìm được thì vẽ minh hoạ không có người.
- Ảnh chân dung tìm được có `image.focus: "top"` để khi cắt khung vẫn giữ phần mặt. Ảnh chân dung đặt trên chữ (khung dọc) dùng thẻ đứng gần 4:5.
- Một người xuất hiện ở nhiều cảnh thì mỗi cảnh một ảnh khác (lần sau tìm trên Commons theo nội dung cảnh, không gọi Gemini). Hết ảnh mới thì vẽ bối cảnh không có người; không vẽ được mới dùng lại ảnh đầu.

## Pipeline n8n

1. Visual Director chọn một `kind` cho mỗi cảnh và điền dữ liệu (luật trong `n8n/build-motion-agent.mjs`, `MOTION_RULES`).
2. Node **Fetch Media** tìm ảnh cho các cảnh `image` (Wikimedia Commons, rồi Pexels nếu có `PEXELS_API_KEY`), lưu vào `public/<slug>/media/`. Cảnh có `person` do **Media Agent** (`scripts/media-agent.mjs`) tự tìm: Gemini gọi các công cụ tìm ảnh, server kiểm tên người trước khi tải.
3. Node **Assemble & Validate Spec** gọi `buildScene` (`scripts/ui-motion.mjs`) để chuyển câu trả lời thành `scene.motion`. Thiếu dữ liệu thì cảnh lùi về `title` thay vì làm hỏng lượt chạy.
4. Server kiểm tra lại bằng `validateMotionVisual` trước khi render (`scripts/ui-pipeline.mjs`).
5. `src/spec-video/SpecVideo.tsx` giao spec `motion/*` cho `MotionVideo`.

## Spec

Mỗi cảnh: `{type, startFrame, durationFrames, audioSegment, source?, motion}`. Kiểu dữ liệu đầy đủ ở
`src/spec-video/motion/types.ts`.

| kind | Dữ liệu chính | Người làm |
|---|---|---|
| `title` | headline, highlight, sub, icon (chỉ cảnh mở đầu) | nhóm trưởng |
| `steps` | 2–5 bước {label, detail, icon, cue} | nhóm trưởng |
| `icons` | 2–6 mục {icon, label, cue} | nhóm trưởng |
| `stat` | value, prefix, suffix, label, context | nhóm trưởng |
| `quote` | text, author, highlight | nhóm trưởng |
| `image` | headline, caption, image {src, credit} | nhóm trưởng |
| `photo` | headline, highlight, caption, person, image {src, credit, focus}: ảnh tràn màn hình, zoom và lia chậm, chữ lớn ở đáy; không có ảnh thì thành thẻ tiêu đề | nhóm trưởng |
| `ending` | headline, sub, icon | nhóm trưởng |
| `flow` | layout line/cycle, 2–6 khối {label, icon, cue}: khối hiện theo lời đọc, mũi tên tự vẽ, chấm sáng chạy dọc mũi tên | nhóm trưởng |
| `sort` | algorithm bubble/selection/insertion, 4–8 số: các cột so sánh, đổi chỗ thật; bước do `sort-steps.ts` tính, không do AI | nhóm trưởng |
| `trace` | algorithm (8 bài: tìm tuyến tính, nhị phân, max, two-sum, đảo mảng, bubble sort, is-subsequence, bresenham), values/target hoặc s/t (bresenham: values [x0, y0, x1, y1], 0 ≤ Δy ≤ Δx ≤ 8, vẽ trên lưới pixel: đường lý tưởng nét đứt, pixel tô dần, hai ô ứng viên và giá trị p ở mỗi bước quyết định): ô mảng có con trỏ trượt, code sáng dòng đang chạy, biến và chú thích; bước do `trace-steps.ts` tính | nhóm trưởng |
| `quiz` | headline (câu hỏi), 2–4 options, answer, explain, cue: đếm ngược 3 giây rồi lộ đáp án đúng lúc lời đọc nói | nhóm trưởng |
| `rank` | rank, total, headline, detail, icon: một mục của danh sách đếm ngược, số lớn đập vào, chấm tiến độ | nhóm trưởng |
| `myth` | myth, truth, verdict false/true/partly, cue: đóng dấu SAI/ĐÚNG, gạch câu sai, hiện sự thật | nhóm trưởng |
| `diagram` | grid {w, h} 1–12 ô (y hướng lên), axes, 2–12 phần tử `point`/`cell`/`text` {at} hoặc `line`/`arrow`/`measure`/`box` {from, to}, `polygon` {points 3–6 đỉnh}, `square` {from, to} (hình vuông dựng trên một cạnh, server tự tính đỉnh, quay ra ngoài đa giác và đổi thành `polygon`; hình vượt lưới thì được dời và thu về tối đa 12 ô), mỗi phần tử có label, tone, cue; note chốt ý. Vẽ hình học từ dữ liệu: đường tự vẽ, pixel tô, đoạn đo khoảng cách. Server thu lưới vừa khít hình (w = x lớn nhất + 1, h = y lớn nhất + 1); nhãn tự né nhau, né ô, điểm và thanh đo | nhóm trưởng |
| `formula` | 1–6 dòng {expr, note, cue}, result {expr, label, cue}: biến đổi công thức từng dòng (dòng đang đọc sáng, dòng sắp tới mờ), kết quả đóng khung. Ký tự Unicode thường (Δx, d₁, ≥), không LaTeX | nhóm trưởng |
| `rule` | subject, 2–3 nhánh {when, then, detail, cue}: quy tắc "nếu… thì…", nhánh đang đọc sáng lên, nhánh khác mờ | nhóm trưởng |
| `chart` | chart bar/line, unit, 2–8 points | nhóm trưởng ([brief](../../motion/chart.md)) |
| `map` | countries [{name, label}], note | Lâm ([brief](../../motion/map.md)) |
| `compare` | left/right {label, items} | nhóm trưởng ([brief](../../motion/compare.md)) |
| `timeline` | 2–6 mốc {when, label, cue} | Khang ([brief](../../motion/timeline.md)) |

Planner chọn **dạng video** (giải thích, đếm ngược, hiểu lầm, câu đố, thuật toán, hướng dẫn, mốc thời gian,
so sánh); Writer viết theo khung của dạng đó và Director dùng cảnh tương ứng. Nguồn và lý do của từng dạng:
[formats.md](formats.md).

`cue` là 1–3 từ nguyên văn trong lời đọc; mục đó hiện lên đúng lúc cụm từ được nói
(`src/spec-video/motion/timing.ts`).

**Ảnh cho mọi cảnh chữ.** Director viết `imagePrompt` (tiếng Anh) cho mọi cảnh trừ sơ đồ, và
`imageSource` là `photo` (địa danh, người, vật có thật) hoặc `illustration`. `scripts/ui-media.mjs` tìm
ảnh thật trên Wikimedia Commons (và Pexels nếu có key) hoặc vẽ bằng Cloudflare Workers AI (Flux) theo
phong cách của template, cái này hỏng thì thử cái kia. Cảnh title, ending, rank, myth, quote, stat, quiz
hiện ảnh bên cạnh chữ (`picture.tsx`: trên chữ ở khung dọc, bên trái ở khung ngang và vuông), ảnh zoom chậm
suốt cảnh. Mỗi video 45 giây có 6–8 cảnh ngắn để hình đổi mỗi 4–7 giây.

Icon chỉ lấy trong `shared/motion-icons.mjs` (tên icon của lucide-react).

Cảnh giữa video không dùng `title`: luật của Director buộc chọn một cảnh hình động. Nếu dữ liệu
không dùng được (vd không tìm được ảnh), `buildScene` lùi về `steps` khi có items, chỉ khi không có
gì mới lùi về `title`.
