# Chạy Kinora bằng Docker · Run Kinora with Docker

Một lệnh dựng cả **Kinora Studio**, **n8n** (chế độ queue: main + worker), **Postgres**, **Redis** và **Adminer**, tự import credential và workflow. Không cần cài Node, ffmpeg, n8n hay Postgres trên máy.

One command starts **Kinora Studio**, **n8n** in queue mode (main + worker), **Postgres**, **Redis** and **Adminer**, and imports the credentials and workflows. No local Node, ffmpeg, n8n or Postgres needed.

## Yêu cầu · Requirements

- Docker Desktop (hoặc Docker Engine + Compose v2)
- `.env` có `GEMINI_API_KEY`, `GROQ_API_KEY`, `KINORA_WEBHOOK_SECRET` và `N8N_ENCRYPTION_KEY` (`cp .env.example .env`; tạo khoá bằng `openssl rand -hex 32`). Trên máy chủ đặt thêm 3 mật khẩu database, xem mục *Biến môi trường database + queue* bên dưới
- Khoá AI thêm sau này không cần sửa `.env`: admin vào Studio → **Khoá API** để thêm, sắp thứ tự, tắt hoặc xoá khoá Gemini, Groq, Cloudflare, Pexels. n8n gọi Gemini và Groq qua `http://ui:4174/api/ai/…`; Kinora dùng các khoá đó theo thứ tự, khoá hết lượt tự nghỉ đến giờ reset rồi chuyển sang khoá kế tiếp, khoá trong `.env` dùng sau cùng. Khoá lưu mã hoá trong volume dữ liệu (`n8n/data/kinora-keys.json`, khoá mã hoá lấy từ `KINORA_WEBHOOK_SECRET`). Cùng trang đó có mục **Model viết kịch bản**: chọn OpenAI (cần khoá OpenAI) thì Research, Writer, Critic và Director trả lời bằng model OpenAI qua `/api/ai/gemini` (Kinora dịch yêu cầu hai chiều), lỗi thì tự quay về Gemini; đọc lời (TTS) luôn dùng Gemini.

## Chạy · Run

```bash
docker compose up --build
```

| | Địa chỉ |
|---|---|
| Kinora Studio | http://127.0.0.1:4174 |
| n8n editor | http://127.0.0.1:5689 (tạo tài khoản owner ở lần đầu) |
| Adminer (xem database) | http://127.0.0.1:8089 |

Video dựng xong nằm trong `./videos/` và `./public/` trên máy bạn (được mount vào container).
Lịch sử lượt chạy, tài khoản Studio và log pipeline nằm trong database `kinora`; workflow,
credential và execution của n8n nằm trong database `n8n`; cả hai ở Docker volume
`kinora_postgres-data`. Khoá API thêm trong Studio vẫn ở volume `kinora_kinora-jobs`.

## Các service · Services

8 service, 5 image (`kinora-ui`, `n8nio/n8n:2.40.7`, `kinora-postgres:17`, `redis:7-alpine`, `adminer:4`):

| Service | Image | Vai trò |
|---|---|---|
| `postgres` | `kinora-postgres:17` (build từ `docker/postgres/Dockerfile`: `postgres:17-alpine` + pgvector 0.8.7) | Database `n8n` (user `n8n`) và `kinora` (user `kinora`). Lần đầu chạy, `docker/postgres/init/01-kinora.sh` tạo 2 database, các bảng trong `docker/postgres/kinora-schema.sql`, extension `vector` và bảng `document_chunks` (`docker/postgres/kinora-vector.sql`) |
| `redis` | `redis:7-alpine` | Hàng đợi execution của n8n (Bull) |
| `setup` | `kinora-ui` | Chạy một lần: sinh workflow cho mạng Docker (Error Workflow gọi `http://ui:4174`) và ghi credential từ `.env` (kể cả **Kinora Postgres**) |
| `n8n-import` | `n8nio/n8n` | Chạy một lần, sau khi Postgres sẵn sàng: import credential + workflow vào database `n8n`, rồi xoá file credential tạm |
| `n8n` | `n8nio/n8n` | Instance chính: editor, REST API, **webhook** và resume Wait node (`/webhook-waiting/…`). Cổng 5689 trên máy → 5678 |
| `n8n-worker` | `n8nio/n8n` | `n8n worker`: lấy execution từ Redis và chạy các node |
| `adminer` | `adminer:4` | Giao diện xem database, chỉ mở `127.0.0.1:8089` |
| `ui` | `kinora-ui` | Kinora Studio, nghe `0.0.0.0:4174` trong container, lưu dữ liệu vào Postgres qua `DATABASE_URL` |

