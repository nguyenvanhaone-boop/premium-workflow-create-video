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
