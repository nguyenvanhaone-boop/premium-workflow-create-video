# Quy trình vận hành nhóm Kinora

Áp dụng từ 29/10/2026 cho cả 5 thành viên. Tài liệu này nói **ai làm gì, làm theo thứ tự nào và
hệ thống chặn những gì**. Cách cài đặt máy để code xem [`CONTRIBUTING.md`](../CONTRIBUTING.md);
cách chạy bằng Docker và đưa lên domain xem [`DOCKER.md`](DOCKER.md).

```
 Jira (task) ──► nhánh riêng ──► Pull Request ──► CI + kiểm tra tiếng Anh ──► review & approve ──► nhóm trưởng merge ──► nhóm trưởng deploy
  SCRUM-12        fix/SCRUM-12-…   tiêu đề tiếng Anh    tự động, bắt buộc xanh     ≥ 1 người khác           chỉ qua PR             kinora.khobot247.cc
```

## 1. Thành viên và khu vực phụ trách

Theo [`BAO-CAO-PHAN-CONG.md`](BAO-CAO-PHAN-CONG.md) và [`.github/CODEOWNERS`](../.github/CODEOWNERS).

| Thành viên | GitHub | Khu vực | Vai trò thêm |
|---|---|---|---|
| Nguyễn Văn Hảo | `nguyenvanhaone-boop` | Pipeline API, bộ dựng video, phân quyền | **Nhóm trưởng**: review, merge, deploy, quản trị server |
| Nguyễn Ngọc Thái | `NgocThai-source` | AI agent trong n8n, giao diện | Review PR của nhóm trưởng |
| Nguyễn Hải Lâm | `nguyenhailamVKU-24IT` | Hạ tầng n8n, Docker, tài liệu, Thư viện | |
| Nguyễn Đức Duy | `NguyenDucDuy050` | Giọng đọc (TTS), nhận dạng giọng nói (STT) | |
| Lê Duy Khang | `LeDuyKhang2004` | Kiểm thử, giám sát, trang Lượt chạy | |

## 2. Công cụ dùng chung

| Công cụ | Dùng để | Ai truy cập |
|---|---|---|
| **Jira** (board *My Team*, mã `SCRUM`) | Giao việc, theo dõi tiến độ theo sprint | Cả nhóm |
| **GitHub** (`premium-workflow-create-video`, private) | Code, Pull Request, review, CI | Cả nhóm (quyền write), nhóm trưởng là admin |
| **Kinora** — https://kinora.khobot247.cc | Tạo video thật, xem thư viện | Cả nhóm, đăng nhập bằng tài khoản Kinora |
| **VPS** (Kamatera) | Chạy Kinora và n8n bằng Docker | **Chỉ nhóm trưởng** (SSH) |
| **n8n trên server** | Xem execution khi cần gỡ lỗi | Chỉ qua SSH tunnel, **không mở ra Internet** |

Mỗi người code trên máy mình với n8n và API key Gemini/Groq của riêng mình (`.env` không bao giờ
lên git). Server chỉ để chạy bản đã merge.

## 3. Làm một task từ đầu đến cuối

1. **Nhận task trên Jira.** Mở sprint hiện tại, kéo task của mình sang **In Progress**. Mỗi task có
   label `ngay-1`, `ngay-2` hoặc `backlog` và mô tả điều kiện "xong khi".
2. **Tạo nhánh từ `main` mới nhất**, tên có mã task:
   ```bash
   git switch main
   git pull
   git switch -c fix/SCRUM-12-ten-ngan      # feat/… cho tính năng, docs/… cho tài liệu, chore/… cho dọn dẹp
   ```
3. **Code và tự kiểm tra** đúng các bước CI sẽ chạy:
   ```bash
   npx tsc -p tsconfig.json --noEmit
   npx tsc -p ui/tsconfig.json --noEmit
   npm test
   ```
   Sửa `n8n/build-motion-agent.mjs` thì chạy `node n8n/build-motion-agent.mjs` và kiểm tra workflow
   trên n8n ở máy mình.
4. **Đẩy nhánh và mở Pull Request** vào `main`:
   ```bash
   git push -u origin fix/SCRUM-12-ten-ngan
   ```
   - **Tiêu đề và mô tả PR viết bằng tiếng Anh** (yêu cầu của môn). Bắt đầu tiêu đề bằng mã task,
     ví dụ `SCRUM-12 Keep failed resumes resumable`.
   - Điền mẫu PR: thay đổi gì, vì sao, đã kiểm tra thế nào. Mỗi PR chỉ một thay đổi.
   - Ở **Reviewers**, chọn người phụ trách khu vực mình sửa (GitHub tự gợi ý theo CODEOWNERS).
     PR của nhóm trưởng: chọn cả nhóm.
5. **Chờ kiểm tra tự động.** Ba kiểm tra phải xanh: `Node 22`, `Node 24` và
   `PR description in English`. Nếu kiểm tra tiếng Anh đỏ, bot sẽ comment liệt kê dòng còn tiếng
   Việt — sửa mô tả là nó tự chạy lại.
6. **Review.** Người review mở tab **Files changed → Review changes**, chọn **Approve** (đồng ý) hoặc
   **Request changes** (kèm lý do). Chọn *Comment* thì **không** được tính là duyệt.
7. **Trả lời góp ý.** Sửa code hoặc trả lời từng góp ý, rồi bấm **Resolve conversation**. Còn góp ý
   chưa resolve thì chưa merge được. Push thêm code sau khi được approve sẽ làm approve cũ mất hiệu
   lực — cần duyệt lại.