```mermaid
flowchart LR
  browser([Trình duyệt / Cloudflare Tunnel]) -->|127.0.0.1:4174| ui
  admin([Admin qua SSH tunnel]) -->|127.0.0.1:5689| n8n
  admin -->|127.0.0.1:8089| adminer
  subgraph docker [mạng Docker kinora_default]
    ui[ui<br/>Kinora Studio]
    n8n[n8n<br/>main: editor + webhook]
    worker[n8n-worker]
    redis[(redis<br/>hàng đợi)]
    pg[(postgres<br/>db kinora + db n8n)]
    adminer[adminer]
    ui -->|webhook, resumeUrl| n8n
    n8n -->|đưa execution vào hàng đợi| redis
    redis --> worker
    worker -->|/api/pipeline/…, /api/ai/…| ui
    ui -->|jobs, users: db kinora| pg
    worker -->|pipeline_events: credential Kinora Postgres| pg
    n8n -->|workflow, execution: db n8n| pg
    adminer --> pg
  end
```

Thứ tự khởi động: `postgres` + `redis` healthy → `setup` → `n8n-import` → `n8n` + `n8n-worker` → `ui`.

**Queue mode và Wait node.** `n8n` nhận mọi webhook (kể cả `$execution.resumeUrl` của bước
duyệt kịch bản, dạng `http://n8n:5678/webhook-waiting/<id>`), lưu execution vào Postgres rồi
đẩy vào Redis; `n8n-worker` chạy tiếp. `WEBHOOK_URL` vẫn là `http://n8n:5678/`, nên `ui` gọi
resume như trước. Chạy tay trong editor cũng do worker chạy
(`OFFLOAD_MANUAL_EXECUTIONS_TO_WORKERS=true`). Main và worker dùng chung volume `n8n-data`.

### Database `kinora`

| Bảng | Nội dung |
|---|---|
| `generation_jobs` | Lượt chạy (giữ 100 lượt mới nhất + mọi lượt đang chạy). Cột `data` là toàn bộ job, không có runner token hay resume URL |
| `users` | Tài khoản Studio (`data` chứa cả mật khẩu đã băm) |
| `app_settings` | Khoá ký cookie đăng nhập, mốc đã chuyển dữ liệu từ JSON |
| `pipeline_events` | Log từng bước do workflow n8n ghi (node Postgres, credential **Kinora Postgres**, id `kinoraPostgres`). Xem qua `GET /api/pipeline-events?job=<id>&limit=100` (quyền `viewer`) |
| `document_chunks` | RAG: các đoạn tài liệu người dùng đính kèm kèm embedding (`vector`), do luồng 15 ghi, luồng 02 tìm; `metadata` có `job_id`, `file`, `indexed_at`. Đoạn cũ hơn 7 ngày bị xoá ở lần nạp sau |

Studio tự chạy `CREATE TABLE IF NOT EXISTS` mỗi lần khởi động, nên database cũ cũng có đủ bảng.
Không có `DATABASE_URL` (ví dụ `npm run ui` không Docker) thì Studio vẫn dùng file JSON trong
`n8n/data/` như trước và `/api/pipeline-events` trả `{"events": []}`.

### Biến môi trường database + queue · Environment

Đặt trong `.env` (xem `.env.example`). Mật khẩu chỉ được đọc ở **lần đầu** volume
`postgres-data` được tạo; đổi về sau phải `ALTER ROLE … PASSWORD …` trong Postgres.

| Biến | Mặc định (chỉ dùng trên máy local) | Dùng cho |
|---|---|---|
| `N8N_ENCRYPTION_KEY` | *bắt buộc, không có mặc định* | n8n main, worker và n8n-import mã hoá credential bằng khoá này; phải giống nhau và giữ nguyên mãi |
| `POSTGRES_PASSWORD` | `postgres-local-only` | User quản trị `postgres` |
| `N8N_DB_PASSWORD` | `n8n-local-only` | User `n8n` (database `n8n`) |
| `KINORA_DB_PASSWORD` | `kinora-local-only` | User `kinora` (database `kinora`): `DATABASE_URL` của `ui` và credential **Kinora Postgres** trong n8n |

