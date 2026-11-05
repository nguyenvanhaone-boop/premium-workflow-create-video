# Làm một cảnh Kinora Motion

Tài liệu cho các loại cảnh giao cho thành viên. Mỗi cảnh một file brief:

| Bạn | Cảnh | Brief | File | Trạng thái |
|---|---|---|---|---|
| Thái | Biểu đồ | [chart.md](chart.md) | `chart.tsx` | Đã làm (nhóm trưởng) |
| Lâm | Bản đồ | [map.md](map.md) | `map.tsx`, `map-geo.ts` | Đã làm (nhóm trưởng) |
| Duy | So sánh | [compare.md](compare.md) | `compare.tsx` | Đã làm (nhóm trưởng) |
| Khang | Timeline | [timeline.md](timeline.md) | `timeline.tsx` | Đã làm (nhóm trưởng) |

Cả bốn cảnh đã có bản hình động thật (bản tạm `placeholders.tsx` đã bỏ, ngày 05/11/2026).
Bản đồ dùng `d3-geo` + `topojson-client` (ISC) và dữ liệu `world-atlas` 1:50m (Natural Earth, public domain), nằm sẵn trong bundle, không tải gì lúc render.
`chart.tsx` và `compare.tsx` là ví dụ hoàn chỉnh để tham khảo cách tách file, dùng clip mask, tính bố cục theo khung.

## Kiến trúc trong 1 phút

```
n8n Visual Director ──► scripts/ui-motion.mjs (buildScene) ──► spec.json
                                                                │
src/spec-video/SpecVideo.tsx ──► motion/MotionVideo.tsx ──► Visual(kind) ──► cảnh của bạn
```

- `types.ts`: kiểu dữ liệu của mọi cảnh. **Không đổi tên field** nếu chưa bàn với nhóm trưởng,
  vì workflow n8n và server cũng dùng chúng.
- `theme.ts`: màu, font của 2 giao diện. Luôn lấy màu từ `theme`, không viết mã màu cứng.
- `primitives.tsx`: khối dựng sẵn, hãy dùng lại:
  - `useMotion()` → `{theme, u, wide, inner, scene, words}`. `u` là đơn vị kích thước
    (1 ở khung 1080 px), nhân mọi kích thước với `u`. `wide` = khung ngang. `inner` = bề rộng khả dụng.
  - `useEnter(delay)` → 0→1 kiểu lò xo; `useDraw(delay, duration)` → 0→1 tuyến tính để vẽ nét.
  - `useItemFrames(items)` → khung hình xuất hiện của từng mục, theo `cue` trong lời đọc.
  - `SketchLine`, `SketchRect`, `SketchCircle` → nét **vẽ tay** ở `motion/paper`, **nét sạch** ở `motion/night`, tự vẽ dần theo `progress`.
  - `Headline`, `Highlighted`, `MotionIcon`, `Reveal`.
- `scenes.tsx`: các cảnh mẫu (`StepsScene`, `IconsScene`, `StatScene`…). Đọc chúng trước khi viết.

## Xem trước cảnh của bạn

```bash
npm run motion:preview
```

Remotion Studio mở ra, chọn `motion-paper` hoặc `motion-night` → khung `9x16`, `16x9`, `1x1`
→ composition tên đúng loại cảnh (vd `motion-paper-9x16-chart`). Dữ liệu mẫu ở `samples.ts`,
sửa thoải mái để thử trường hợp dài, ngắn, nhiều mục.

Chụp nhanh một khung hình:

```bash
npx remotion still src/spec-video/motion/preview.tsx motion-night-16x9-chart out.png --frame=120
```

## Tiêu chí chung khi nộp

- Chạy đẹp ở **cả 2 giao diện** và **cả 3 khung** (9:16, 16:9, 1:1); chữ tiếng Việt không tràn.
- Hình **chuyển động** chứ không chỉ hiện ra: vẽ dần, mọc lên, trượt vào… và xong trước ~70% thời lượng cảnh.
- Dùng `theme` và `u`, không mã màu hay pixel cứng.
- Dữ liệu xấu (ít mục, chữ dài, số âm…) không làm vỡ render.
- `npx tsc --noEmit -p tsconfig.json` và `npm test` qua.
- PR theo quy trình nhóm (`docs/QUY-TRINH-VAN-HANH.md`): tiêu đề, mô tả **tiếng Anh**, kèm ảnh chụp 2 giao diện.

## Nguồn mở được phép dùng

Chỉ dùng thư viện, mã hoặc tài nguyên có giấy phép rõ ràng (MIT, ISC, Apache-2.0, CC0…), ghi nguồn
trong mô tả PR. Có thể tham khảo ý tưởng từ kho template của Trạm AI, **không chép** bố cục, màu,
nhân vật hay mã của họ.

| Nguồn | Giấy phép | Dùng cho |
|---|---|---|
| [Remocn](https://github.com/kapishdima/remocn) | MIT | Chuyển cảnh, nền, hiệu ứng chữ |
| [remotion-scenes](https://github.com/lifeprompt-team/remotion-scenes) | MIT | Cảnh dữ liệu, biểu đồ, đồng hồ đo |
| [reactvideoeditor/remotion-templates](https://github.com/reactvideoeditor/remotion-templates) | MIT | Biểu đồ cột, đường, bộ đếm |
| [rough.js](https://github.com/rough-stuff/rough) | MIT | Nét vẽ tay (đã cài, có trong `primitives.tsx`) |
| [d3-geo](https://github.com/d3/d3-geo), [world-atlas](https://github.com/topojson/world-atlas) | ISC | Bản đồ |
| [Lucide](https://lucide.dev) | ISC | Icon (đã cài) |

Remotion không có hướng dẫn chính thức cho mọi hiệu ứng; khi nghi ngờ, đọc
`docs/remotion-best-practices/` trong repo.

## Gợi ý prompt khi vibe-code

> Đọc `docs/motion/README.md` và `docs/motion/<cảnh>.md`, rồi đọc
> `src/spec-video/motion/primitives.tsx` và `scenes.tsx`. Thay component `<Tên>Scene` trong
> `placeholders.tsx` (chuyển sang file riêng `src/spec-video/motion/<cảnh>.tsx` và sửa import
> trong `MotionVideo.tsx`). Dùng `useMotion`, `useEnter`, `useDraw`, `useItemFrames` và các
> `Sketch*`. Không đổi kiểu trong `types.ts`. Kiểm tra bằng `npm run motion:preview` ở cả 2 giao
> diện và 3 khung hình.
