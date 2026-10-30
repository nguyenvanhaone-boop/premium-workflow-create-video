# Việc của Thái: hướng dẫn chi tiết để vibe-code

Tài liệu này dành cho Thái (GitHub `NgocThai-source`). Đọc hết một lượt trước khi mở AI, rồi làm
**từng task một**: mỗi task một nhánh, một Pull Request (PR).

| Thứ tự | Jira | Việc | Thời gian ước tính | Bắt đầu được chưa |
|---|---|---|---|---|
| 1 | SCRUM-11 | Link "Execution trong n8n" dùng được qua domain | 30–45 phút | ✅ Ngay |
| 2 | SCRUM-12 | Dọn file rác ở gốc repo | 45–60 phút | ✅ Ngay |
| 3 | SCRUM-20 | Đổi tên, xoá, dựng lại video trong Thư viện | 2–3 giờ | ⏳ Chờ API của Lâm (SCRUM-19); có thể làm giao diện trước bằng dữ liệu giả |
| 4 | SCRUM-27 | RAG cho Research Agent | 1–2 ngày | 🕒 Sau buổi thi |

Mục lục:

1. [Chuẩn bị máy](#1-chuẩn-bị-máy-làm-một-lần)
2. [Cách làm việc với AI](#2-cách-làm-việc-với-ai-cho-đúng)
3. [Quy trình cho mọi task](#3-quy-trình-cho-mọi-task)
4. [SCRUM-11: link n8n](#4-scrum-11-link-execution-trong-n8n-dùng-được-qua-domain)
5. [SCRUM-12: dọn file rác](#5-scrum-12-dọn-file-rác-ở-gốc-repo)
6. [SCRUM-20: CRUD video trong Thư viện](#6-scrum-20-đổi-tên-xoá-dựng-lại-video-trong-thư-viện)
7. [SCRUM-27: RAG (sau buổi thi)](#7-scrum-27-rag-cho-research-agent-sau-buổi-thi)
8. [Mở PR, review, sửa theo góp ý](#8-mở-pr-review-và-sửa-theo-góp-ý)
9. [Xử lý sự cố](#9-xử-lý-sự-cố)

---

## 1. Chuẩn bị máy (làm một lần)

Nếu máy chưa cài dự án, làm theo [`README-SETUP.md`](../../README-SETUP.md) mục 3 → 6. Sau đó kiểm tra:

```bash
cd premium-workflow-create-video
git switch main && git pull
npm ci
node --env-file=.env -e 'for (const k of ["GEMINI_API_KEY","GROQ_API_KEY","KINORA_WEBHOOK_SECRET"]) console.log(k, process.env[k] ? "OK" : "THIẾU")'
```

Cả ba dòng phải là `OK`.

- **`KINORA_WEBHOOK_SECRET` là biến mới** (từ SCRUM-8). Thiếu biến này thì `npm run ui` báo lỗi và
  không chạy. Tự tạo một chuỗi ngẫu nhiên, không cần xin ai:

  ```bash
  echo "KINORA_WEBHOOK_SECRET=$(openssl rand -hex 32)" >> .env
  ```

- Đã có n8n trên máy thì nạp lại credential theo README-SETUP mục 7.1 (giờ có 4 credential, thêm
  `motionWebhookAuth`). **SCRUM-11 và SCRUM-12 không cần n8n**; chỉ cần `npm test` và giao diện.

Ba lệnh kiểm tra dùng cho **mọi** task (giống CI trên GitHub):

```bash
npx tsc -p tsconfig.json --noEmit      # kiểu TypeScript phần video
npx tsc -p ui/tsconfig.json --noEmit   # kiểu TypeScript phần giao diện
npm test                               # toàn bộ test (khoảng 190 test, ~30 giây)
```

Chạy giao diện để xem bằng mắt:

```bash
npm run ui            # mở http://127.0.0.1:4174
```

Vào bằng `127.0.0.1` thì bạn luôn là **Admin** (truy cập local), không cần đăng nhập. Cách thử với vai
trò khác (Biên tập, Xem) ở [mục 6.6](#66-thử-với-từng-vai-trò).

---

## 2. Cách làm việc với AI cho đúng

Repo có sẵn hướng dẫn cho AI ở `AGENTS.md`, `.claude/` (Claude Code), `.cursor/rules/` (Cursor) và
`.kiro/` (Kiro). AI tự đọc các file này; bạn chỉ cần đưa **đúng bối cảnh của task**.

**Mở đầu mỗi phiên AI bằng câu:**

> Đọc `docs/tasks/THAI.md` mục `<số mục>` và `docs/QUY-TRINH-VAN-HANH.md`. Chỉ sửa những file mà mục
> đó nhắc tới. Trước khi sửa, nói cho tôi biết bạn định sửa những file nào và vì sao.

**Quy tắc khi làm với AI:**

1. **Một task một phiên.** Đừng để AI làm SCRUM-11 và SCRUM-12 trong cùng một nhánh.
2. **Đọc diff trước khi commit:** `git diff`. Thấy AI sửa file không liên quan (format lại cả file, đổi
   tên biến, xoá comment) thì bảo nó hoàn tác: *"Chỉ giữ thay đổi trong X và Y, hoàn tác phần còn lại."*
3. **Không để AI tự `git push` lên `main`**, tự merge, hay sửa `.github/`, `package-lock.json`,
   `n8n/*.json` khi task không yêu cầu.
4. **Không dán `.env` hay API key vào chat AI.**
5. **Bắt AI chạy ba lệnh kiểm tra** và dán kết quả. Đừng tin câu "đã chạy test" nếu không thấy output.
6. **Hiểu code mình nộp.** Nhóm trưởng và thầy có thể hỏi "đoạn này làm gì". Đọc lại từng dòng thay đổi;
   chỗ nào không hiểu thì hỏi AI giải thích trước khi commit.

---

## 3. Quy trình cho mọi task

Tóm tắt từ [`docs/QUY-TRINH-VAN-HANH.md`](../QUY-TRINH-VAN-HANH.md):

```text
Jira: kéo task sang In Progress
  → git switch main && git pull
  → git switch -c fix/SCRUM-xx-mo-ta-ngan
  → code + test (với AI)
  → 3 lệnh kiểm tra đều qua
  → git add / git commit (message tiếng Anh, có mã task)
  → git push -u origin <nhánh>
  → gh pr create (tiêu đề + mô tả TIẾNG ANH)
  → chờ CI xanh, nhóm trưởng review
  → sửa theo góp ý (nếu có), push lên CÙNG nhánh
  → nhóm trưởng merge → Jira: Done + dán link PR
```

Tên nhánh và commit mẫu:

| Task | Nhánh | Commit |
|---|---|---|
| SCRUM-11 | `fix/SCRUM-11-n8n-execution-link` | `SCRUM-11 Build n8n links from N8N_PUBLIC_URL` |
| SCRUM-12 | `chore/SCRUM-12-clean-repo-root` | `SCRUM-12 Move stray files out of the repo root` |
| SCRUM-20 | `feat/SCRUM-20-library-actions` | `SCRUM-20 Rename, delete and rebuild videos from the Library` |

---

## 4. SCRUM-11: link "Execution trong n8n" dùng được qua domain

### 4.1. Bối cảnh

Mỗi lượt tạo video chạy trong n8n. Khi n8n bắt đầu chạy, nó gọi về server Kinora kèm mã lượt chạy
(execution id). Server ghép thành một link mở đúng lượt chạy đó trong trình soạn n8n và lưu vào
`job.executionUrl`. Giao diện hiện link ở hai nơi:

- Trang **Lượt chạy** → mở một lượt → nút **Execution trong n8n** (`ui/runs.tsx` ~dòng 63)
- **Studio** → khung lượt đang chạy → nút **n8n** (`ui/studio.tsx` ~dòng 314)

**Lỗi:** link được ghép cứng `http://127.0.0.1:5689/...`:

```js
// scripts/ui-generation-jobs.mjs, khoảng dòng 129
job.executionUrl = `http://127.0.0.1:${n8nPort}/workflow/motionAgentPipeline/executions/${encodeURIComponent(job.executionId)}`;
```

Trong khi nút **Workflow** trên thanh trên cùng lại dùng đúng địa chỉ cấu hình, nhờ endpoint
`/api/n8n/status`:

```js
// scripts/ui-api.mjs, khoảng dòng 59
editorUrl: (process.env.N8N_PUBLIC_URL || `http://127.0.0.1:${n8nPort}`).replace(/\/$/, ''),
```

Hai chỗ tính cùng một thứ theo hai cách khác nhau. Sửa bằng cách dùng **chung một hàm**.

### 4.2. Hiểu đúng trước khi sửa

- `N8N_PUBLIC_URL` là biến môi trường: **địa chỉ trình soạn n8n mà trình duyệt mở được**.
- Trên server thật, n8n **không mở ra Internet** (bảo mật, SCRUM-8), nên server **không đặt**
  `N8N_PUBLIC_URL`. Khi đó link vẫn là `http://127.0.0.1:5689`, và nhóm trưởng mở được nhờ SSH tunnel.
  **Đây là hành vi đúng.** Đừng đổi sang `n8n.khobot247.cc` hay domain nào khác.
- Nhóm khác (hoặc sau này) đặt `N8N_PUBLIC_URL=https://n8n.example.com` thì mọi link tự đúng.

**Không được đụng** vào các chỗ `127.0.0.1` sau, vì chúng là kết nối **nội bộ** server → n8n, không
phải link cho trình duyệt:

| File | Biến | Vì sao giữ nguyên |
|---|---|---|
| `scripts/ui-api.mjs` ~dòng 20 | `n8nBase` | Server tự kiểm tra n8n có chạy không |
| `scripts/ui-server.mjs` ~dòng 23 | `defaultWebhook` | Server gọi webhook của n8n |
| `scripts/desk-services.mjs` ~dòng 12 | health check | Script khởi động dịch vụ |

### 4.3. Các bước

**Bước 1. Tạo file `scripts/ui-n8n.mjs`** chứa một hàm:

```js
/**
 * Where the browser opens the n8n editor: N8N_PUBLIC_URL when the server sets one, otherwise the
 * local port (reached through an SSH tunnel on the production server). No trailing slash.
 */
export function n8nEditorUrl(n8nPort, env = process.env) {
  // TODO: trả về env.N8N_PUBLIC_URL (bỏ "/" cuối) nếu có, ngược lại `http://127.0.0.1:${n8nPort}`
}
```

Tham số `env = process.env` giúp test truyền biến giả, khỏi phải sửa `process.env` thật.

**Bước 2. Dùng hàm ở `scripts/ui-api.mjs`** trong route `/api/n8n/status`: thay cả biểu thức
`(process.env.N8N_PUBLIC_URL || ...).replace(...)` bằng `n8nEditorUrl(n8nPort)`. Nhớ thêm `import`.

**Bước 3. Dùng hàm ở `scripts/ui-generation-jobs.mjs`** khi gán `job.executionUrl`:

```js
job.executionUrl = `${n8nEditorUrl(n8nPort)}/workflow/motionAgentPipeline/executions/${encodeURIComponent(job.executionId)}`;
```

**Bước 4. Viết test `scripts/ui-n8n.test.js`** (vitest, xem mẫu ở các file `scripts/*.test.js` khác):

| Trường hợp | Đầu vào | Kết quả mong đợi |
|---|---|---|
| Không cấu hình | `n8nEditorUrl(5689, {})` | `http://127.0.0.1:5689` |
| Có domain | `n8nEditorUrl(5689, {N8N_PUBLIC_URL: 'https://n8n.example.com'})` | `https://n8n.example.com` |
| Domain có `/` cuối | `{N8N_PUBLIC_URL: 'https://n8n.example.com/'}` | `https://n8n.example.com` |
| Chuỗi rỗng | `{N8N_PUBLIC_URL: ''}` | `http://127.0.0.1:5689` |
| Cổng khác | `n8nEditorUrl(5690, {})` | `http://127.0.0.1:5690` |

**Bước 5 (khuyến khích).** Trong `scripts/ui-api.test.js` đã có test gọi `/api/n8n/status`. Chạy
`npm test` để chắc nó vẫn qua.

### 4.4. Prompt cho AI

> Đọc `docs/tasks/THAI.md` mục 4 (SCRUM-11). Tạo `scripts/ui-n8n.mjs` export
> `n8nEditorUrl(n8nPort, env = process.env)`: trả `env.N8N_PUBLIC_URL` bỏ dấu `/` cuối nếu có giá trị,
> ngược lại `http://127.0.0.1:${n8nPort}`. Dùng hàm này ở route `/api/n8n/status` trong
> `scripts/ui-api.mjs` và khi gán `job.executionUrl` trong `scripts/ui-generation-jobs.mjs`. KHÔNG sửa
> `n8nBase`, `defaultWebhook`, `desk-services.mjs` hay bất kỳ file nào trong `ui/`. Viết
> `scripts/ui-n8n.test.js` đủ 5 trường hợp trong bảng mục 4.3. Chạy 3 lệnh kiểm tra và dán kết quả.

### 4.5. Tự kiểm tra

```bash
git diff --stat              # chỉ 4 file: ui-n8n.mjs, ui-n8n.test.js, ui-api.mjs, ui-generation-jobs.mjs
git grep -n "N8N_PUBLIC_URL" scripts    # chỉ còn trong ui-n8n.mjs (và file test)
npm test
```

Thử bằng mắt (không bắt buộc): chạy `N8N_PUBLIC_URL=https://n8n.example.com npm run ui`, mở
`http://127.0.0.1:4174`, di chuột lên nút **Workflow** ở thanh trên cùng: link phải bắt đầu bằng
`https://n8n.example.com`.

### 4.6. Xong khi

- [ ] `editorUrl` và `executionUrl` cùng đi qua `n8nEditorUrl()`
- [ ] 5 test mới qua, 3 lệnh kiểm tra qua, CI xanh
- [ ] Không file nào trong `ui/` bị sửa
- [ ] PR tiếng Anh, có `Closes SCRUM-11`

---

## 5. SCRUM-12: dọn file rác ở gốc repo

### 5.1. Bối cảnh

Gốc repo còn vài file từ thời thử nghiệm. Thầy mở repo sẽ thấy lộn xộn. Mục tiêu: **gốc repo chỉ còn
mã nguồn, cấu hình và tài liệu chính**, không làm hỏng bất cứ thứ gì đang chạy.

Xem gốc repo hiện có gì:

```bash
git ls-files | awk -F/ '{print $1}' | sort -u
```

### 5.2. ⚠️ KHÔNG được xoá

Mô tả trên Jira liệt kê nhầm vài mục. Những thứ sau **đang được dùng**:

| Đường dẫn | Vì sao phải giữ |
|---|---|
| `tmp-logo/`, `tmp-music/` | Thư mục **tạm có chủ đích**: lệnh `/update-logo` và `/add-music` đọc file người dùng thả vào đây (xem `AGENTS.md`). Git chỉ lưu `.gitkeep`; nội dung bị `.gitignore` bỏ qua. Xoá thì hai lệnh đó hỏng. |
| `.claude/`, `.cursor/`, `.kiro/` | Cấu hình AI agent của cả nhóm. `.cursor/skills/` và `.kiro/skills/` trông như trùng nhau, nhưng được **sinh tự động** từ `docs/` bằng `scripts/sync-agent-skills.mjs`, vì mỗi công cụ chỉ đọc thư mục của nó. |
| `videos/`, `public/`, `load-templates/`, `update-version/` | Dữ liệu và công cụ thật. |
| `AGENTS.md`, `CLAUDE.md`, `DESIGN.md`, `PRODUCT.md`, `CHAY-DEMO.md`, `CONTRIBUTING.md`, `README*.md` | Tài liệu chính, nhiều nơi trỏ tới. |
| `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.env.example`, `.github/`, `.vscode/`, `.impeccable/` | Cấu hình. |

### 5.3. Cần xử lý

| File | Đang được nhắc ở đâu | Việc cần làm |
|---|---|---|
| `bresenham-explained.md`, `bresenham-explained.srt` | Không code nào đọc bản ở gốc: `scripts/build-bresenham-timing.py` và `scripts/finish-bresenham.py` tự ghi bản của chúng vào `videos/<slug>/output/` | Bản sao kết quả của video mẫu Bresenham cũ. **Chuyển** vào `docs/examples/bresenham/` bằng `git mv` (giữ làm ví dụ lời thoại và phụ đề). **Không** đụng `src/bresenham/`, `scripts/*bresenham*`, `videos/2026-10-01-bresenham-explained/`: đó là code thật |
| `document.md` | Không ai nhắc | Mở ra đọc. Còn giá trị thì chuyển vào `docs/` với tên rõ nghĩa; là bản nháp thì xoá |
| `huong-dan-su-dung.pdf` (168 KB) | Không ai nhắc | Chuyển vào `docs/` |
| `.gitignore` | | Giữ nguyên. Các dòng `bresenham` trong đó là của thư mục `videos/`, không phải file ở gốc |

Jira còn nhắc `bresenham-short.mp4` và `bresenham-short-audio.mp3`. Kiểm tra lại: nếu git **không theo
dõi** chúng (`git ls-files | grep bresenham-short` không ra gì) thì không có gì để làm trong PR.

### 5.4. Các bước cho từng file

```bash
# 1. Ai đang nhắc tới file này?
git grep -n "bresenham-explained" -- . ':!package-lock.json'

# 2. Chuyển (giữ lịch sử git) hoặc xoá
mkdir -p docs/examples/bresenham
git mv bresenham-explained.md bresenham-explained.srt docs/examples/bresenham/
# hoặc: git rm document.md

# 3. Sửa mọi nơi ở bước 1 cho trỏ đường dẫn mới

# 4. Kiểm tra không còn đường dẫn cũ
git grep -n "bresenham-explained" -- . ':!package-lock.json'   # chỉ còn đường dẫn mới
```

Lưu ý tên giống nhau: `git grep "bresenham-explained"` sẽ ra cả slug video
`2026-10-01-bresenham-explained` và tên file trong `videos/.../output/`. Những kết quả đó **không**
trỏ tới file ở gốc repo, để nguyên.

### 5.5. Prompt cho AI

> Đọc `docs/tasks/THAI.md` mục 5 (SCRUM-12). Chỉ xử lý các file trong bảng 5.3. Với từng file: chạy
> `git grep` tìm nơi đang nhắc tới nó, dùng `git mv` để chuyển hoặc `git rm` để xoá theo đúng bảng, rồi
> sửa mọi đường dẫn liên quan. TUYỆT ĐỐI không đụng vào bất kỳ mục nào trong bảng 5.2. Cuối cùng in
> bảng: file, chuyển đi đâu hoặc xoá, các file đã sửa đường dẫn. Chạy 3 lệnh kiểm tra.

### 5.6. Tự kiểm tra

```bash
git status                                   # chỉ thấy renamed/deleted/modified đúng như bảng
git ls-files | awk -F/ '{print $1}' | sort -u   # gốc repo gọn hơn, tmp-logo/ tmp-music/ vẫn còn
npm test
npm run ui                                   # giao diện vẫn mở được
```

Có Docker thì thêm `docker compose build ui`: phải build được. Đường dẫn trong `.dockerignore` sai cũng
làm hỏng build.

### 5.7. Xong khi

- [ ] Gốc repo không còn `bresenham-explained.*`, `document.md`, `huong-dan-su-dung.pdf`
- [ ] `tmp-logo/`, `tmp-music/`, `.cursor/`, `.kiro/` vẫn nguyên
- [ ] `git grep` không còn đường dẫn nào trỏ tới vị trí cũ
- [ ] 3 lệnh kiểm tra qua, CI xanh
- [ ] Mô tả PR có bảng: file → chuyển đi đâu / xoá → vì sao

---

## 6. SCRUM-20: đổi tên, xoá, dựng lại video trong Thư viện

### 6.1. Bối cảnh

Trang **Thư viện** (`ui/library.tsx`) hiện chỉ xem và tải video. Bấm một video thì mở khung xem
(component `Viewer`, ~dòng 48) có thông tin video và nút **Tải MP4**. Cần thêm ba thao tác trong khung
xem đó.

**Phụ thuộc:** server phải có API (SCRUM-19, Lâm làm). Chưa có thì làm giao diện trước (mục 6.5).
**Gặp Lâm thống nhất API trước khi code.** Thiết kế đề xuất trong SCRUM-19:

| Thao tác | API | Body | Trả về | Lỗi có thể gặp |
|---|---|---|---|---|
| Đổi tên | `PATCH /api/projects/:slug` | `{"title": "Tên mới"}` | project đã cập nhật | 400 tên rỗng hoặc quá dài, 404 |
| Xoá | `DELETE /api/projects/:slug` | không | `{ok: true}` | 409 đang có lượt chạy cho video này, 404 |
| Dựng lại | `POST /api/projects/:slug/rerender` | `{}` | job dựng | 409 đang có tác vụ khác chạy |

Xoá là **xoá mềm**: server chuyển thư mục video vào `videos/.trash/`, khôi phục được.

### 6.2. Ai được làm gì

| Nút | Admin | Biên tập (`editor`) | Xem (`viewer`) |
|---|---|---|---|
| Đổi tên | ✅ | ✅ | ẩn |
| Dựng lại | ✅ | ✅ | ẩn |
| Xoá | ✅ | ẩn | ẩn |

Giao diện chỉ **ẩn nút**. Server vẫn phải tự chặn bằng quyền (việc của Lâm), nên ẩn nút không phải biện
pháp bảo mật mà để người dùng khỏi bấm vào chỗ không có quyền.

Hiện `ui/main.tsx` đã truyền `canEdit={me.user.role !== 'viewer'}` cho `Library`. Thêm prop
`canDelete={me.user.role === 'admin'}`, rồi truyền tiếp xuống `Viewer`.

### 6.3. Hành vi từng nút

**Đổi tên**

- Bấm biểu tượng bút cạnh tiêu đề (`<h2>` trong `Viewer`) → tiêu đề thành ô nhập, chọn sẵn toàn bộ chữ.
- **Enter** hoặc rời ô → lưu. **Esc** → huỷ, trả lại tên cũ.
- Đang lưu: ô nhập bị khoá, hiện vòng quay nhỏ. Lỗi: hiện dòng báo lỗi dưới tiêu đề, giữ nguyên chữ đã gõ
  để người dùng sửa.
- Tên rỗng hoặc chỉ có khoảng trắng: không gửi, báo "Tên không được để trống". Giới hạn 120 ký tự
  (`maxLength`).

**Dựng lại**

- Nút viền **Dựng lại** cạnh **Tải MP4**. Bấm → nút đổi thành "Đang dựng…" kèm vòng quay và bị khoá.
- Server trả job: chuyển sang trang **Lượt chạy** (`go('runs')`) để xem tiến độ, giống nút "Chạy tiếp" ở
  `ui/runs.tsx`.
- Lỗi 409: hiện "Đang có tác vụ khác chạy, thử lại sau."

**Xoá**

- Nút viền đỏ **Xoá**. Bấm lần 1 → nút đổi thành **Chắc chắn xoá?**. Bấm lần 2 → gọi API.
- **Không dùng `window.confirm`**. Làm y như trang Thành viên: xem `ui/auth.tsx` ~dòng 103, biến
  `confirmDelete`.
- Rời chuột hoặc sau 4 giây không bấm lần 2 → trở lại "Xoá".
- Xoá xong: đóng khung xem, tải lại danh sách.

**Sau mọi thao tác thành công:** gọi lại danh sách dự án để Thư viện cập nhật. `Library` nhận
`projects` từ `ui/main.tsx`, lấy từ `projectsPoll` (~dòng 62). Thêm prop
`onChanged={() => void projectsPoll.refresh()}` cho `Library` và truyền xuống `Viewer`.

### 6.4. Gọi API

`ui/api.ts` đã có sẵn:

```ts
postJson<T>(url, body, method = 'POST')   // PATCH / DELETE dùng tham số thứ ba
api<T>(url, init)                          // fetch, tự ném lỗi kèm thông báo của server
```

Ví dụ:

```ts
await postJson(`/api/projects/${encodeURIComponent(project.slug)}`, {title}, 'PATCH');
await api(`/api/projects/${encodeURIComponent(project.slug)}`, {method: 'DELETE'});
await postJson(`/api/projects/${encodeURIComponent(project.slug)}/rerender`, {});
```

Luôn `encodeURIComponent(slug)`. Bắt lỗi bằng `try/catch` và hiện `error.message` (server đã trả câu
tiếng Việt).

### 6.5. Làm trước khi Lâm xong API

Làm hết giao diện, nhưng gọi một hàm giả tạm thời:

```ts
// TẠM THỜI, xoá trước khi mở PR
const fakeApi = (ms = 600) => new Promise((resolve) => setTimeout(resolve, ms));
```

Khi API của Lâm đã vào `main`: `git pull` (hoặc `git merge main` vào nhánh của bạn), thay `fakeApi`
bằng lời gọi thật, thử lại toàn bộ.

### 6.6. Thử với từng vai trò

Truy cập bằng `127.0.0.1` luôn là Admin. Muốn đăng nhập như người dùng thật, chạy:

```bash
UI_PUBLIC_HOSTS=localhost:4174 npm run ui
```

- `http://127.0.0.1:4174` vẫn là Admin local. Vào trang **Thành viên**, tạo 2 tài khoản: một
  **Biên tập**, một **Xem**.
- `http://localhost:4174` bị coi như domain công khai, phải đăng nhập. Mở bằng cửa sổ ẩn danh, đăng
  nhập từng tài khoản và kiểm tra bảng 6.2.

Thư viện trống thì cần ít nhất một video trong `videos/` có `output/video.mp4`. Hỏi nhóm trưởng xin một
thư mục mẫu, hoặc tạo một video bằng Studio nếu máy đã chạy được n8n.

### 6.7. Giao diện và điện thoại

- Dùng class có sẵn: `btn-line`, `btn-gold`, `btn-line danger`, `btn-line sm`, `alert`. Không viết màu
  hay CSS mới nếu không cần; cần thì thêm vào `ui/styles.css` cạnh khối `.viewer`.
- Icon lấy từ `lucide-react` (đã cài): `Pencil`, `RotateCcw`, `Trash2`, `LoaderCircle`.
- Mở DevTools → chế độ điện thoại (390 px): các nút xuống dòng gọn, không tràn ngang.
- Chạy `npm run audit:ui` (kiểm tra bố cục tự động) và chụp ảnh khung xem ở máy tính và điện thoại,
  đính kèm vào PR.

### 6.8. Prompt cho AI

> Đọc `docs/tasks/THAI.md` mục 6 (SCRUM-20), `ui/library.tsx`, `ui/api.ts`, `ui/main.tsx` và phần
> `confirmDelete` trong `ui/auth.tsx`. Trong component `Viewer` của `ui/library.tsx`, thêm: đổi tên tại
> chỗ (Enter/blur lưu, Esc huỷ), nút Dựng lại (xong thì `go('runs')`), nút Xoá hai bước giống
> `ui/auth.tsx` (không dùng `window.confirm`). Phân quyền đúng bảng mục 6.2 qua props `canEdit`,
> `canDelete` truyền từ `ui/main.tsx`. Sau mỗi thao tác gọi `onChanged()` để làm mới danh sách. Gọi API
> đúng bảng mục 6.1 bằng `postJson`/`api` trong `ui/api.ts`. Dùng class CSS có sẵn. Chạy
> `npx tsc -p ui/tsconfig.json --noEmit` và `npm test`.

### 6.9. Xong khi

- [ ] Ba thao tác chạy thật với API của Lâm (không còn `fakeApi`)
- [ ] Đúng bảng quyền 6.2 khi đăng nhập Admin, Biên tập, Xem
- [ ] Lỗi từ server hiện rõ cho người dùng, không im lặng
- [ ] Hiển thị gọn ở 390 px; có ảnh máy tính và điện thoại trong PR
- [ ] 3 lệnh kiểm tra qua, CI xanh

---

## 7. SCRUM-27: RAG cho Research Agent (sau buổi thi)

Chỉ đọc để nắm hướng; **chưa làm trước buổi thi**.

**Bây giờ:** Research Agent trong n8n (khối "01 · Tiếp nhận & nghiên cứu") chỉ tra Wikipedia. Người dùng
đính kèm tài liệu trong Studio thì nội dung được ghép vào câu lệnh (`scripts/ui-attachments.mjs`) nhưng
không được lưu lại để dùng cho video sau.

**Mục tiêu:** một kho tài liệu riêng của nhóm (bài giảng, PDF môn học). Khi tạo video về một chủ đề, agent
lấy đúng đoạn liên quan trong kho làm nguồn, kèm trích dẫn.

**Hướng làm đề xuất (chia 3 PR nhỏ):**

1. **Kho tài liệu:** thư mục `knowledge/` cộng với script `npm run knowledge:index`. Script đọc PDF/DOCX
   (dùng lại `extractAttachment`), cắt thành đoạn khoảng 800 ký tự, tạo embedding bằng model embedding
   miễn phí của Gemini (kiểm tra tên model hiện hành trên Google AI Studio), lưu vào `knowledge/index.json`.
2. **Tìm kiếm:** endpoint `POST /api/knowledge/search` `{query, k}` trả `k` đoạn gần nhất (cosine
   similarity), kèm tên file và trang.
3. **Nối vào n8n:** trong `n8n/build-motion-agent.mjs`, thêm một tool cho Research Agent gọi endpoint trên,
   sinh lại workflow JSON và commit kèm.

Trước khi bắt đầu, viết thiết kế ngắn trong task Jira và hỏi nhóm trưởng.

---

## 8. Mở PR, review và sửa theo góp ý

### 8.1. Mở PR

```bash
git push -u origin fix/SCRUM-11-n8n-execution-link
gh pr create
```

`gh` hỏi tiêu đề và mở mẫu mô tả. **Viết bằng tiếng Anh**: CI có bước `PR description in English`, còn
chữ tiếng Việt là báo đỏ. Tên nút hay đường dẫn tiếng Việt thì đặt trong dấu `` ` ``.

Mẫu cho SCRUM-11:

```markdown
## What

Closes SCRUM-11. The "Execution in n8n" buttons were hard-coded to 127.0.0.1, so they broke for anyone
using Kinora through its domain. The status endpoint and the execution link now share one helper,
`n8nEditorUrl()`, which reads `N8N_PUBLIC_URL` and falls back to localhost for the SSH tunnel.

## Type

- [x] Bug fix

## How it was tested

- [x] `npx tsc -p tsconfig.json --noEmit` and `npx tsc -p ui/tsconfig.json --noEmit`
- [x] `npm test` (5 new tests in `scripts/ui-n8n.test.js`)
```

Mẫu cho SCRUM-12 (phần chính là bảng):

```markdown
## What

Closes SCRUM-12. Moves leftover files out of the repo root without breaking anything that uses them.

| File | Action | Why |
|---|---|---|
| `bresenham-explained.md`, `.srt` | Moved to `docs/examples/bresenham/` | Copies of an old sample video's script and subtitles; no code reads them from the root |
| `document.md` | Deleted | Draft, not referenced anywhere |
| `huong-dan-su-dung.pdf` | Moved to `docs/` | User guide, kept |

Kept on purpose: `tmp-logo/` and `tmp-music/` (staging folders for `/update-logo` and `/add-music`),
`.cursor/skills` and `.kiro/skills` (generated from `docs/` by `scripts/sync-agent-skills.mjs`).
```

### 8.2. Sau khi mở PR

1. Chờ CI chạy, khoảng 2–3 phút. Cả `Node 22`, `Node 24`, `PR description in English` phải xanh.
   - Đỏ ở `Node 22/24`: bấm **Details** xem test nào hỏng, sửa, push lại.
   - Đỏ ở kiểm tra tiếng Anh: bot comment dòng còn tiếng Việt. Sửa mô tả PR trên GitHub (Edit), không
     cần push code.
2. Nhắn nhóm trưởng link PR để review.
3. Jira: dán link PR vào task.

### 8.3. Khi được góp ý

- Sửa trên **cùng nhánh**, commit mới, `git push`. **Không** mở PR mới.
- Trả lời từng comment ("Fixed in abc1234") rồi bấm **Resolve conversation**. Còn comment chưa
  resolve thì không merge được.
- Push sau khi đã được approve thì approve cũ mất hiệu lực, phải nhờ duyệt lại.

### 8.4. Khi PR báo xung đột với `main`

```bash
git switch main && git pull
git switch fix/SCRUM-11-n8n-execution-link
git merge main          # sửa các đoạn <<<<<<< ======= >>>>>>> trong file bị xung đột
npm test
git add -A && git commit
git push
```

Không chắc đoạn nào nên giữ thì hỏi nhóm trưởng; đừng để AI tự chọn bừa.

---

## 9. Xử lý sự cố

| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| `npm run ui` báo `Missing KINORA_WEBHOOK_SECRET` | `.env` thiếu biến mới | Mục 1, tạo bằng `openssl rand -hex 32` |
| `npm test` lỗi `Cannot find module` | Chưa cài lại thư viện sau khi pull | `npm ci` |
| Windows: `npm test` lỗi `spawn EPERM` | Chạy trong PowerShell thay vì WSL | Chạy trong Ubuntu (WSL), xem README-SETUP 3B |
| Trang trắng ở `localhost:4174` khi đặt `UI_PUBLIC_HOSTS` | Chưa đăng nhập | Đăng nhập tài khoản tạo ở `127.0.0.1:4174` |
| `git push` bị từ chối (protected branch) | Đang ở `main` | `git switch -c <nhánh>` rồi push nhánh đó |
| CI `PR description in English` đỏ | Mô tả còn chữ tiếng Việt ngoài dấu `` ` `` | Sửa mô tả PR trên GitHub |
| AI sửa quá nhiều file | Prompt chưa giới hạn | `git restore <file>` cho file không liên quan; nhắc lại "chỉ sửa file X, Y" |

Kẹt quá 30 phút ở một chỗ thì nhắn nhóm trưởng kèm: lệnh đã chạy, lỗi đầy đủ, và `git status`.
