# Cảnh so sánh (`compare`) · Duy

Đọc [README.md](README.md) trước.

## Dữ liệu

```ts
type CompareVisual = {
  kind: 'compare';
  headline: string;
  left: {label: string; items: string[]};   // 1–5 ý
  right: {label: string; items: string[]};
};
```

Mẫu: `SAMPLE_VISUALS.compare`. Composition: `motion-*-*-compare`.

## Yêu cầu

- Hai nửa trượt vào từ hai phía, chữ **VS** (hoặc biểu tượng) bật ra ở giữa.
- Các ý hiện **theo cặp**: ý 1 trái và ý 1 phải cùng lúc, rồi đến cặp tiếp theo. Bên có ít ý hơn để trống, không lệch hàng.
- Khung dọc: hai cột cạnh nhau nếu đủ chỗ, không thì xếp trên/dưới; khung ngang: hai cột.
- `motion/paper`: khung và đường chia vẽ tay; `motion/night`: hai thẻ màu `theme.accent` và `theme.accent2`.
- Tuỳ chọn nâng cao: nhân vật đơn giản đổi biểu cảm theo bên đang được nói. Chỉ dùng hình tự vẽ (SVG) hoặc tài nguyên **CC0**; không dùng nhân vật của Trạm AI.

## Tham khảo

- Remocn (MIT): hiệu ứng trượt, split screen.

## Xong khi

Đạt tiêu chí chung trong README, với 1–1 ý, 3–3 ý và 2–5 ý.

## SCRUM-32 implementation and review

`compare.tsx` keeps both panels on identical row heights and reveal times,
including blank partners in uneven lists. Paper uses seeded sketch outlines;
night uses the two theme accents. Portrait frames stack long copy, while
landscape and square frames retain columns. Font sizes and row heights adapt
to the scene safe area without truncating source items. Layout text budgets
are conservative estimates; rendered font wrapping still needs visual review.

Panel, VS and pair springs are bounded by the scene duration and FPS so all
reveals finish within the first 70%. The shared `useEnter` does not accept a
duration, so this scene uses Remotion's duration-bound spring directly.
The data contract, other scenes and production workflows are unchanged.

Run `npm run motion:preview` and inspect both `motion-paper` and `motion-night`
in `9x16`, `16x9` and `1x1`. The existing `compare` composition is the 3-3 case;
additional `compare-single`, `compare-uneven`, `compare-long` and `compare-empty`
compositions cover the remaining cases. Sample frames 0, 12, 30, 60, 105 and
130 to inspect entrance, VS, paired reveals and the final reading hold.

Example actual frame exports (run from the repository root):

```sh
npx remotion still src/spec-video/motion/preview.tsx motion-paper-9x16-compare compare-paper.png --frame=105
npx remotion still src/spec-video/motion/preview.tsx motion-night-16x9-compare-uneven compare-night.png --frame=105
npx remotion still src/spec-video/motion/preview.tsx motion-night-1x1-compare-long compare-square.png --frame=105
```

Attach inspected frames from both themes to the PR. Geometry/timing unit tests
in `compare-layout.test.ts` do not replace rendered visual checks.
