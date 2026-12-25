# Cài Kinora từ con số 0 trên Windows & macOS (hướng dẫn cho Codex)

File này viết cho **Codex (OpenAI)** đọc và tự làm theo, để cài project cho thành viên mới trên máy **chưa có gì**.
Nó gồm mọi thứ cả nhóm dùng chung: **Git/GitHub**, **Node + ffmpeg**, **n8n**, **chạy demo**, **Jira**, quy trình **PR**.

> **Thành viên chỉ cần làm:** cài Codex, mở Codex rồi gõ
> `Đọc README-SETUP.md và cài project Kinora cho tôi từ đầu.`
> (Nếu chưa clone repo: dán nội dung file này vào Codex, hoặc gửi link
> `https://github.com/nguyenvanhaone-boop/premium-workflow-create-video/blob/main/README-SETUP.md`.)

---

## 0. Thành viên chuẩn bị trước (Codex không tự làm được)

| # | Việc | Ở đâu |
|---|---|---|
| 1 | Tài khoản GitHub đã được **mời làm collaborator** repo và đã bấm **Accept** | Nhắn trưởng nhóm `nguyenvanhaone-boop` |
| 2 | Đã nhận lời mời **Jira** và đăng nhập được | `<JIRA_URL>` (trưởng nhóm điền ở mục 9) |
| 3 | **Gemini API key** (miễn phí) | https://aistudio.google.com/app/apikey |
| 4 | **Groq API key** (miễn phí) | https://console.groq.com/keys |
| 5 | Quyền admin trên máy (cài phần mềm, Windows cần khởi động lại 1 lần) | — |
| 6 | Còn trống tối thiểu **5 GB** ổ đĩa | — |

**Mỗi người dùng key của riêng mình.** Không gửi key qua chat nhóm, không commit key.

---

## 1. Quy tắc cho Codex (đọc trước khi chạy lệnh)

1. **Tự nhận diện hệ điều hành**, không hỏi người dùng: macOS → mục 3A; Windows → mục 3B.
2. **Kiểm tra trước, cài sau.** Công cụ nào đã có đúng phiên bản thì bỏ qua. Chạy lại file này nhiều lần phải an toàn (idempotent).
3. Lệnh cần quyền hệ thống (`brew`, `winget`, `sudo apt`, `wsl --install`) → xin phê duyệt cho **đúng lệnh đó**, rồi **tự chạy tiếp**, không dừng chờ người dùng gõ "tiếp tục".
4. **Không bao giờ in, log, commit API key.** Khi cần key, hỏi người dùng và ghi thẳng vào `.env`.
5. **Không** sửa `README.md`, `AGENTS.md`, code hay workflow trong lúc cài. Đây là cài đặt, không phải sửa project.
6. **Không** commit `.env`, `n8n/data/`, `videos/*`, `*.mp4`, `public/<slug>/` (đã có trong `.gitignore`).
7. Chỉ dừng lại khi gặp việc **bắt buộc con người làm**: nhập mật khẩu admin, khởi động lại máy, đăng nhập GitHub trên trình duyệt, nhập API key, tạo tài khoản owner n8n. Khi dừng, ghi rõ: đã xong bước nào, bước tiếp theo là gì, lệnh đầu tiên để chạy tiếp.
8. Kết thúc bằng **báo cáo theo mẫu ở mục 13**.

---

## 2. Tech dùng chung của nhóm

