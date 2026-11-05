# Chạy Kinora bằng Docker · Run Kinora with Docker

Một lệnh dựng cả **Kinora Studio** và **n8n**, tự import 4 credential và 2 workflow. Không cần cài Node, ffmpeg hay n8n trên máy.

One command starts **Kinora Studio** and **n8n**, and imports the four credentials and both workflows. No local Node, ffmpeg or n8n needed.

## Yêu cầu · Requirements

- Docker Desktop (hoặc Docker Engine + Compose v2)
- `.env` có `GEMINI_API_KEY`, `GROQ_API_KEY` và `KINORA_WEBHOOK_SECRET` (`cp .env.example .env`)
- Khoá AI thêm sau này không cần sửa `.env`: admin vào Studio → **Khoá API** để thêm, sắp thứ tự, tắt hoặc xoá khoá Gemini, Groq, Cloudflare, Pexels. n8n gọi Gemini và Groq qua `http://ui:4174/api/ai/…`; Kinora dùng các khoá đó theo thứ tự, khoá hết lượt tự nghỉ đến giờ reset rồi chuyển sang khoá kế tiếp, khoá trong `.env` dùng sau cùng. Khoá lưu mã hoá trong volume dữ liệu (`n8n/data/kinora-keys.json`, khoá mã hoá lấy từ `KINORA_WEBHOOK_SECRET`). Cùng trang đó có mục **Model viết kịch bản**: chọn OpenAI (cần khoá OpenAI) thì Research, Writer, Critic và Director trả lời bằng model OpenAI qua `/api/ai/gemini` (Kinora dịch yêu cầu hai chiều), lỗi thì tự quay về Gemini; đọc lời (TTS) luôn dùng Gemini.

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
| `setup` | Chạy một lần: sinh workflow cho mạng Docker (Error Workflow gọi `http://ui:4174`) và ghi 4 credential từ `.env` |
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

`KINORA_WEBHOOK_SECRET` là chuỗi bí mật dùng chung giữa Studio và n8n. Studio gửi
nó trong header `x-kinora-webhook-secret`; n8n từ chối request thiếu hoặc sai header
trước khi workflow gọi Gemini/Groq. Dùng một giá trị dài, ngẫu nhiên và không commit
file `.env`.

## Cập nhật workflow · Updating the workflow

Sau khi sửa `n8n/build-motion-agent.mjs`:

```bash
docker compose up --build setup n8n-import
docker compose restart n8n     # n8n 2.40 cần khởi động lại sau khi import
```

## Đưa lên domain · Public domain

Studio không bao giờ mở port ra ngoài (`127.0.0.1:4174`). Muốn dùng qua domain, đặt một
reverse proxy HTTPS phía trước (ví dụ Cloudflare Tunnel trỏ tới `http://127.0.0.1:4174`) và
khai báo domain trong `docker-compose.override.yml` (file riêng của máy chủ, không commit):

```yaml
services:
  ui:
    environment:
      UI_PUBLIC_HOSTS: kinora.example.com      # mọi API trên domain này cần đăng nhập
      N8N_PUBLIC_URL: https://n8n.example.com  # link "Workflow" trên thanh trên cùng
  n8n:
    environment:
      N8N_EDITOR_BASE_URL: https://n8n.example.com
      N8N_PROXY_HOPS: "1"
```

Truy cập qua `127.0.0.1` (SSH tunnel) và từ mạng Docker (`ui:4174`, n8n gọi ngược về) vẫn
được tin cậy và không cần đăng nhập.

> ⚠️ **Không bao giờ đổi port thành `0.0.0.0:4174` hay `4174:4174`.** Mọi request có header
> `Host` không nằm trong `UI_PUBLIC_HOSTS` đều được coi là local và có quyền Admin không cần
> đăng nhập. Server chỉ an toàn vì port 4174 (và 5689 của n8n) chỉ mở trên `127.0.0.1`; ra
> Internet phải đi qua reverse proxy với domain đã khai báo.
>
> **Never publish port 4174 on `0.0.0.0`.** Requests whose `Host` is not a public host are trusted
> as local admin; that is only safe because the port is bound to loopback.

### Bảo mật máy chủ · Server hardening

Trên VPS chỉ nên mở SSH ra ngoài, và chỉ cho đăng nhập bằng key:

```bash
printf 'PasswordAuthentication no\nPermitRootLogin prohibit-password\n' > /etc/ssh/sshd_config.d/99-hardening.conf
sshd -t && systemctl reload ssh          # giữ phiên cũ mở cho tới khi đăng nhập lại được
apt-get install -y fail2ban && systemctl enable --now fail2ban
chmod 600 .env                           # cả các bản sao lưu .env
```

### Tài khoản · Accounts

| Vai trò | Quyền |
|---|---|
| Admin | Mọi thứ, quản lý thành viên ở trang **Thành viên** |
| Biên tập (`editor`) | Tạo video, duyệt kịch bản, chạy tiếp lượt lỗi |
| Xem (`viewer`) | Xem thư viện, lượt chạy, tải video |

Tạo admin đầu tiên: mở `http://127.0.0.1:4174/#/team` qua SSH tunnel, hoặc chạy

```bash
docker compose exec ui node scripts/ui-users.mjs add <tên> --role admin
docker compose exec ui node scripts/ui-users.mjs passwd <tên>   # quên mật khẩu
```

Tài khoản lưu trong volume `kinora-jobs` (`n8n/data/kinora-users.json`); tài khoản n8n là riêng.

## Dừng / xoá · Stop / reset

```bash
docker compose down            # dừng, giữ dữ liệu
docker compose down -v         # xoá luôn lịch sử lượt chạy, tài khoản và dữ liệu n8n
```
