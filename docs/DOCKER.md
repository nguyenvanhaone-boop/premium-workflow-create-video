# Chạy Kinora bằng Docker · Run Kinora with Docker

Một lệnh dựng cả **Kinora Studio** và **n8n**, tự import 3 credential và 2 workflow. Không cần cài Node, ffmpeg hay n8n trên máy.

One command starts **Kinora Studio** and **n8n**, and imports the three credentials and both workflows. No local Node, ffmpeg or n8n needed.

## Yêu cầu · Requirements

- Docker Desktop (hoặc Docker Engine + Compose v2)
- `.env` có `GEMINI_API_KEY` và `GROQ_API_KEY` (`cp .env.example .env`)

## Chạy · Run

```bash
docker compose up --build
```

| | Địa chỉ |
|---|---|
| Kinora Studio | http://127.0.0.1:4174 |
| n8n editor | http://127.0.0.1:5689 (tạo tài khoản owner ở lần đầu) |

Video dựng xong nằm trong `./videos/` và `./public/` trên máy bạn (được mount vào container). Lịch sử lượt chạy và dữ liệu n8n nằm trong Docker volume `kinora_kinora-jobs` và `kinora_n8n-data`.

## Các service · Services

| Service | Vai trò |
|---|---|
| `setup` | Chạy một lần: sinh workflow cho mạng Docker (Error Workflow gọi `http://ui:4174`) và ghi credential từ `.env` |
| `n8n-import` | Chạy một lần: import credential + workflow vào n8n, rồi xoá file credential tạm |
| `n8n` | `n8nio/n8n:2.40.7`, cổng 5689 trên máy → 5678 trong container |
| `ui` | Kinora Studio, nghe `0.0.0.0:4174` trong container |

Biến môi trường mà `ui` dùng để chạy trong mạng Docker:

| Biến | Giá trị | Vì sao |
|---|---|---|
| `UI_HOST` | `0.0.0.0` | Mặc định server chỉ nghe `127.0.0.1` |
| `UI_ALLOWED_HOSTS` | `ui:4174` | n8n gọi pipeline API bằng tên service; server mặc định chỉ nhận `127.0.0.1`/`localhost` |
| `UI_CALLBACK_BASE_URL` | `http://ui:4174` | Địa chỉ n8n gọi ngược về |
| `N8N_WEBHOOK_URL` | `http://n8n:5678/webhook/motion-agent-generate` | UI gọi n8n trong mạng Docker |
| `N8N_INTERNAL_URL` | `http://n8n:5678` | Kiểm tra n8n online; link execution trên trình duyệt vẫn dùng cổng 5689 |

## Cập nhật workflow · Updating the workflow

Sau khi sửa `n8n/build-motion-agent.mjs`:

```bash
docker compose up --build setup n8n-import
docker compose restart n8n     # n8n 2.40 cần khởi động lại sau khi import
```

## Dừng / xoá · Stop / reset

```bash
docker compose down            # dừng, giữ dữ liệu
docker compose down -v         # xoá luôn lịch sử lượt chạy, tài khoản và dữ liệu n8n
```