| Thành phần | Phiên bản | Ghi chú |
|---|---|---|
| Git + GitHub CLI (`gh`) | mới nhất | Repo: `nguyenvanhaone-boop/premium-workflow-create-video`, nhánh chính `main` |
| Node.js | **24 LTS** (chấp nhận 22.16+) | n8n 2.40 cần ≥ 22.16. **Không dùng Node 25/26.** |
| npm | đi kèm Node | Luôn dùng `npm ci` (theo `package-lock.json`) |
| ffmpeg | có trong `PATH` | Chuyển audio PCM/WAV → MP3 |
| n8n | **2.40.7**, cài trong project (`n8n/`) | Không cài n8n global. Dữ liệu ở `n8n/data/` (mỗi máy một bản riêng) |
| Remotion | 4.0.451 | Dựng video, tự tải headless Chrome lần render đầu |
| Playwright Chromium | theo `package.json` | Xem trước và `npm run audit:ui` |
| AI | Gemini (agent + TTS), Groq Whisper (STT) | Key trong `.env` + 4 credential trong n8n |
| Docker Desktop | tuỳ chọn | Cách chạy thay thế, xem mục 11 |
| Jira | — | Quản lý task, xem mục 9 |

**Cổng (port) cố định:**

| Dịch vụ | URL |
|---|---|
| Kinora Studio (UI + API) | http://127.0.0.1:4174 |
| n8n editor + webhook | http://127.0.0.1:5689 |
| n8n task runner (nội bộ) | 5690 |

> Luôn chạy UI ở **4174**. Error Workflow của n8n được build với địa chỉ `http://127.0.0.1:4174`; chạy UI ở cổng khác thì báo lỗi job sẽ không về dashboard.

---

## 3A. macOS (Intel & Apple Silicon)

```bash
# 1. Command Line Tools (có git). Nếu đã cài thì bỏ qua.
xcode-select -p >/dev/null 2>&1 || xcode-select --install   # người dùng bấm Install, chờ xong rồi chạy tiếp

# 2. Homebrew
command -v brew >/dev/null || /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
# Apple Silicon: nạp brew vào shell hiện tại
[ -x /opt/homebrew/bin/brew ] && eval "$(/opt/homebrew/bin/brew shellenv)"

# 3. Công cụ
brew install git gh ffmpeg node@24
brew link --overwrite --force node@24

# 4. Kiểm tra
node -v      # v24.x (hoặc v22.16+)
npm -v
git --version
ffmpeg -version | head -1
command -v lsof && echo "lsof ok"   # macOS có sẵn
```

Nếu `node -v` vẫn ra bản 25/26: `brew unlink node; brew link --overwrite --force node@24`, mở terminal mới rồi kiểm tra lại.

Xong → sang **mục 4**.

---

## 3B. Windows 10/11 — dùng WSL2 (Ubuntu)

Script n8n của project (`scripts/*.sh`) cần shell POSIX, `lsof`, `ps`, nên **không chạy native trên PowerShell**. Trên Windows, toàn bộ project chạy **bên trong Ubuntu (WSL2)**. Trình duyệt Windows vẫn mở được `http://127.0.0.1:4174` bình thường.

### B1. Cài WSL2 (PowerShell **Run as Administrator**)

```powershell
wsl --status
wsl --list --verbose
# Nếu chưa có Ubuntu:
wsl --install -d Ubuntu-24.04
```

- Lần đầu cài WSL, Windows **bắt buộc khởi động lại** → Codex dừng, báo người dùng restart, sau đó chạy tiếp từ B2.
- Sau restart, cửa sổ Ubuntu mở ra hỏi **username/password Linux** → người dùng tự nhập (nhớ password, dùng cho `sudo`).

### B2. Codex chạy ở đâu?

- **Khuyến nghị:** chạy Codex **bên trong Ubuntu** (mở app *Ubuntu* hoặc `wsl` trong Terminal, cài Codex CLI trong đó, hoặc dùng VS Code + extension *WSL* rồi mở Codex trong cửa sổ WSL). Khi đó mọi lệnh từ mục 4 trở đi chạy y như macOS.
- Nếu Codex đang chạy trong PowerShell: bọc từng lệnh Linux bằng
  `wsl -d Ubuntu-24.04 -- bash -lc "<lệnh>"`.

### B3. Công cụ trong Ubuntu