8. **Nhóm trưởng merge.** Đủ điều kiện thì nhóm trưởng tích *Merge without waiting for requirements
   to be met (bypass rules)* và bấm **Merge pull request**. Ô này chỉ bỏ qua quy tắc "chỉ nhóm
   trưởng merge"; các điều kiện ở bước 5–7 vẫn bắt buộc.
9. **Đóng task.** Chuyển task Jira sang **Done** và dán link PR vào task.

### Khi PR bị xung đột với `main`

Người mở PR tự xử lý trên nhánh của mình:

```bash
git switch fix/SCRUM-12-ten-ngan
git pull origin main          # sửa các file báo conflict, rồi:
git add .
git commit
git push
```

CI chạy lại, và người review duyệt lại nếu code thay đổi.

## 4. Những gì GitHub chặn cứng

Cài bằng hai ruleset trong **Settings → Rules → Rulesets**; áp dụng cho cả nhóm trưởng.

| Quy tắc | Ruleset | Áp dụng |
|---|---|---|
| Không push thẳng lên `main`, mọi thay đổi qua PR | Bảo vệ main | Mọi người |
| CI `Node 22`, `Node 24` và `PR description in English` phải xanh | Bảo vệ main | Mọi người |
| Ít nhất 1 approve từ người khác (không tự duyệt PR của mình) | Bảo vệ main | Mọi người |
| Mọi góp ý phải được resolve | Bảo vệ main | Mọi người |
| Cấm force-push và cấm xoá `main` | Bảo vệ main | Mọi người |
| Chỉ nhóm trưởng merge, và chỉ qua PR | Chỉ nhóm trưởng merge | Thành viên bị chặn; admin được bỏ qua khi merge PR |

Vì vậy: **PR của thành viên** do nhóm trưởng duyệt và merge; **PR của nhóm trưởng** cần ít nhất một
thành viên approve rồi nhóm trưởng mới merge.

## 5. Đưa bản mới lên server (chỉ nhóm trưởng)

`main` luôn phải ở trạng thái chạy được; nhóm trưởng quyết định khi nào cập nhật server.

1. Chọn thời điểm không có ai đang tạo video (trang **Lượt chạy** không có lượt đang chạy).
2. Cập nhật mã nguồn trong `/opt/kinora` trên VPS về đúng `main`.
3. Dựng lại và khởi động:
   ```bash
   cd /opt/kinora
   docker compose up -d --build
   ```
   Bước này dựng lại giao diện, nạp lại workflow n8n từ repo và giữ nguyên dữ liệu (lượt chạy, tài
   khoản, video).
4. Kiểm tra https://kinora.khobot247.cc đăng nhập được và tạo thử một video ngắn.

Cấu hình riêng của server (domain, giới hạn tài nguyên, cổng n8n) nằm trong
`/opt/kinora/docker-compose.override.yml` trên VPS và **không commit lên git**.

**Không sửa tay trên server** mà không có PR tương ứng, và **không sửa workflow trong n8n của
server**: mỗi lần deploy, workflow được nạp lại từ thư mục `n8n/` và mọi chỉnh sửa trên web sẽ mất.

## 6. Tài khoản và quyền trong Kinora

| Vai trò | Được làm |
|---|---|
| **Admin** | Mọi thứ, cộng quản lý thành viên ở trang **Thành viên** |
| **Biên tập** | Tạo video, duyệt kịch bản, chạy tiếp lượt lỗi |
| **Xem** | Xem thư viện, lượt chạy và tải video |

- Đổi mật khẩu: menu tài khoản ở góc phải trên.
- Quên mật khẩu: báo nhóm trưởng để đặt lại.
- Tài khoản Kinora và tài khoản n8n là hai hệ thống riêng.

## 7. n8n trên server

n8n **không mở ra Internet** (webhook từng bị gọi được từ bên ngoài, xem Jira). Kinora gọi n8n qua
mạng nội bộ Docker. Nhóm trưởng xem execution bằng SSH tunnel:

```bash
ssh -N -L 4174:127.0.0.1:4174 -L 5689:127.0.0.1:5690 root@<IP VPS>
```

rồi mở http://127.0.0.1:5689. Thành viên gỡ lỗi workflow trên n8n ở máy mình.

## 8. PR không merge được — xem nhanh

| Thông báo trên PR | Nguyên nhân | Cách xử lý |
|---|---|---|
| *At least 1 approving review is required* | Chưa ai **Approve** (chọn *Comment* không tính) | Nhờ reviewer chọn **Approve** |
| *Required status check … is expected* | Kiểm tra chưa chạy (PR mở trước khi có kiểm tra) | Sửa tiêu đề hoặc mô tả PR, hoặc push thêm một commit |
| `PR description in English` đỏ | Tiêu đề/mô tả còn tiếng Việt | Viết lại bằng tiếng Anh theo comment của bot |
| `Node 22` / `Node 24` đỏ | Lỗi type check hoặc test | Bấm **Details**, sửa, push lại |
| *Conversation must be resolved* | Còn góp ý chưa resolve | Trả lời hoặc sửa rồi **Resolve conversation** |
| *Cannot update this protected ref* (thành viên) | Chỉ nhóm trưởng merge | Bình thường — báo nhóm trưởng |
| *This branch has conflicts* | `main` đã đổi cùng chỗ | Làm theo mục "Khi PR bị xung đột" |

## 9. Không được làm

- Push thẳng lên `main`, force-push, hoặc xoá nhánh của người khác.
- Commit `.env`, API key, mật khẩu, database n8n hay video đã render.
- Dùng tài khoản GitHub, Jira hoặc Kinora của người khác. Làm thay ai thì dùng tài khoản của mình
  và ghi rõ "làm thay … vì …" trong PR và task Jira.
- Merge PR của chính mình khi chưa có người khác approve.
- Mở lại n8n ra Internet khi webhook chưa có khoá bí mật.
