# Cảnh timeline (`timeline`) · Khang

Đọc [README.md](README.md) trước.

## Dữ liệu

```ts
type TimelineVisual = {
  kind: 'timeline';
  headline: string;
  items: {when: string; label: string; cue?: string}[]; // 2–6 mốc
};
```

Mẫu: `SAMPLE_VISUALS.timeline`. Composition: `motion-*-*-timeline`.

## Yêu cầu

- Một đường thời gian vẽ dần; khi tới mỗi mốc thì chấm tròn bật ra, rồi `when` (lớn) và `label` (nhỏ) hiện cạnh chấm.
- Mỗi mốc xuất hiện đúng lúc được nói: dùng `useItemFrames(v.items)` (đã đọc `cue` trong lời đọc), đường chạy tới mốc đó cùng lúc.
- Khung dọc: đường dọc, mốc so le trái/phải; khung ngang: đường ngang, nhãn trên/dưới xen kẽ.
- `motion/paper`: đường và chấm vẽ tay (`SketchLine`, `SketchCircle`); `motion/night`: đường sáng, chấm phát sáng ở mốc hiện tại.
- Mốc đang được nói nổi bật hơn mốc đã qua.

## Tham khảo

- remotion-scenes (MIT) và Remocn (MIT) cho kiểu chuyển động; tự viết bằng `primitives.tsx` là đủ.

## Xong khi

Đạt tiêu chí chung trong README, với 2, 4 và 6 mốc, có và không có `cue`.