```bash
sudo apt-get update
sudo apt-get install -y git curl ca-certificates build-essential ffmpeg lsof procps unzip

# GitHub CLI
type gh >/dev/null 2>&1 || {
  sudo mkdir -p -m 755 /etc/apt/keyrings
  curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg | sudo tee /etc/apt/keyrings/githubcli-archive-keyring.gpg >/dev/null
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | sudo tee /etc/apt/sources.list.d/github-cli.list >/dev/null
  sudo apt-get update && sudo apt-get install -y gh
}

# Node 24 qua nvm
[ -s "$HOME/.nvm/nvm.sh" ] || curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
. "$HOME/.nvm/nvm.sh"
nvm install 24 && nvm alias default 24

node -v && npm -v && git --version && ffmpeg -version | head -1
```

**Quan trọng với Windows:**
- Clone repo vào **ổ Linux** (`~/code/...`), **không** clone vào `/mnt/c/...` hay `C:\...`: npm và n8n chậm gấp nhiều lần và hay lỗi quyền file.
- Không cài Node/n8n trên Windows để chạy project này; dùng bản trong Ubuntu.
- Mở thư mục project từ Windows Explorer: `\\wsl$\Ubuntu-24.04\home\<user>\code\premium-workflow-create-video`.

Xong → sang **mục 4**.

---

## 4. Git dùng chung: cấu hình, đăng nhập, clone

```bash
# Danh tính commit: hỏi người dùng tên + email GitHub, KHÔNG tự bịa
git config --global user.name  "<Họ Tên>"
git config --global user.email "<email-github>"
git config --global init.defaultBranch main
git config --global pull.ff only
git config --global core.autocrlf input      # tránh lỗi xuống dòng CRLF khi làm chung Win/Mac

# Đăng nhập GitHub (mở trình duyệt, người dùng nhập mã)
gh auth status || gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git

# Clone
mkdir -p ~/code && cd ~/code
[ -d premium-workflow-create-video/.git ] || gh repo clone nguyenvanhaone-boop/premium-workflow-create-video
cd premium-workflow-create-video
git switch main && git pull --ff-only
```

Nếu clone báo `Repository not found` / 404: người dùng **chưa được mời** hoặc **chưa Accept** lời mời collaborator → dừng, báo người dùng nhắn trưởng nhóm.

Mọi lệnh từ đây chạy trong thư mục repo `~/code/premium-workflow-create-video`.

---

## 5. Cài thư viện

```bash
npm ci                                   # thư viện chính (không dùng --omit=dev, UI cần vite)
npm run n8n:install                      # n8n 2.40.7 vào n8n/node_modules
# Trình duyệt cho xem trước / audit UI:
#   macOS:            npx playwright install chromium
#   Ubuntu (WSL):     npx playwright install --with-deps chromium
```

Lỗi mạng/registry khi `npm ci`: thử lại 1 lần. Lỗi phân giải dependency thì không lặp lại cùng lệnh; báo lỗi.

---

## 6. File `.env` (API key)

```bash
[ -f .env ] || cp .env.example .env      # không ghi đè .env đã có
```

Hỏi người dùng 2 key rồi điền vào `.env` (không in ra màn hình):

| Biến | Bắt buộc | Lấy ở |
|---|---|---|
| `GEMINI_API_KEY` | **Có** | https://aistudio.google.com/app/apikey |
| `GROQ_API_KEY` | **Có** | https://console.groq.com/keys |
| Các biến còn lại | Không | Giữ mặc định trong `.env.example` |

Có thể dùng script của project (không in giá trị):

```bash
npm run update-config -- --key GEMINI_API_KEY --value "<key>"
npm run update-config -- --key GROQ_API_KEY   --value "<key>"
```

Kiểm tra đã có giá trị mà không lộ key:

```bash
node --env-file=.env -e 'for (const k of ["GEMINI_API_KEY","GROQ_API_KEY","KINORA_WEBHOOK_SECRET"]) console.log(k, process.env[k] ? "OK" : "THIẾU")'
```

---

## 7. n8n: credential + workflow

