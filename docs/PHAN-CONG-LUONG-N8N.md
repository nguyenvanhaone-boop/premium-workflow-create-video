# Phân công 16 luồng n8n của Kinora

Pipeline video của Kinora gồm **16 workflow n8n**: 1 luồng điều phối (00), 14 luồng con (01–12, 14, 15)
và 1 luồng xử lý lỗi (13). Mỗi thành viên phụ trách ít nhất **3 luồng**; Thái có thêm luồng 15 (RAG). Tất cả sinh từ
`n8n/build-motion-agent.mjs`; không sửa JSON bằng tay, không sửa trong editor n8n.

Người phụ trách hiện ở bốn chỗ trong n8n:

- **Tên workflow**, ví dụ `Kinora · 01 Tiếp nhận & kiểm tra — Thái`.
- **Tag**: `kinora` và tên người phụ trách (lọc danh sách workflow theo người).
- **Ghi chú ở góc trên bên trái** mỗi canvas: người phụ trách, mục đích, vào, ra, luồng nào gọi nó,
  nó gọi luồng và API nào, số node ghi sự kiện.
- **Toàn cảnh** (`Kinora · Toàn cảnh (chỉ để xem)`): mỗi luồng nằm trên một ghi chú màu của người
  phụ trách; hàng đầu là chú thích màu của 5 thành viên.

Số node tính cả node AI con (model, parser, tool), không tính sticky note. Bài kiểm tra
`scripts/n8n-ownership.test.js` so bảng này với JSON đã sinh, nên số node luôn đúng.

## 1. Bảng phân công

| Thành viên | Mã | Luồng | Mục đích | Số node | Vào | Ra |
|---|---|---|---|---|---|---|
| Hảo | 00 | Điều phối | Nhận webhook từ Kinora, gọi 13 luồng con theo thứ tự, giữ hai vòng viết lại (Critic chưa đạt, người duyệt yêu cầu viết lại) và nhánh chạy tiếp từ bước giọng đọc. | 21 | Webhook `motion-agent-generate`: `{jobId, slug, content, documents, templateId, options, callbackUrl, pipelineUrl, runnerToken, resume?}` | Không trả dữ liệu; lỗi ở luồng con nào thì n8n chạy 13 |
| Hảo | 05 | Người duyệt kịch bản | Lưu `script.json`, gửi kịch bản cho Kinora, chờ người duyệt (Wait ≥ 30 phút); Switch rẽ 4 nhánh: duyệt, viết lại, hết giờ (dừng), quá 8 lượt viết (dừng); ghi sự kiện mỗi nhánh. | 15 | `{script, critique, attempt}` | `{approved, feedback}` |
| Hảo | 13 | Xử lý lỗi | Error Workflow của 00: phân loại lỗi (hết quota/429, quá thời gian, Kinora từ chối, dừng có chủ đích, lỗi node), báo Kinora đánh dấu job lỗi, ghi sự kiện theo từng loại. | 11 | Dữ liệu Error Trigger `{execution, workflow}` | Gọi `/api/n8n/execution-failed` |
| Thái | 01 | Tiếp nhận & kiểm tra | Kiểm tra trường bắt buộc, brief ≥ 20 ký tự, template, URL, dữ liệu chạy tiếp; chuẩn hoá tuỳ chọn (giá trị lạ → mặc định, có cảnh báo); sai thì báo Kinora lý do rồi dừng. | 11 | `{body, executionId}` | `{job}` |
| Thái | 02 | Nghiên cứu & dàn ý | Lưu context, Research & Plan Agent tìm trong tài liệu đính kèm (tool pgvector, chỉ các đoạn của job này) và tra Wikipedia, lập dàn ý, chọn dạng video, lưu `plan.json`. | 14 | job | `{plan}` |
| Thái | 03 | Viết kịch bản | Chia dàn ý thành từng phần, Script Writer viết từng phần theo ngân sách số từ, gom lại, cảnh báo lệch thời lượng. | 12 | `{plan, feedback, attempt}` | `{script, wordCount, lengthWarning}` |
| Lâm | 04 | Kiểm duyệt | Critic Agent chấm 0–10, cổng chất lượng quyết định viết lại hay chuyển người duyệt. | 10 | `{plan, script, wordCount, lengthWarning, attempt}` | `{script, critique, attempt, passed, feedback}` |
| Lâm | 06 | Giọng đọc | Chia lời đọc thành phần ≤ 180 từ, Gemini TTS có model dự phòng, lưu voice từng phần, bỏ qua phần đã có. | 12 | `{script, doneParts}` | `{parts}` |
| Lâm | 07 | Phụ đề & timeline | Groq Whisper lấy mốc thời gian từng từ, Kinora ghép audio và timeline. | 11 | `{script, doneParts, parts}` | `{timeline}` |
| Duy | 08 | Căn thời gian cảnh | Kiểm tra transcript, đặt cảnh vào chỗ lời đọc của nó, nới cảnh quá ngắn bằng khung hình cảnh bên cạnh, cảnh báo cảnh quá dài, dừng khi vẫn còn cảnh quá ngắn. | 14 | `{script, timeline}` | `{scenes, totalFrames, duration}` |
| Duy | 09 | Ảnh minh hoạ | Chọn cảnh cần ảnh (bỏ qua khi không cảnh nào cần), báo tiến độ, tìm ảnh, đếm cảnh thiếu ảnh, ghi cảnh báo khi thiếu hay dịch vụ ảnh lỗi. | 11 | `{visuals}` | `{media}` |
| Duy | 10 | Director | Director Agent chọn dạng cảnh và viết dữ liệu hình, 6 cảnh một lượt, theo luật từng phong cách. | 12 | `{scenes, format, demo}` | `{visuals}` |
| Khang | 11 | Dựng spec | Kiểm tra dữ liệu ba bước trước, ghép `spec.json`, kiểm tra spec bằng đúng luật Kinora dùng khi render rồi mới lưu; sai thì dừng với danh sách lỗi. | 13 | `{timing, visuals, media, title}` | `{slug}` |
| Khang | 12 | Render | Bắt đầu render Remotion, hỏi trạng thái mỗi 5 giây, báo video hoàn tất hoặc dừng có lỗi. | 11 | job | `{status}` |
| Thái | 15 | Nạp tài liệu (RAG) | Lấy toàn văn tài liệu đính kèm từ Kinora, chia đoạn 1.200 ký tự, tạo embedding Gemini, lưu vào `document_chunks` (pgvector) gắn `job_id`; dọn đoạn cũ hơn 7 ngày. Không có tài liệu thì bỏ qua; nạp lỗi chỉ ghi cảnh báo. | 16 | job (`job.documents` = số file) | `{documents, chunks}` |
| Khang | 14 | Báo tiến độ | Kiểm tra báo cáo (stage hợp lệ, % theo stage khi thiếu, status), gửi về Studio, ghi sự kiện; Kinora không nhận thì chỉ ghi cảnh báo. | 9 | `{stage, progress?, message, status?}` | `{ok}` |

