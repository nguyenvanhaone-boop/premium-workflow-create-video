# Việc của Thái: SCRUM-11, SCRUM-12 (và SCRUM-20 khi Lâm xong API)

Hướng dẫn để vibe-code (Claude Code, Cursor, Kiro…) từng task. Mỗi task **một nhánh, một PR**.
Quy trình đầy đủ ở [`docs/QUY-TRINH-VAN-HANH.md`](../QUY-TRINH-VAN-HANH.md); tóm tắt:

```bash
git switch main && git pull
git switch -c fix/SCRUM-11-n8n-execution-link     # tên nhánh có mã task
# ... sửa, kiểm tra ...
git add -A && git commit -m "SCRUM-11 Build the n8n execution link from N8N_PUBLIC_URL"
git push -u origin fix/SCRUM-11-n8n-execution-link
gh pr create                                      # tiêu đề + mô tả TIẾNG ANH
```

Trên Jira: kéo task sang **In Progress** khi bắt đầu, **Done** khi PR được merge (dán link PR vào task).

Trước khi mở PR, cả ba lệnh phải qua:

```bash
npx tsc -p tsconfig.json --noEmit
npx tsc -p ui/tsconfig.json --noEmit
npm test
```

| Thứ tự | Task | Khoảng | Ghi chú |
|---|---|---|---|
| 1 | SCRUM-11 Link "Execution trong n8n" | 30–45 phút | Nhỏ, có test |
| 2 | SCRUM-12 Dọn file rác | 30–60 phút | Đọc kỹ mục "Không được xoá" |
| 3 | SCRUM-20 CRUD video trong Thư viện | 2–3 giờ | Chờ API của Lâm (SCRUM-19) |

SCRUM-27 (RAG cho Research Agent) để sau buổi thi.

---

## 1. SCRUM-11: link "Execution trong n8n" dùng được qua domain

### Vấn đề

Nút **Execution trong n8n** (trang Lượt chạy) và nút **n8n** (Studio) mở một địa chỉ gắn cứng
`http://127.0.0.1:5689/...`. Ai vào Kinora qua `kinora.khobot247.cc` bấm vào sẽ hỏng.

Server đã có sẵn cách tính địa chỉ đúng nhưng chỉ dùng ở một chỗ:

| File | Dòng | Hiện tại |
|---|---|---|
| `scripts/ui-api.mjs` | ~59 | `/api/n8n/status` trả `editorUrl` = `N8N_PUBLIC_URL` nếu có, không thì `http://127.0.0.1:<port>` ✅ |
| `scripts/ui-generation-jobs.mjs` | ~129 | `job.executionUrl` ghép cứng `http://127.0.0.1:${n8nPort}` ❌ |
| `ui/runs.tsx` ~63, `ui/studio.tsx` ~314 | | Chỉ hiển thị `job.executionUrl`, **không cần sửa** |

n8n trên server **không mở ra Internet** (SCRUM-8). Vì vậy không có `N8N_PUBLIC_URL` thì link vẫn là
`127.0.0.1:5689`, dùng được khi mở SSH tunnel. Đó là hành vi đúng, đừng "sửa" thành domain khác.

### Cần làm

1. Viết **một** hàm dùng chung, ví dụ `n8nEditorUrl(n8nPort)` trong file mới `scripts/ui-n8n.mjs`:
   đọc `process.env.N8N_PUBLIC_URL`, bỏ dấu `/` ở cuối, mặc định `http://127.0.0.1:${n8nPort}`.
2. `scripts/ui-api.mjs` (`/api/n8n/status`) và `scripts/ui-generation-jobs.mjs` (`executionUrl`) cùng
   gọi hàm đó. Không còn chuỗi `http://127.0.0.1:${n8nPort}` nào khác trong hai file.
3. Test trong `scripts/ui-n8n.test.js`: không có biến → `127.0.0.1`; có `N8N_PUBLIC_URL=https://x.y/`
   → `https://x.y` (không còn `/` cuối). Nhớ trả lại `process.env` như cũ sau mỗi test.

### Prompt gợi ý

> Đọc `docs/tasks/THAI.md` mục SCRUM-11. Tạo `scripts/ui-n8n.mjs` export `n8nEditorUrl(n8nPort)`
> đọc `N8N_PUBLIC_URL` (bỏ `/` cuối, mặc định `http://127.0.0.1:${n8nPort}`). Dùng nó trong
> `/api/n8n/status` của `scripts/ui-api.mjs` và khi gán `job.executionUrl` trong
> `scripts/ui-generation-jobs.mjs`. Viết test vitest `scripts/ui-n8n.test.js`. Không sửa file trong `ui/`.
> Chạy `npm test` và hai lệnh `tsc`.

### Xong khi

- `editorUrl` và `executionUrl` đều đi qua hàm mới. Các chỗ `127.0.0.1` còn lại là kết nối **nội bộ**
  của server tới n8n (`n8nBase`, webhook, health check) và **giữ nguyên**.
- Test mới qua, CI xanh.
- Mô tả PR (tiếng Anh) ghi: link dùng `N8N_PUBLIC_URL`, mặc định vẫn là localhost cho SSH tunnel.

---

## 2. SCRUM-12: dọn file rác trong repo

### ⚠️ Không được xoá