Workflow cần **4 credential với ID cố định**: `motionGeminiPalm`, `motionGeminiHeader`, `motionGroqHeader` và `motionWebhookAuth`. Chỉ điền `.env` là **chưa đủ**; phải nạp vào n8n.

### 7.1. Nạp credential từ `.env` (tự động)

n8n phải **đang tắt**.

```bash
npm run n8n:stop || true
IMPORT_DIR="$(mktemp -d)"
N8N_IMPORT_DIR="$IMPORT_DIR" KINORA_UI_URL=http://127.0.0.1:4174 \
  node --env-file=.env scripts/docker-n8n-setup.mjs
N8N_USER_FOLDER="$PWD/n8n/data" N8N_DIAGNOSTICS_ENABLED=false \
  n8n/node_modules/.bin/n8n import:credentials --input="$IMPORT_DIR/credentials.json"
rm -rf "$IMPORT_DIR"                     # file này chứa key, phải xoá ngay
```

Lệnh trên cũng tạo credential **Kinora Postgres** (`kinoraPostgres`, host `postgres`) mà các node
Postgres ghi `pipeline_events` dùng; chạy local không Docker thì đặt `KINORA_DB_HOST` và
`KINORA_DB_PASSWORD` trỏ tới Postgres của bạn trước khi chạy lệnh.

Cách thủ công (nếu cách trên lỗi): bật n8n, vào **Credentials → New**, tạo đúng bảng sau. Lưu ý tạo bằng UI thì ID có thể khác, khi đó phải chọn lại credential trong các node Gemini/Groq của workflow.

| Credential | Kiểu | Giá trị |
|---|---|---|
| `motionGeminiPalm` | Google Gemini (PaLM) API | Gemini key |
| `motionGeminiHeader` | Header Auth | name `x-goog-api-key`, value = Gemini key |
| `motionGroqHeader` | Header Auth | name `Authorization`, value = `Bearer <Groq key>` |
| `motionWebhookAuth` | Header Auth | name `x-kinora-webhook-secret`, value = `KINORA_WEBHOOK_SECRET` |

### 7.2. Import workflow

```bash
npm run n8n:import       # build + import + publish "Kinora · Prompt to Video" và "Kinora · Error Handler"
```

### 7.3. Bật n8n **2 lần** (bắt buộc với n8n 2.40)

Sau khi import bằng CLI, lần bật đầu tiên n8n vẫn dùng bản cũ. Phải: **bật → tắt → bật lại**.

Codex chạy nền (không giữ terminal):

```bash
UI_PORT=4174 npm run desk:start          # bật n8n + UI chạy nền, log ở n8n/data/*.log
npm run n8n:stop
UI_PORT=4174 npm run desk:start
UI_PORT=4174 npm run desk:status         # cả hai phải "online"
```

(Người dùng tự chạy thì dùng 2 terminal: `npm run n8n:start` và `npm run ui`.)

### 7.4. Tạo tài khoản owner n8n (người dùng làm)

Mở http://127.0.0.1:5689 → tạo tài khoản owner (chỉ lưu trên máy mình, không dùng chung). Kiểm tra có:
- 2 workflow: **Kinora · Prompt to Video**, **Kinora · Error Handler** (đã Published)
- 4 credential ở mục 7.1

---

## 8. Kiểm tra & chạy demo

### 8.1. Kiểm tra tự động (giống CI)

```bash
npx tsc -p tsconfig.json --noEmit
npx tsc -p ui/tsconfig.json --noEmit
for f in scripts/*.mjs n8n/build-motion-agent.mjs; do node --check "$f"; done
npm test
curl -fsS http://127.0.0.1:4174/api/health
curl -fsS http://127.0.0.1:5689/healthz/readiness
```

Tất cả phải pass. Không báo "cài xong" nếu còn lệnh nào lỗi.

### 8.2. Demo (người dùng bấm, chi tiết trong `CHAY-DEMO.md`)

