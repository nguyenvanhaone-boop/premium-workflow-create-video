# Cảnh so sánh (`compare`) · Duy

Đọc [README.md](README.md) trước.

## Dữ liệu

```ts
type CompareVisual = {
  kind: 'compare';
  headline: string;
  highlight?: string;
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

## Triển khai SCRUM-32

`compare.tsx` dùng `Headline` dùng chung để giữ kiểu chữ và hiệu ứng highlight đồng nhất với các cảnh khác. Các cặp ý vẫn xuất hiện theo thứ tự, đồng thời chiều cao mỗi dòng được tính từ độ dài thực tế và xấp xỉ bề rộng ký tự bằng `0,5 × cỡ chữ`. Vì vậy bố cục không còn dành chỗ cho những dòng không được render.

Ở bố cục hai cột, hai bên dùng cùng chiều cao dòng để các ý tương ứng thẳng hàng. Ở bố cục xếp dọc, mỗi bảng tính chiều cao độc lập theo số ý của chính bảng đó; khoảng cách giữa hai bảng vẫn được giữ an toàn. Kích thước vùng nội dung được truyền trực tiếp từ `SceneFrame`, nên thay đổi caption hoặc thanh tiến trình không làm lặp lại các hằng số chiều cao trong cảnh.

Mẫu xem trước dùng nội dung tiếng Việt có dấu cho các trường hợp một-một, ba-ba, hai-năm, chuỗi dài và không có ý. Chạy `npm run motion:preview`, chọn `motion-paper` hoặc `motion-night`, rồi kiểm tra các composition `9x16`, `16x9` và `1x1` ở các khung 0, 30, 60, 105 và 130.