| Đường dẫn | Lý do |
|---|---|
| `tmp-logo/`, `tmp-music/` | Thư mục **tạm có chủ đích** cho lệnh `/update-logo` và `/add-music` (xem `AGENTS.md`). Git chỉ giữ `.gitkeep`, nội dung đã bị `.gitignore`. |
| `.claude/`, `.cursor/rules/`, `.kiro/hooks/` | Cấu hình cho AI agent của cả nhóm. |
| `videos/`, `public/`, `load-templates/` | Dữ liệu và template thật. |

### Cần xem xét

| Đường dẫn | Có nơi nhắc tới | Gợi ý |
|---|---|---|
| `bresenham-explained.md`, `bresenham-explained.srt` | `docs/MOTION-DESK.md`, `scripts/build-bresenham-timing.py`, `.gitignore` | Là ví dụ cũ của Motion Desk. Chuyển vào `docs/examples/bresenham/` **và** sửa đường dẫn ở hai file đang nhắc tới; hoặc xoá cả cụm nếu nhóm trưởng đồng ý |
| `document.md` | Không ai nhắc | Đọc nội dung; còn giá trị thì chuyển vào `docs/`, không thì xoá |
| `huong-dan-su-dung.pdf` (168 KB) | Không ai nhắc | Chuyển vào `docs/` |
| `.kiro/skills/` (52 file) và `.cursor/skills/` (42 file) | `scripts/sync-agent-skills.mjs` | **Giữ nguyên.** Hai bản được sinh từ nguồn chung trong `docs/` (đã gộp ở PR #8) vì mỗi công cụ đọc thư mục riêng. Ghi một dòng giải thích vào PR là đủ |

Cách kiểm tra một file có đang được dùng không:

```bash
git grep -n "document.md" -- . ':!package-lock.json'
```

### Prompt gợi ý

> Đọc `docs/tasks/THAI.md` mục SCRUM-12. Với từng file trong bảng "Cần xem xét" (trừ `.kiro/skills`
> và `.cursor/skills`, giữ nguyên), chạy `git grep` để tìm nơi đang nhắc tới nó. Chuyển file còn giá trị vào
> `docs/` bằng `git mv` và sửa mọi đường dẫn trỏ tới nó. **Không** đụng vào mục "Không được xoá".
> Liệt kê từng file đã chuyển hoặc xoá kèm lý do. Chạy `npm test`.

### Xong khi

- `git ls-files | awk -F/ '{print $1}' | sort -u` ở gốc repo chỉ còn mã nguồn, cấu hình và tài liệu chính.
- `git grep` không còn đường dẫn nào trỏ tới file đã chuyển hoặc xoá.
- CI xanh. Mô tả PR có bảng: file, chuyển đi đâu hoặc xoá, vì sao.

---

## 3. SCRUM-20: đổi tên, xoá, dựng lại video trong Thư viện

**Bắt đầu khi** API của Lâm (SCRUM-19: `PATCH` / `DELETE` cho `/api/projects/:slug`) đã có trên `main`.
Hỏi Lâm đường dẫn và dữ liệu trả về trước. Trong lúc chờ, có thể làm giao diện với dữ liệu giả.

| File | Dùng để |
|---|---|
| `ui/library.tsx` | Khung xem video (`Viewer`), thêm các nút cạnh **Tải MP4** |
| `ui/api.ts` | `postJson(url, body, method)` đã hỗ trợ `PATCH` / `DELETE` |
| `ui/main.tsx` | Truyền vai trò người dùng vào `Library` (đã có `canEdit`; thêm `isAdmin` nếu cần) |
| `ui/auth.tsx` (~dòng 103, trang Thành viên) | Mẫu nút xoá hai bước `confirmDelete` → "Chắc chắn xoá?", làm giống hệt |

- **Đổi tên:** sửa tiêu đề tại chỗ, Enter lưu, Esc huỷ. Ai thấy: Admin, Biên tập viên.
- **Xoá:** bấm hai lần ("Xoá", rồi "Chắc chắn xoá?"), **không** dùng `window.confirm`. Ai thấy: chỉ Admin.
- **Dựng lại:** hiện trạng thái đang dựng. Ai thấy: Admin, Biên tập viên (ẩn với người chỉ xem).
- Sau mỗi thao tác gọi lại `/api/projects` để cập nhật danh sách.
- Kiểm tra trên khung điện thoại (DevTools, 390 px) và chạy `npm run audit:ui`, đính kèm ảnh vào PR.

---

## Viết mô tả PR (tiếng Anh)

Dùng mẫu có sẵn khi `gh pr create`. Ví dụ cho SCRUM-11:

```markdown
## What

Closes SCRUM-11. The "Execution in n8n" links were hard-coded to 127.0.0.1, so they broke for
anyone using Kinora through its domain. Both the status endpoint and the execution link now
use one helper that reads `N8N_PUBLIC_URL`, falling back to localhost for the SSH tunnel.

## How it was tested

- [x] `npx tsc -p tsconfig.json --noEmit` and `npx tsc -p ui/tsconfig.json --noEmit`
- [x] `npm test` (new tests in `scripts/ui-n8n.test.js`)
```

Chữ tiếng Việt (tên nút, đường dẫn) đặt trong dấu `` ` `` để kiểm tra tiếng Anh không báo đỏ.