Trên máy chủ đặt cả 3 mật khẩu bằng `openssl rand -hex 24` (chỉ chữ và số, vì
`KINORA_DB_PASSWORD` nằm trong URL `postgres://`). Compose tự đặt cho n8n: `DB_TYPE=postgresdb`,
`DB_POSTGRESDB_*`, `EXECUTIONS_MODE=queue`, `QUEUE_BULL_REDIS_HOST=redis`.

### Mở Adminer · Open Adminer

Adminer chỉ nghe `127.0.0.1:8089` trên máy chạy Docker, **không bao giờ mở ra Internet**. Trên
máy chủ, mở bằng SSH tunnel từ laptop:

```bash
ssh -fN -L 8089:127.0.0.1:8089 root@<máy-chủ>
```

Rồi vào http://127.0.0.1:8089: **System** `PostgreSQL`, **Server** `postgres`, **Username**
`kinora`, **Password** = `KINORA_DB_PASSWORD`, **Database** `kinora`. (Database n8n: user `n8n`,
database `n8n`.) Ví dụ xem log một lượt chạy:

```sql
SELECT created_at, workflow, stage, level, message FROM pipeline_events WHERE job_id = '<job id>' ORDER BY created_at;
```

Biến môi trường mà `ui` dùng để chạy trong mạng Docker:

| Biến | Giá trị | Vì sao |
|---|---|---|
| `UI_HOST` | `0.0.0.0` | Mặc định server chỉ nghe `127.0.0.1` |
| `UI_ALLOWED_HOSTS` | `ui:4174` | n8n gọi pipeline API bằng tên service; server mặc định chỉ nhận `127.0.0.1`/`localhost` |
| `UI_CALLBACK_BASE_URL` | `http://ui:4174` | Địa chỉ n8n gọi ngược về |
| `N8N_WEBHOOK_URL` | `http://n8n:5678/webhook/motion-agent-generate` | UI gọi n8n trong mạng Docker |
| `N8N_INTERNAL_URL` | `http://n8n:5678` | Kiểm tra n8n online; link execution trên trình duyệt vẫn dùng cổng 5689 |
| `DATABASE_URL` | `postgres://kinora:<KINORA_DB_PASSWORD>@postgres:5432/kinora` | Lượt chạy và tài khoản lưu trong Postgres thay cho file JSON |

`KINORA_WEBHOOK_SECRET` là chuỗi bí mật dùng chung giữa Studio và n8n. Studio gửi
nó trong header `x-kinora-webhook-secret`; n8n từ chối request thiếu hoặc sai header
trước khi workflow gọi Gemini/Groq. Dùng một giá trị dài, ngẫu nhiên và không commit
file `.env`.

## Cập nhật workflow · Updating the workflow

Sau khi sửa `n8n/build-motion-agent.mjs`:

