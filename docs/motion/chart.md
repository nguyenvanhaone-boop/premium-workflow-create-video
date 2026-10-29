# Cảnh biểu đồ (`chart`) · Thái

Đọc [README.md](README.md) trước.

## Dữ liệu

```ts
type ChartVisual = {
  kind: 'chart';
  headline: string;
  chart: 'bar' | 'line';
  unit?: string;                              // "mg", "%", "tỷ USD"
  points: {label: string; value: number}[];   // 2–8 điểm
};
```

Mẫu: `SAMPLE_VISUALS.chart` trong `samples.ts`. Composition xem trước: `motion-*-*-chart`.

## Yêu cầu

- `bar`: cột mọc lên lần lượt; số trên đỉnh cột đếm từ 0 lên giá trị. Cột lớn nhất được nhấn bằng `theme.accent`, các cột khác nhạt hơn.
- `line`: trục, rồi đường vẽ dần từ trái sang phải; từng điểm nảy lên khi đường đi qua, nhãn giá trị hiện cạnh điểm.
- Khung dọc: cột có thể nằm ngang (thanh ngang) nếu nhãn dài; khung ngang: cột đứng.
- `motion/paper`: trục, cột và đường dùng `SketchLine`/`SketchRect` (nét vẽ tay, cột tô gạch chéo `fill`). `motion/night`: nét sạch, cột bo góc, có thể thêm lưới mờ `theme.line`.
- Số âm hoặc tất cả bằng 0 không làm vỡ hình (trục 0 nằm đúng chỗ).
- Nhãn dài thì xuống dòng hoặc rút gọn, không đè lên nhau.

## Tham khảo

- reactvideoeditor/remotion-templates (MIT): thư mục chart (bar, line, stat counter).
- remotion-scenes (MIT): nhóm DataAnimations.

## Xong khi

Đạt tiêu chí chung trong README, cả `bar` lẫn `line`, với 2, 5 và 8 điểm.
