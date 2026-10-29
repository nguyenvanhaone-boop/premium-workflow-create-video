# Cảnh bản đồ (`map`) · Lâm

Đọc [README.md](README.md) trước.

## Dữ liệu

```ts
type MapVisual = {
  kind: 'map';
  headline: string;
  countries: {name: string; label?: string}[]; // tên tiếng Anh: "Vietnam", "Brazil"; 1–8 nước
  note?: string;
};
```

Mẫu: `SAMPLE_VISUALS.map`. Composition: `motion-*-*-map`.

## Yêu cầu

- Bản đồ thế giới vẽ bằng **d3-geo** + dữ liệu **world-atlas** (cả hai giấy phép ISC). Cần cài thêm:
  `npm install --save-exact d3-geo@3.1.1 topojson-client@3.1.0 world-atlas@2.0.2` và
  `npm install --save-dev --save-exact @types/d3-geo@3.1.0 @types/topojson-client@3.1.5`.
- Đường biên vẽ dần (`motion/paper`: tô gạch chéo hoặc nét run run; `motion/night`: viền sáng mảnh).
- Các nước trong `countries` sáng lên **lần lượt** bằng `theme.accent`, kèm ghim và `label`.
- Camera tự zoom vừa khung chứa các nước được nhắc (tính bounding box bằng `geoPath().bounds`), không zoom quá sát khi chỉ có 1 nước nhỏ.
- Ghép tên nước không phân biệt hoa thường; tên không tìm thấy thì bỏ qua, không làm vỡ render.
- Dùng file 110m hoặc 50m để render nhanh; nạp JSON trong bundle (import), không tải qua mạng lúc render.

## Tham khảo

- d3-geo: `geoMercator`/`geoNaturalEarth1`, `geoPath`, `fitExtent`.
- Remotion maps skill (remotion-dev) cho cách animate theo frame.

## Lưu ý bảo mật (phần việc SCRUM-8 của Lâm)

Không thêm request mạng mới lúc render. Nếu sau này lấy dữ liệu bản đồ từ ngoài, đi qua server và giới hạn tên miền như `scripts/ui-media.mjs`.

## Xong khi

Đạt tiêu chí chung trong README, với 1 nước, 4 nước ở các châu lục khác nhau, và 1 tên sai.
