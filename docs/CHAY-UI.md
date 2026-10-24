# Hướng dẫn chạy UI Kinora Studio

Kinora Studio là giao diện web (React + Vite) được phục vụ bởi một Node server duy nhất: `scripts/ui-server.mjs`. Server chạy Vite ở chế độ middleware (không cần `vite dev` riêng) và cung cấp API `/api/*` cho giao diện và cho n8n gọi về.

- **Chỉ xem UI / Thư viện video:** chạy `npm run ui`.
- **Tạo video mới (nút "Dựng phim"):** cần chạy thêm **n8n** của project.

## 1. Yêu cầu

| Thành phần | Phiên bản | Kiểm tra |
|---|---|---|
| Node.js | 22.16+ (khuyến nghị 24) | `node -v` |
| ffmpeg | có trong `PATH` | `ffmpeg -version` |
| API key | Gemini + Groq (gói free) | điền vào `.env` |

Trên macOS: `brew install node ffmpeg`.

## 2. Cài đặt lần đầu

```bash
npm ci
npm run n8n:install                 # chỉ cần nếu muốn tạo video mới
npx playwright install chromium     # tuỳ chọn: xem trước / audit giao diện
cp .env.example .env                # điền GEMINI_API_KEY, GROQ_API_KEY
```

## 3. Chạy chỉ giao diện

```bash
npm run ui                          # → http://127.0.0.1:4174
```

| Đường dẫn | Màn hình |
|---|---|
| `#/` | Trang giới thiệu |
| `#/studio` | Studio — nhập prompt, chọn thiết lập, duyệt kịch bản |
| `#/library` | Thư viện video đã dựng trong `videos/` |
| `#/runs` | Lịch sử các lượt chạy |

Cổng 4174 bận thì server tự chuyển sang 4175, 4176… Muốn cố định: `UI_PORT=4180 npm run ui`. Khi chưa bật n8n, Studio báo **n8n offline** nhưng vẫn xem được Thư viện và Lượt chạy. Server chỉ nhận truy cập qua `127.0.0.1` / `localhost` (mở bằng IP LAN sẽ bị 403).

## 4. Chạy đầy đủ (UI + n8n)

```bash
npm run n8n:stop && npm run n8n:import   # lần đầu hoặc sau khi sửa workflow
npm run n8n:start                        # terminal 1 → http://127.0.0.1:5689
npm run ui                               # terminal 2 → http://127.0.0.1:4174
```

Lần đầu vào n8n: tạo tài khoản owner và 3 credential `motionGeminiPalm`, `motionGeminiHeader`, `motionGroqHeader` (xem bảng trong [CONTRIBUTING.md](../CONTRIBUTING.md)). Sau mỗi lần import, khởi động n8n → tắt → khởi động lại.

Tạo video: **Mở Studio** → nhập chủ đề (≥ 20 ký tự) → chọn thiết lập → **Dựng phim** → **Duyệt & thu giọng** hoặc **Yêu cầu viết lại**. Video nằm ở `videos/<slug>/output/` và hiện trong Thư viện.

Chạy nền cả hai: `npm run desk:start` / `npm run desk:status` (UI ở cổng **4182**; log ở `n8n/data/*.log`).

## 5. Biến môi trường

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `UI_PORT` | `4174` | Cổng UI (đặt thì không tự nhảy cổng) |
| `MOTION_N8N_PORT` | `5689` | Cổng n8n |
| `N8N_WEBHOOK_URL` | `http://127.0.0.1:5689/webhook/motion-agent-generate` | Webhook bắt đầu pipeline |
| `UI_CALLBACK_BASE_URL` | `http://127.0.0.1:<UI_PORT>` | Địa chỉ n8n gọi ngược về UI |

## 6. Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| `Cannot find package 'vite'` | Chạy lại `npm ci` (không dùng `--omit=dev`) |
| Studio báo **n8n offline** | `npm run n8n:start` |
| `Port 5689 is already in use` | `npm run n8n:stop` rồi chạy lại |
| Sửa workflow không thấy thay đổi | Khởi động lại n8n 2 lần sau khi import |
| 403 *Chỉ chấp nhận truy cập local* | Mở đúng `http://127.0.0.1:<port>` |
| `too many requests` / 429 | Hết quota Gemini free hoặc TTS (3 req/phút); chờ rồi thử lại |
| 409 *Đang chạy một tác vụ khác* | Chờ job hiện tại xong |