Trước khi chia lại (tháng 12/2026), năm luồng nhỏ chỉ có 2–5 node: 01 (3), 05 (5), 08 (3), 09 (3),
11 (4), 13 (2), 14 (3). Phần thêm vào là logic thật: kiểm tra đầu vào, nhánh lỗi có lý do rõ ràng,
Switch theo kết quả và ghi sự kiện vào cơ sở dữ liệu.

## 2. Luồng nào gọi luồng nào

```mermaid
flowchart LR
    K([Kinora Studio]) -->|webhook| F00

    subgraph Hao["Hảo"]
        F00["00 Điều phối<br/>Hảo"]
        F05["05 Người duyệt kịch bản<br/>Hảo"]
        F13["13 Xử lý lỗi<br/>Hảo"]
    end
    subgraph Thai["Thái"]
        F01["01 Tiếp nhận & kiểm tra<br/>Thái"]
        F02["02 Nghiên cứu & dàn ý<br/>Thái"]
        F03["03 Viết kịch bản<br/>Thái"]
        F15["15 Nạp tài liệu (RAG)<br/>Thái"]
    end
    subgraph Lam["Lâm"]
        F04["04 Kiểm duyệt<br/>Lâm"]
        F06["06 Giọng đọc<br/>Lâm"]
        F07["07 Phụ đề & timeline<br/>Lâm"]
    end
    subgraph Duy["Duy"]
        F08["08 Căn thời gian cảnh<br/>Duy"]
        F09["09 Ảnh minh hoạ<br/>Duy"]
        F10["10 Director<br/>Duy"]
    end
    subgraph Khang["Khang"]
        F11["11 Dựng spec<br/>Khang"]
        F12["12 Render<br/>Khang"]
        F14["14 Báo tiến độ<br/>Khang"]
    end

    F00 -->|1| F01
    F00 -->|2| F15
    F00 -->|2b| F02
    F15 -. document_chunks .-> F02
    F00 -->|3| F03
    F00 -->|4| F04
    F00 -->|5| F05
    F00 -->|6| F06
    F00 -->|7| F07
    F00 -->|8| F08
    F00 -->|9| F10
    F00 -->|10| F09
    F00 -->|11| F11
    F00 -->|12| F12
    F04 -. chưa đạt: viết lại .-> F03
    F05 -. yêu cầu viết lại .-> F03
    F00 -. lỗi bất kỳ .-> F13
    F01 & F02 & F03 & F06 & F07 & F09 & F10 & F12 & F15 --> F14
    F14 -->|/api/generation/:job/event| K
    F13 -->|/api/n8n/execution-failed| K
```