```bash
docker compose up --build setup n8n-import
docker compose restart n8n n8n-worker     # n8n 2.40 cần khởi động lại sau khi import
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
> đăng nhập. Server chỉ an toàn vì port 4174 (và 5689 của n8n, 8089 của Adminer) chỉ mở trên `127.0.0.1`; ra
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

Tài khoản lưu trong bảng `users` của database `kinora` (chạy Docker) hoặc
`n8n/data/kinora-users.json` (chạy local không có `DATABASE_URL`); tài khoản n8n là riêng.

## Nâng cấp máy chủ đang chạy · Upgrading an existing server

Bản cũ chạy n8n trên SQLite (volume `n8n-data`) và lưu lượt chạy/tài khoản trong file JSON
(volume `kinora-jobs`). Sau khi nâng cấp:

- **Workflow và credential** được `n8n-import` nạp lại từ repo vào Postgres, không mất gì.
- **Lịch sử execution của n8n** (trong SQLite) **không được chuyển**. Execution đang dừng ở bước
  duyệt kịch bản sẽ không resume được, nên nâng cấp lúc không có lượt nào đang chạy.
- **Tài khoản owner của n8n** nằm trong SQLite: vào editor tạo lại ở lần đầu.
- **Lượt chạy và tài khoản Kinora** tự chuyển: lần đầu `ui` chạy với bảng trống, nó đọc
  `n8n/data/motion-desk-jobs.json` và `n8n/data/kinora-users.json` (volume `kinora-jobs` vẫn
  được mount vào `ui`), ghi vào Postgres và in `Đã chuyển N lượt chạy …` / `Đã chuyển N tài khoản …`.
  File JSON được giữ nguyên làm bản sao lưu. Khoá ký cookie cũng được chuyển nên không ai bị
  đăng xuất. Chỉ chuyển một lần: các lần khởi động sau đọc Postgres.
- File `database.sqlite` cũ vẫn nằm trong volume `n8n-data` (không dùng nữa), giữ để quay lại nếu cần.
- Cần thêm khoảng 300–500 MB RAM cho `postgres`, `redis`, `n8n-worker` và `adminer`.
- **pgvector (RAG)**: volume Postgres đã có từ trước không chạy lại script init, nên sau khi
  `docker compose build postgres && docker compose up -d postgres` chạy một lần với user quản trị:
  `docker compose exec -T postgres psql -U postgres -d kinora < docker/postgres/kinora-vector.sql`.
  Chưa chạy thì luồng 15 chỉ ghi cảnh báo và 02 dùng bản rút gọn trong brief.

Các bước (trong thư mục repo trên máy chủ, ví dụ `/opt/kinora`):

```bash
# 0. Không còn lượt nào đang chạy
curl -s http://127.0.0.1:4174/api/health          # "activeJobs":0

# 1. Sao lưu volume dữ liệu và .env
TS=$(date +%Y%m%d-%H%M%S); B=/opt/kinora-backups/$TS; mkdir -p "$B"
for v in kinora-jobs n8n-data; do
  docker run --rm -v kinora_$v:/data:ro -v "$B":/backup alpine tar czf /backup/$v.tgz -C /data .
done
cp .env "$B/env"; chmod 600 "$B"/*

# 2. Lấy khoá mã hoá n8n đang dùng. Volume n8n-data vẫn giữ file config chứa khoá này,
#    và n8n không chạy nếu N8N_ENCRYPTION_KEY khác khoá trong file.
docker compose exec -T n8n cat /home/node/.n8n/config      # {"encryptionKey": "…"}

# 3. Thêm vào .env (thay <khoá> bằng encryptionKey ở bước 2)
cat >> .env <<EOF
N8N_ENCRYPTION_KEY=<khoá>
POSTGRES_PASSWORD=$(openssl rand -hex 24)
N8N_DB_PASSWORD=$(openssl rand -hex 24)
KINORA_DB_PASSWORD=$(openssl rand -hex 24)
EOF
chmod 600 .env

# 4. Lấy code mới, dừng n8n cũ trước (tránh SQLITE_BUSY ở n8n-import) rồi dựng lại
git pull                                          # hoặc fetch bundle + reset như mọi lần deploy
docker compose config -q                          # báo lỗi nếu thiếu biến
docker compose stop n8n
docker compose up -d --build
docker compose ps -a        # setup, n8n-import: Exited (0); postgres, redis: healthy; còn lại: Up

# 5. Kiểm tra
docker compose logs ui | grep -E "Postgres|Đã chuyển"
docker compose logs n8n-worker | tail -n 5
docker compose restart n8n n8n-worker            # n8n 2.40 cần khởi động lại sau khi import
docker compose exec -T n8n n8n list:workflow
```

Sau đó mở n8n editor qua SSH tunnel và tạo lại tài khoản owner.

**Quay lại bản cũ:** `git checkout <sha cũ> && docker compose up -d --build`. Bản cũ dùng lại
SQLite trong `n8n-data` và file JSON trong `kinora-jobs` (không bị sửa), nhưng lượt chạy và
tài khoản tạo sau khi nâng cấp chỉ có trong Postgres.

## Dừng / xoá · Stop / reset

```bash
docker compose down            # dừng, giữ dữ liệu
docker compose down -v         # xoá luôn database (lượt chạy, tài khoản, n8n), hàng đợi và mọi volume
```