1. Mở http://127.0.0.1:4174 → **Mở Studio**
2. Nhập chủ đề ≥ 20 ký tự, ví dụ: *Giải thích thuật toán tìm kiếm nhị phân cho người mới học lập trình*
3. Chọn khung hình, độ dài **30 giây** (nhanh nhất), giọng đọc → **Dựng phim**
4. Khi kịch bản hiện ra → **Duyệt & thu giọng** (hoặc **Yêu cầu viết lại**)
5. Khoảng 1 phút sau, video hiện trong **Thư viện**; file ở `videos/<slug>/output/video.mp4`

Chỉ muốn xem giao diện + thư viện (không cần n8n, không tốn quota): `npm run ui`.

### 8.3. Tắt

```bash
npm run n8n:stop
kill "$(cat n8n/data/motion-desk.pid)" 2>/dev/null || true   # tắt UI chạy nền; nếu chạy npm run ui thì Ctrl+C
```

---

## 9. Jira (quản lý task)

> **Trưởng nhóm điền 2 dòng này một lần rồi commit:**
> - Jira site: `<JIRA_URL>` (ví dụ `https://<team>.atlassian.net`)
> - Project key: `<KEY>` (ví dụ `KIN`)

Quy ước nhóm:

| Việc | Quy tắc |
|---|---|
| Nhận việc | Mỗi việc là một issue Jira. Assign cho mình, chuyển **To Do → In Progress** khi bắt đầu |
| Tên nhánh | `<type>/<KEY>-<số>-<mo-ta-ngan>` — ví dụ `feat/KIN-12-resume-long-video` |
| Commit | Bắt đầu bằng mã issue: `KIN-12: thêm nút Chạy tiếp` |
| Pull request | Tiêu đề chứa mã issue: `KIN-12 Thêm nút Chạy tiếp`; chuyển issue sang **In Review** |
| Merge | Sau khi PR merge vào `main` → chuyển issue sang **Done** |

Khi mã issue nằm trong tên nhánh/commit/PR, Jira tự hiện liên kết sang GitHub (cần admin cài app **GitHub for Jira** cho repo một lần).

**Với Codex:** không tự bịa mã issue. Nếu người dùng nhờ làm một task mà chưa đưa mã Jira, hỏi mã trước khi tạo nhánh.

---

## 10. Quy trình Git dùng chung (PR)

```bash
git switch main && git pull --ff-only
git switch -c feat/KIN-12-ten-ngan        # type: feat | fix | docs | chore | refactor

# ... sửa code ...

# Chạy đủ kiểm tra mục 8.1 trước khi push
git add -p                                 # chỉ add file mình sửa, không add .env / n8n/data / video
git commit -m "KIN-12: mô tả ngắn"
git push -u origin feat/KIN-12-ten-ngan
gh pr create --base main --fill            # điền theo .github/pull_request_template.md
```

Luật của repo:
- **Không push thẳng `main`.** Mọi thay đổi qua PR; CI (`.github/workflows/ci.yml`) chạy type check + `npm test` trên Node 22 và 24, phải xanh.
- Người review được gán tự động theo `.github/CODEOWNERS`.
- Mỗi PR một thay đổi; ghi rõ đã test thế nào.
- Sửa giao diện: chạy `npm run audit:ui` (UI phải đang chạy) và đính ảnh chụp vào PR.
- Sửa `n8n/build-motion-agent.mjs`: commit luôn 2 file JSON được sinh lại; sau khi merge mọi người chạy `npm run n8n:stop && npm run n8n:import` rồi bật n8n 2 lần.
- Không sửa tay các file trong `.cursor/`, `.kiro/`, `.claude/commands/`; sửa `docs/agent-commands.json` hoặc `docs/` rồi chạy `npm run skills:sync`.
- Kéo code mới về: `git switch main && git pull --ff-only && npm ci` (và `npm run n8n:install` nếu `n8n/package.json` đổi).

---

## 11. Cách thay thế: Docker (Windows/macOS)

