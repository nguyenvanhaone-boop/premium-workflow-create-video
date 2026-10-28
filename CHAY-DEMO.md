# Chạy demo Kinora

Hướng dẫn nhanh để chạy demo: nhập một chủ đề và nhận lại video MP4.
Muốn đọc bản đầy đủ thì xem [README.md](README.md) và [docs/CHAY-UI.md](docs/CHAY-UI.md).

## 0. Kiểm tra trước (chỉ làm một lần)

```bash
cd premium-text-to-video
node -v            # cần 22.16 trở lên
ffmpeg -version    # cần có ffmpeg; trên macOS cài bằng: brew install node ffmpeg
```

Nếu chưa cài:

```bash
npm ci
npm run n8n:install
cp .env.example .env     # rồi điền GEMINI_API_KEY và GROQ_API_KEY
npm run n8n:import       # nạp workflow vào n8n
```

> Sau khi chạy `n8n:import`: bật n8n, tắt đi, rồi bật lại một lần nữa thì n8n mới dùng workflow mới.

## 1. Demo nhanh: chỉ xem giao diện và thư viện video (không cần n8n)

```bash
npm run ui
```

Mở **http://127.0.0.1:4174**

| Trang | Nội dung |
|---|---|
| `#/` | Trang giới thiệu |
| `#/library` | Các video đã dựng sẵn trong `videos/` |
| `#/runs` | Lịch sử các lượt chạy |

Lúc này Studio sẽ báo **n8n offline**. Đây là trạng thái bình thường khi chưa bật n8n.

## 2. Demo đầy đủ: tạo video mới từ chủ đề

Mở **2 terminal** trong thư mục `premium-text-to-video`:

```bash
# Terminal 1
npm run n8n:start        # → http://127.0.0.1:5689

# Terminal 2
npm run ui               # → http://127.0.0.1:4174
```

Hoặc chạy nền cả hai bằng một lệnh: `npm run desk:start`, kiểm tra bằng `npm run desk:status`. Cách này mở UI ở cổng **4182**.

**Lần đầu mở n8n** (http://127.0.0.1:5689): tạo tài khoản owner, rồi kiểm tra đã có 2 workflow
*Kinora · Prompt to Video* và *Kinora · Error Handler*, cùng 3 credential
`motionGeminiPalm`, `motionGeminiHeader`, `motionGroqHeader`.

**Các bước demo:**

1. Mở http://127.0.0.1:4174 → bấm **Mở Studio**
2. Nhập chủ đề, ít nhất 20 ký tự. Ví dụ: *"Giải thích thuật toán tìm kiếm nhị phân cho người mới học lập trình"*
3. Chọn khung hình (9:16 / 16:9 / 1:1), độ dài **30 giây** để chạy nhanh, rồi chọn giọng đọc
4. Bấm **Dựng phim**
5. Khi kịch bản hiện ra, bấm **Duyệt & thu giọng** hoặc **Yêu cầu viết lại**
6. Chờ khoảng 1 phút. Video xuất hiện trong **Thư viện**, file nằm ở `videos/<slug>/output/`

Trong lúc chờ, bạn có thể mở n8n để trình chiếu các node đang chạy: Research → Writer → Critic → Duyệt → TTS → Whisper → Director → Render.

## 3. Docker (thay cho mục 0 và 2)

```bash
docker compose up --build
```

UI chạy ở http://127.0.0.1:4174, n8n chạy ở http://127.0.0.1:5689. Xem thêm [docs/DOCKER.md](docs/DOCKER.md).

## 4. Tắt

```bash
npm run n8n:stop         # tắt n8n; tắt UI bằng Ctrl+C
```

## 5. Lỗi hay gặp

| Hiện tượng | Cách xử lý |
|---|---|
| Studio báo **n8n offline** | Chạy `npm run n8n:start` |
| `Port 5689 is already in use` | Chạy `npm run n8n:stop` rồi bật lại |
| `too many requests` / lỗi 429 | Đã hết quota Gemini free. TTS chỉ cho 3 request mỗi phút, nên chờ 1 phút rồi thử lại |
| 403 *Chỉ chấp nhận truy cập local* | Mở bằng `127.0.0.1`, không dùng IP LAN |
| 409 *Đang chạy một tác vụ khác* | Chờ job hiện tại chạy xong |
| Sửa workflow mà không thấy thay đổi | Chạy `npm run n8n:import`, rồi khởi động lại n8n 2 lần |

**Mẹo khi demo trước lớp:** chạy thử một lượt trước buổi demo để chắc chắn còn quota. Nếu bị hết quota ngay lúc demo, hãy chuyển sang **Thư viện** để chiếu các video đã dựng sẵn.
