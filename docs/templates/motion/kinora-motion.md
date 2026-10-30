# Kinora Motion (`motion/paper`, `motion/night`)

Video giải thích bằng hình động, dựng từ dữ liệu (không sinh code cho từng video).
Hai giao diện dùng chung một bộ cảnh:

| Template | Giao diện |
|---|---|
| `motion/paper` | Nền giấy chấm, chữ viết tay (Patrick Hand), nét vẽ tay bằng rough.js |
| `motion/night` | Nền tối, chữ Be Vietnam Pro, nét vector sạch, điểm nhấn xanh ngọc |

## Pipeline n8n

1. Visual Director chọn một `kind` cho mỗi cảnh và điền dữ liệu (luật trong `n8n/build-motion-agent.mjs`, `MOTION_RULES`).
2. Node **Fetch Media** tìm ảnh cho các cảnh `image` (Wikimedia Commons, rồi Pexels nếu có `PEXELS_API_KEY`), lưu vào `public/<slug>/media/`.
3. Node **Assemble & Validate Spec** gọi `buildScene` (`scripts/ui-motion.mjs`) để chuyển câu trả lời thành `scene.motion`. Thiếu dữ liệu thì cảnh lùi về `title` thay vì làm hỏng lượt chạy.
4. Server kiểm tra lại bằng `validateMotionVisual` trước khi render (`scripts/ui-pipeline.mjs`).
5. `src/spec-video/SpecVideo.tsx` giao spec `motion/*` cho `MotionVideo`.

## Spec

Mỗi cảnh: `{type, startFrame, durationFrames, audioSegment, motion}`. Kiểu dữ liệu đầy đủ ở
`src/spec-video/motion/types.ts`.

| kind | Dữ liệu chính | Người làm |
|---|---|---|
| `title` | headline, highlight, sub, icon (chỉ cảnh mở đầu) | nhóm trưởng |
| `steps` | 2–5 bước {label, detail, icon, cue} | nhóm trưởng |
| `icons` | 2–6 mục {icon, label, cue} | nhóm trưởng |
| `stat` | value, prefix, suffix, label, context | nhóm trưởng |
| `quote` | text, author, highlight | nhóm trưởng |
| `image` | headline, caption, image {src, credit} | nhóm trưởng |
| `ending` | headline, sub, icon | nhóm trưởng |
| `flow` | layout line/cycle, 2–6 khối {label, icon, cue}: khối hiện theo lời đọc, mũi tên tự vẽ, chấm sáng chạy dọc mũi tên | nhóm trưởng |
| `sort` | algorithm bubble/selection/insertion, 4–8 số: các cột so sánh, đổi chỗ thật; bước do `sort-steps.ts` tính, không do AI | nhóm trưởng |
| `chart` | chart bar/line, unit, 2–8 points | nhóm trưởng ([brief](../../motion/chart.md)) |
| `map` | countries [{name, label}], note | Lâm ([brief](../../motion/map.md)) |
| `compare` | left/right {label, items} | nhóm trưởng ([brief](../../motion/compare.md)) |
| `timeline` | 2–6 mốc {when, label, cue} | Khang ([brief](../../motion/timeline.md)) |

`cue` là 1–3 từ nguyên văn trong lời đọc; mục đó hiện lên đúng lúc cụm từ được nói
(`src/spec-video/motion/timing.ts`).

Icon chỉ lấy trong `shared/motion-icons.mjs` (tên icon của lucide-react).

Cảnh giữa video không dùng `title`: luật của Director buộc chọn một cảnh hình động. Nếu dữ liệu
không dùng được (vd không tìm được ảnh), `buildScene` lùi về `steps` khi có items, chỉ khi không có
gì mới lùi về `title`.