Dùng khi không muốn cài Node/ffmpeg/n8n/Postgres. Cần **Docker Desktop** (Windows: bật WSL2 backend) và `.env` có `GEMINI_API_KEY`, `GROQ_API_KEY`, `KINORA_WEBHOOK_SECRET` và `N8N_ENCRYPTION_KEY` (`openssl rand -hex 32`).

```bash
docker compose up --build     # UI http://127.0.0.1:4174 · n8n http://127.0.0.1:5689 · Adminer http://127.0.0.1:8089
docker compose down           # dừng, giữ dữ liệu
docker compose down -v        # xoá cả database (lịch sử job, tài khoản, n8n)
```

Docker chạy 8 service (Postgres, Redis, n8n main + worker, Adminer, Studio và 2 bước setup) và tự nạp credential + workflow. Vẫn cần tạo tài khoản owner n8n ở lần đầu. Chi tiết: `docs/DOCKER.md`.
Để **phát triển code** (sửa, test, PR) vẫn nên cài theo mục 3–8.

---

## 12. Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| `node -v` ra 25/26, n8n lỗi khởi động | Cài lại Node 24 (mục 3A/3B), mở terminal mới |
| `Cannot find package 'vite'` | `npm ci` lại, không dùng `--omit=dev` |
| `Port 5689 is already in use` | `npm run n8n:stop` rồi bật lại |
| `Run npm run n8n:stop before importing` | Tắt n8n trước khi `n8n:import` / import credential |
| Studio báo **n8n offline** | `npm run n8n:start` hoặc `UI_PORT=4174 npm run desk:start` |
| Sửa/import workflow mà không thấy thay đổi | Bật n8n → tắt → bật lại |
| Node Gemini/Groq báo thiếu credential | Làm lại mục 7.1, hoặc chọn lại credential trong node |
| 403 *Chỉ chấp nhận truy cập local* | Mở bằng `127.0.0.1`, không dùng IP LAN |
| 409 *Đang chạy một tác vụ khác* | Chờ job hiện tại xong |
| `too many requests` / 429 | Hết quota Gemini free; TTS chỉ cho 3 request/phút → chờ 1 phút |
| Job lỗi nhưng dashboard không cập nhật | UI đang không chạy ở 4174; chạy lại với `UI_PORT=4174` |
| Windows: trình duyệt không mở được 127.0.0.1:4174 | Kiểm tra UI đang chạy trong WSL; nếu vẫn không được, thêm `[wsl2]` + `networkingMode=mirrored` vào `%UserProfile%\.wslconfig`, chạy `wsl --shutdown` rồi mở lại |
| Windows: npm cực chậm / lỗi `EACCES` | Repo đang nằm ở `/mnt/c/...` → clone lại vào `~/code` |
| `git push` bị từ chối / 403 | Chưa Accept lời mời collaborator, hoặc `gh auth login` lại |

---

## 13. Mẫu báo cáo cuối của Codex

```
KẾT QUẢ CÀI ĐẶT KINORA
- Hệ điều hành: macOS <ver> / Windows <ver> + WSL Ubuntu <ver>
- Node / npm / ffmpeg / git / gh: <phiên bản> — OK/LỖI
- Repo: ~/code/premium-workflow-create-video, nhánh main, commit <hash>
- npm ci / n8n:install / Playwright Chromium: OK/LỖI
- .env: GEMINI_API_KEY OK/THIẾU, GROQ_API_KEY OK/THIẾU, KINORA_WEBHOOK_SECRET OK/THIẾU
- n8n: 4 credential OK/LỖI, 2 workflow imported + published OK/LỖI, đã restart 2 lần
- Kiểm tra mục 8.1: tsc OK, node --check OK, npm test OK, health UI OK, health n8n OK
- Việc người dùng còn phải làm: <tạo owner n8n / nhập key / Accept lời mời GitHub / Jira ...>
- Nếu dừng giữa chừng: bước tiếp theo = <mục>, lệnh đầu tiên = <lệnh>
```