00 gọi các luồng con bằng node *Execute Workflow* theo ID cố định và chờ từng luồng trả kết quả.
Vòng viết lại nằm trong 00: node **Quality Gate** (sau 04) và **Approved?** (sau 05) quay về
**Prepare Writer Input** rồi gọi lại 03. Lượt chạy tiếp (Kinora "Chạy tiếp") đi thẳng từ 01 sang 06, bỏ qua cả 15.
10 Director chạy trước 09 Ảnh minh hoạ vì 09 cần dữ liệu hình của Director để biết cảnh nào cần ảnh.

## 3. Ghi sự kiện vào Postgres

Mỗi luồng con và luồng 13 ghi một dòng vào bảng `pipeline_events` ở các điểm chính (nhận job, từ
chối, gửi duyệt, duyệt/viết lại/hết giờ, căn thời gian xong, thiếu ảnh, spec lỗi, báo tiến độ, từng
loại lỗi…), qua credential n8n `kinoraPostgres` (tên `Kinora Postgres`, kiểu Postgres):

| Cột | Giá trị |
|---|---|
| `job_id` | id job Kinora (trống ở luồng 13, vì Error Trigger không có job) |
| `workflow` | mã luồng: `01-intake`, `05-approval`, `13-errors`… |
| `owner` | người phụ trách luồng |
| `stage` | stage của Kinora (`setup`, `planner`, `teller`, `review`, `audio`, `transcribe`, `spec`, `render`) |
| `level` | `info`, `warn` hoặc `error` |
| `message` | nội dung sự kiện, tiếng Việt, tối đa 2.000 ký tự |
| `node` | node mà sự kiện nói tới (ở luồng 13 là node lỗi) |

Node Postgres dùng thao tác **Insert** với cột ánh xạ sẵn (giá trị là tham số, không ghép chuỗi
SQL), chạy một lần mỗi điểm (`executeOnce`) và đặt **On Error → Continue**: chưa có cơ sở dữ liệu,
sai mật khẩu hay cơ sở dữ liệu ngừng chạy thì node đó trả lỗi làm dữ liệu ra, luồng vẫn chạy tiếp và
video vẫn được dựng. Vì vậy node đứng sau một node ghi sự kiện luôn đọc dữ liệu từ node có tên
(`$('...')`), không đọc `$json`; bài kiểm tra chặn điều này.

Xem sự kiện của một job:

```sql
SELECT created_at, workflow, owner, level, message
FROM pipeline_events
WHERE job_id = '<job id>'
ORDER BY id;
```

## 4. RAG: tài liệu người dùng đính kèm

Brief gửi cho n8n chỉ giữ tối đa 8.000 ký tự (mô tả và một đoạn rút gọn của mỗi file). Toàn văn
(tối đa 5 file, mỗi file 40.000 ký tự) nằm trong bộ nhớ Kinora, n8n lấy qua
`GET /api/pipeline/:job/documents` (cần runner token). Luồng 15 chia đoạn, tạo embedding bằng
`models/gemini-embedding-001` và lưu vào bảng `document_chunks` của cơ sở dữ liệu `kinora` (extension
pgvector, image `kinora-postgres:17`). Trong 02, tool **Tìm trong tài liệu** (Postgres PGVector Store,
chế độ tool) tìm 6 đoạn gần nhất, lọc `metadata->>'job_id'` theo job đang chạy, nên agent không bao giờ
đọc tài liệu của người khác.

Xem các đoạn đã nạp của một job:

```sql
SELECT metadata->>'file' AS file, left(text, 80) AS doan
FROM document_chunks
WHERE metadata->>'job_id' = '<job id>';
```

## 5. Sửa một luồng

1. Sửa phần của luồng đó trong `n8n/build-motion-agent.mjs` (mỗi luồng một khối, đầu khối ghi tên
   người phụ trách; mục đích, vào, ra nằm trong `FLOW`).
2. `node n8n/build-motion-agent.mjs` để sinh lại JSON, rồi `npx vitest --run`.
3. Commit cả generator lẫn JSON đã sinh, mở Pull Request và thêm người phụ trách luồng vào Reviewers.
