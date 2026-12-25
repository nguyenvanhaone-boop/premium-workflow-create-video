# Học luồng n8n của Kinora — tài liệu ôn vấn đáp

Tài liệu chung cho cả 5 thành viên. Mỗi người **đọc mục 1–4 để hiểu toàn hệ thống**, rồi **học kỹ
phần của mình ở mục 6**. Khi thầy hỏi phần của người khác, ít nhất phải nói được luồng đó làm gì và
nối với luồng mình ra sao.

Mọi tên node, tham số và con số trong tài liệu lấy từ code thật: [`n8n/build-motion-agent.mjs`](../n8n/build-motion-agent.mjs)
(sinh ra luồng điều phối [`n8n/motion-agent-workflow.json`](../n8n/motion-agent-workflow.json), luồng xử lý lỗi
và các luồng con trong [`n8n/subworkflows/`](../n8n/subworkflows/)).

---

## 1. Từ ngữ dùng chung

| Từ thầy dùng | Trong n8n | Ví dụ ở Kinora |
|---|---|---|
| **Luồng** | **Workflow** — có trigger riêng, chạy độc lập | `Kinora · 00 Điều phối`, `Kinora · 06 Giọng đọc` |
| **Step** | **Node** — một bước xử lý trong workflow | `Validate Job Input`, `Gemini TTS` |
| Nhánh | Đường đi sau node **IF** | `Quality Gate` đúng → đi tiếp, sai → viết lại |
| Vòng lặp | Node **Loop / Split in Batches** hoặc nối ngược | `Writer Parts`, vòng chờ render |
| Luồng con | Workflow được gọi bằng node **Execute Workflow** | 01–12, 14 và 15, gọi từ `00 Điều phối` (mục 5) |

Các loại node Kinora dùng:

| Loại node | Số lượng | Dùng để |
|---|---|---|
| Code | 41 | Xử lý dữ liệu bằng JavaScript: kiểm tra, chia đoạn, tính thời gian; node `Return` cuối mỗi luồng con |
| Postgres | 40 | Ghi sự kiện vào `pipeline_events` (39 node Insert) và dọn đoạn tài liệu cũ ở luồng 15 |
| Execute Workflow | 23 | Luồng điều phối gọi 13 luồng con; các luồng con gọi `14 Báo tiến độ` |
| IF / Switch | 22 / 2 | Rẽ nhánh; Switch 4 nhánh ở 05 và phân loại lỗi ở 13 |
| HTTP Request | 18 | Gọi Kinora (lưu file, lấy tài liệu, báo tiến độ, render), gọi Gemini TTS, Groq Whisper |
| Execute Workflow Trigger | 14 | Node `Start` của mỗi luồng con: nhận `job` và `data` |
| Stop and Error | 8 | Dừng có lý do rõ ràng (luồng 13 nhận ra theo tiền tố) |
| Loop (Split in Batches) | 4 | Lặp qua từng phần kịch bản, từng đoạn audio (TTS, rồi STT), từng nhóm cảnh |
| Wait | 2 | Chờ người duyệt; chờ 5 giây giữa các lần hỏi trạng thái render |
| AI Agent | 1 | Research & Plan Agent — tự quyết định khi nào gọi tool tìm tài liệu và Wikipedia |
| Basic LLM Chain | 3 | Script Writer, Critic Agent, Director Agent |
| Structured Output Parser | 4 | Bắt LLM trả JSON đúng schema |
| Google Gemini Chat Model | 12 | Mỗi luồng có AI giữ model riêng: chính, dự phòng, sửa JSON (Director dùng 3.6 Flash) |
| Postgres PGVector Store | 2 | RAG: luồng 15 nạp đoạn tài liệu (Insert), luồng 02 dùng làm tool tìm kiếm |
| Embeddings Google Gemini | 2 | Biến đoạn văn và câu hỏi thành vector (`gemini-embedding-001`) |
| Default Data Loader / Recursive Text Splitter | 1 / 1 | Luồng 15: đọc chữ của từng file và chia đoạn 1.200 ký tự |
| Webhook / Error Trigger | 1 / 1 | Nhận yêu cầu / nhận lỗi ở luồng 13 |

---

## 2. Bức tranh tổng thể

```
Người dùng gõ chủ đề trên Kinora Studio
        │  POST webhook (jobId, slug, nội dung, tuỳ chọn, callbackUrl, pipelineUrl, runnerToken)
        ▼
┌────────────────────────── Kinora · 00 Điều phối ───────────────────────────┐
│ 01 Tiếp nhận → 02 Nghiên cứu → 03 Viết ⇄ 04 Kiểm duyệt → 05 Người duyệt    │
│   (chưa đạt hoặc bị từ chối thì quay lại 03 kèm góp ý)                     │
│ → 06 Giọng đọc → 07 Phụ đề → 08 Căn thời gian → 10 Director → 09 Ảnh       │
│ → 11 Dựng spec → 12 Render         (luồng nào cũng gọi 14 Báo tiến độ)     │
└────────────────────────────────────────────────────────────────────────────┘
        │  mỗi bước gọi ngược Kinora: lưu file, báo tiến độ, xin render
        ▼
Kinora lưu file, dựng video bằng Remotion → MP4 trong Thư viện

Lỗi ở bất kỳ luồng con nào ─► 00 dừng theo ─► 13 Xử lý lỗi ─► đánh dấu lượt chạy thất bại
```

**Chia việc giữa n8n và Kinora:** n8n giữ phần "suy nghĩ" (agent, prompt, gọi API AI, rẽ nhánh,
chờ duyệt). Kinora giữ phần "tay chân" (lưu file, chuyển định dạng audio bằng ffmpeg, render video,
giao diện, tài khoản). Hai bên nói chuyện qua HTTP; mỗi request từ n8n mang **runner token** của
lượt chạy nên người ngoài không giả mạo được.

**Ba cơ chế chạy xuyên suốt:**
- **Báo tiến độ:** các node `Report: …` gọi luồng `14 Báo tiến độ`, gửi `{stage, progress, message}` về
  Kinora → trang Lượt chạy cập nhật. Báo lỗi không làm dừng pipeline (`onError: continue`).
- **Hồ sơ job:** luồng 01 kiểm tra yêu cầu và trả về `job` (slug, template, tuỳ chọn, token, ID lượt chạy
  của luồng điều phối). Mọi luồng con nhận `job` cùng `data` của bước mình ở node `Start`, trả kết
  quả ở node `Return`. Luồng con gửi ID lượt chạy của **luồng điều phối** cho Kinora, không phải ID
  của chính nó, để nút "Execution trong n8n" luôn mở đúng lượt chạy.
- **Thử lại:** node gọi Kinora và gọi AI đặt `retryOnFail`, tối đa 3 lần, cách nhau 5 giây.
- **Giới hạn:** cả execution tối đa 24 giờ; render có timeout riêng (SCRUM-13).

---

## 3. Sáu giai đoạn và các step hiện tại

Sáu giai đoạn dưới đây là cách nhóm step trước khi tách; tên node giữ nguyên, nay mỗi step nằm
trong luồng con tương ứng ở mục 5 (ví dụ `Validate Job Input` ở 01, `Gemini TTS` ở 06).

### 01 · Tiếp nhận & nghiên cứu — 10 node
| # | Step | Loại | Làm gì |
|---|---|---|---|
| 1 | Motion Desk Trigger | Webhook | Nhận yêu cầu từ Kinora, trả lời ngay (`onReceived`) để Kinora không phải chờ |
| 2 | Validate Job Input | Code | Kiểm tra đủ trường, slug hợp lệ; cắt nội dung còn 8.000 ký tự; tính số chương (`ceil(thời lượng/60)`) và số từ mục tiêu (2,35–2,85 từ/giây) |
| 3 | Resume? | IF | Lượt "Chạy tiếp" có sẵn kịch bản đã duyệt → nhảy thẳng sang giai đoạn 04 |
| 4 | Load Approved Script | Code | Lấy kịch bản cũ và danh sách đoạn audio đã thu |
| 5 | Save Context | HTTP | Lưu nội dung gốc thành `context.txt` |
| 6 | Report: Planner | HTTP | Báo "đang nghiên cứu" |
| 7 | Research & Plan Agent | AI Agent | Hiểu yêu cầu, **tự quyết định gọi Wikipedia** khi cần dữ kiện (tối đa 8 vòng suy nghĩ), lập dàn ý |
| 8 | Wikipedia | Tool | Công cụ tra cứu agent được phép dùng |
| 9 | Plan Schema | Output Parser | Bắt agent trả JSON: `topic, audience, angle, keyFacts, outline[]` |
| 10 | Save Plan | HTTP | Lưu `plan.json` |

### 02 · Viết & kiểm duyệt — 12 node
| # | Step | Loại | Làm gì |
|---|---|---|---|
| 1 | Prepare Writer Input | Code | Đếm lần viết (`$runIndex + 1`), gắn góp ý từ Critic hoặc từ người duyệt |
| 2 | Report: Writer | HTTP | Báo "đang viết (lần N)" |
| 3 | Split Writing Plan | Code | Chia dàn ý thành từng phần để viết video dài |
| 4 | Writer Parts | Loop | Lặp qua từng phần |
| 5 | Script Writer | LLM Chain | Viết lời thoại cho phần đó |
| 6 | Script Schema | Output Parser | Bắt trả JSON cảnh `{type, narration}` |
| 7 | Collect Script | Code | Ghép các phần, đếm từ, cảnh báo nếu quá dài/ngắn |
| 8 | Critic Agent | LLM Chain | Chấm 0–10, nêu vấn đề, nội dung nhạy cảm, hướng sửa |
| 9 | Critique Schema | Output Parser | `score, sensitive, issues[], suggestion` |
| 10 | Package Draft | Code | **Đạt** khi điểm ≥ 7, không nhạy cảm, độ dài ổn — hoặc đã viết 2 lần |
| 11 | Quality Gate | IF | Đạt → giai đoạn 03; chưa đạt → góp ý |
| 12 | Critic Feedback | Code | Soạn góp ý ("Critic chấm X/10…") → quay lại step 1 |

### 03 · Người duyệt kịch bản (human-in-the-loop) — 10 node
| # | Step | Loại | Làm gì |
|---|---|---|---|
| 1 | Save Script | HTTP | Lưu `script.json` kèm nhận xét Critic |
| 2 | Request Human Approval | HTTP | Gửi kịch bản và **resume URL** cho Kinora → Studio hiện màn duyệt |
| 3 | Wait for Approval | Wait (webhook) | n8n **tạm dừng** đến khi Kinora gọi resume URL; tối đa `max(30, thời lượng/30)` phút |
| 4 | Approved? | IF | `decision === 'approve'` → đi tiếp; ngược lại → step 5 |
| 5 | Human Feedback | Code | Hết giờ → báo lỗi "Hết thời gian chờ duyệt"; bị từ chối → chuyển góp ý của người về giai đoạn 02 |
| 6 | Approved Script | Code | Lấy kịch bản đã duyệt |
| 7 | Script For Audio | Code | Điểm vào chung của giai đoạn 04 (cả lượt mới lẫn lượt chạy tiếp) |
| 8–10 | 3 model Gemini | Chat Model | `gemini-3.5-flash-lite` (chính, nhiệt độ 0,6) · `gemini-3.1-flash-lite` (**dự phòng** khi lỗi 429/503) · `gemini-flash-lite-latest` (**sửa JSON** hỏng, nhiệt độ 0) — chia tải vì quota miễn phí tính theo từng model |

### 04 · Giọng đọc & phụ đề — 14 node
| # | Step | Loại | Làm gì |
|---|---|---|---|
| 1 | Report: Audio | HTTP | Báo "đang thu giọng" |
| 2 | Split Audio | Code | Chia lời thoại thành đoạn 140–180 từ, cắt ở cuối câu |
| 3 | Audio Parts | Loop | Lặp từng đoạn |
| 4 | Part Already Saved? | IF | Lượt chạy tiếp: bỏ qua đoạn đã có (tiết kiệm quota) |
| 5 | Build TTS Request | Code | Tạo request: giọng đọc đã chọn, văn bản |
| 6 | Gemini TTS | HTTP | `gemini-3.1-flash-tts-preview` → audio PCM; lỗi thì sang nhánh dự phòng |
| 7 | Has Audio? | IF | Kiểm tra thật sự có audio trả về |
| 8 | Gemini TTS (fallback) | HTTP | `gemini-3.8-flash-lite-tts` |
| 9 | Save Voice | HTTP | Kinora đổi PCM/WAV → MP3 bằng ffmpeg, lưu `voice.mp3` |
| 10 | Report: Transcribe | HTTP | Báo "đang căn nhịp" |
| 11 | Download Voice | HTTP | Lấy lại file MP3 vừa lưu |
| 12 | Groq Whisper STT | HTTP | `whisper-large-v3-turbo`, lấy **timestamp từng từ** |
| 13 | Save Timeline | HTTP | Lưu `timeline.json` |
| 14 | Join Audio & Timeline | HTTP | Video dài: ghép các đoạn, dời timestamp cho khớp |

> Vì sao đã có TTS còn cần STT? TTS chỉ trả audio, không cho biết từ nào được đọc lúc nào. Whisper
> nghe lại audio và trả thời điểm từng từ → dùng để căn cảnh và hiện phụ đề đúng nhịp.

### 05 · Timing & dàn cảnh — 9 node
| # | Step | Loại | Làm gì |
|---|---|---|---|
| 1 | Compute Scene Timing | Code | Ghép lời thoại từng cảnh với timestamp thật → mỗi cảnh bắt đầu/kết thúc ở frame nào (30 fps) |
| 2 | Report: Director | HTTP | Báo "đang dàn cảnh" |
| 3 | Split Visual Scenes | Code | Chia cảnh thành nhóm |
| 4 | Visual Parts | Loop | Lặp từng nhóm |
| 5 | Director Agent | LLM Chain | Chọn tiêu đề, nhãn, số liệu nổi bật, minh hoạ (`none`/`scanline`) cho từng cảnh |
| 6 | Visual Schema | Output Parser | Bắt trả đúng cấu trúc hình ảnh |
| 7 | Collect Visuals | Code | Gộp kết quả các nhóm |
| 8 | Assemble & Validate Spec | Code | Lắp `spec.json`; kiểm tra các cảnh liền nhau, tổng frame khớp |
| 9 | Save Spec | HTTP | Lưu `spec.json` |

### 06 · Render & kết quả — 7 node
| # | Step | Loại | Làm gì |
|---|---|---|---|
| 1 | Start Render | HTTP | Kinora kiểm tra spec, chạy Remotion ở nền |
| 2 | Wait 5s | Wait | Chờ 5 giây |
| 3 | Read Render Status | HTTP | Hỏi trạng thái render |
| 4 | Still Rendering? | IF | Còn chạy → quay lại step 2 (có giới hạn số vòng — SCRUM-13) |
| 5 | Render Passed? | IF | Thành công hay lỗi |
| 6 | Report: Video Ready | HTTP | Báo `passed` → video vào Thư viện |
| 7 | Render Failed | Stop and Error | Dừng với lỗi rõ ràng → kích hoạt Error Handler |

### Luồng thứ hai: Kinora · Error Handler — 2 node
| # | Step | Loại | Làm gì |
|---|---|---|---|
| 1 | On Pipeline Error | Error Trigger | Chạy khi workflow chính lỗi (cấu hình `errorWorkflow` trong settings) |
| 2 | Mark Job Failed | HTTP | Gửi `executionId`, node lỗi, thông báo lỗi về Kinora → lượt chạy chuyển "Lỗi", mở khoá cho người khác |

---

## 4. Bốn câu ai cũng phải trả lời được

1. **Vì sao viết workflow bằng code thay vì kéo thả?** — Prompt, schema và cách nối node nằm trong
   git: review được qua Pull Request, ai sửa gì có lịch sử, sinh lại y hệt trên máy khác/server.
2. **Agent khác LLM Chain chỗ nào?** — LLM Chain gọi model một lần theo prompt cố định. Agent được
   trao tool và **tự quyết định** gọi tool nào, bao nhiêu lần (Research Agent tự tra Wikipedia).
3. **Human-in-the-loop làm thế nào?** — Node Wait dạng webhook: n8n lưu trạng thái execution và
   dừng; Kinora hiện kịch bản; người bấm duyệt → Kinora gọi resume URL → n8n chạy tiếp từ đúng chỗ.
4. **Pipeline lỗi giữa chừng thì sao?** — Node thử lại 3 lần; vẫn lỗi thì Error Handler báo Kinora;
   nếu kịch bản đã được duyệt, người dùng bấm **Chạy tiếp** để làm lại từ bước giọng đọc, bỏ qua các
   đoạn audio đã có.

---

## 5. 16 luồng, mỗi người ít nhất 3 luồng

Pipeline được tách thành **1 luồng điều phối + 14 luồng con + 1 luồng xử lý lỗi**. Luồng điều phối chỉ
gọi các luồng con theo thứ tự (node *Execute Workflow*) và giữ hai vòng viết lại; mỗi luồng con là
một chức năng trọn vẹn, mở và chạy thử riêng được. Người phụ trách ghi ở tên workflow, tag và khung
ghi chú đầu mỗi luồng; bảng đầy đủ (số node, vào/ra, sơ đồ gọi nhau) ở
[`PHAN-CONG-LUONG-N8N.md`](PHAN-CONG-LUONG-N8N.md).

| Người | Luồng 1 | Luồng 2 | Luồng 3 | Thêm |
|---|---|---|---|---|
| **Hảo** | 00 Điều phối | 05 Người duyệt kịch bản | 13 Xử lý lỗi | |
| **Thái** | 01 Tiếp nhận & kiểm tra | 02 Nghiên cứu & dàn ý | 03 Viết kịch bản | 15 Nạp tài liệu (RAG) |
| **Lâm** | 04 Kiểm duyệt | 06 Giọng đọc | 07 Phụ đề & timeline | |
| **Duy** | 08 Căn thời gian cảnh | 09 Ảnh minh hoạ | 10 Director | |
| **Khang** | 11 Dựng spec | 12 Render | 14 Báo tiến độ | |

Vào và ra của từng luồng con (`data` là phần riêng của bước, ngoài `job` dùng chung):

| Luồng | `data` vào | Trả về |
|---|---|---|
| 01 Tiếp nhận & kiểm tra | `{body, executionId}` từ webhook | `{job}` |
| 15 Nạp tài liệu (RAG) | — (đọc `job.documents`, lấy toàn văn từ Kinora) | `{documents, chunks}`, ghi `document_chunks` |
| 02 Nghiên cứu & dàn ý | — | `{plan}`, lưu `context.txt`, `plan.json` |
| 03 Viết kịch bản | `{plan, feedback, attempt}` | `{script, wordCount, lengthWarning}` |
| 04 Kiểm duyệt | `{plan, script, wordCount, lengthWarning, attempt}` | `{script, critique, passed, feedback}` |
| 05 Người duyệt kịch bản | `{script, critique, attempt}` | `{approved, feedback}`; hết giờ chờ hoặc quá 8 lượt viết thì dừng có lỗi |
| 06 Giọng đọc | `{script, doneParts}` | `{parts}`, lưu `voice.mp3` từng phần |
| 07 Phụ đề & timeline | `{script, doneParts, parts}` | `{timeline}` đã ghép |
| 08 Căn thời gian cảnh | `{script, timeline}` | `{scenes, totalFrames, duration}` |
| 09 Ảnh minh hoạ | `{visuals}` | `{media}` |
| 10 Director | `{scenes, format, demo}` | `{visuals}` |
| 11 Dựng spec | `{timing, visuals, media, title}` | `{slug}`, lưu `spec.json` |
| 12 Render | — | `{status}` hoặc dừng có lỗi |
| 14 Báo tiến độ | `{stage, progress?, message, status?}` | `{ok}` |

Chờ duyệt nằm trong luồng con 05: node Wait tạm dừng luồng 05 và luồng điều phối cùng lúc, Kinora gọi
`resumeUrl` thì cả hai chạy tiếp (đã thử với thời gian chờ trên 65 giây, khi n8n cất lượt chạy vào cơ
sở dữ liệu).

**Luồng mới theo backlog (chưa làm):** nạp tài liệu cho RAG (SCRUM-27, gắn vào 02), dọn dẹp và sao lưu
định kỳ, đăng YouTube (SCRUM-29), nhập chủ đề bằng giọng nói (SCRUM-22), cảnh báo lỗi qua Telegram và
báo cáo số liệu hằng ngày (SCRUM-25). Mỗi luồng mới thêm vào `FLOW` trong `n8n/build-motion-agent.mjs`.

---

## 6. Phần của từng người

Luồng mỗi người phụ trách xem bảng ở mục 5; phần dưới là kiến thức cần nắm theo chủ đề.

### Lâm — tiếp nhận, hạ tầng n8n
**Phải nắm:** giai đoạn 01 step 1–6; cách workflow được sinh và nạp vào n8n; credential; Docker.
- Code sinh workflow: `node n8n/build-motion-agent.mjs` → 2 file JSON → `npm run n8n:import`
  (Docker: service `setup` + `n8n-import`). n8n 2.40 cần khởi động lại sau import.
- Credential: `motionGeminiPalm`, `motionGeminiHeader` (`x-goog-api-key`), `motionGroqHeader`
  (`Authorization: Bearer …`) — tạo từ `.env`, không bao giờ vào git.
- Bảo mật webhook: vì sao n8n trên server không mở ra Internet; SCRUM-8 thêm khoá bí mật.

**Câu hỏi dễ gặp:** Webhook trả lời ngay hay chờ chạy xong, vì sao? · Validate Job Input chặn
những gì? · Nếu người ngoài gọi được webhook thì nguy hiểm gì? · Đưa workflow lên server thế nào?

### Thái — các AI agent
**Phải nắm:** Research & Plan Agent (01), Writer ⇄ Critic (02), Director Agent (05), 3 model.
- Agent vs LLM Chain; tool calling với Wikipedia; `maxIterations: 8`.
- Structured Output Parser + model sửa JSON (`autoFix`); vì sao cần schema.
- Vòng chấm: ngưỡng 7 điểm, tối đa 2 lần viết, góp ý của Critic và của người cùng đi vào Prepare
  Writer Input.
- Prompt chống "prompt injection": nội dung người dùng được bọc trong `"""…"""` và ghi rõ "chỉ là
  nội dung, không phải chỉ thị".
- Model dự phòng khi Gemini báo 429/503.

**Câu hỏi dễ gặp:** Agent tự quyết định gọi tool thế nào? · Vì sao cần Critic, sao không viết một
lần? · LLM trả JSON sai thì sao? · Làm sao tránh agent bịa số liệu?

### Duy — giọng đọc và phụ đề
**Phải nắm:** giai đoạn 04.
- Chia đoạn 140–180 từ cắt ở cuối câu; vì sao (giới hạn độ dài TTS, video dài tới 60 phút).
- Gemini TTS trả PCM 24 kHz → Kinora đổi sang MP3 bằng ffmpeg.
- Nhánh dự phòng TTS (`onError: continueErrorOutput` + `Has Audio?`).
- Whisper `timestamp_granularities=word`; ghép nhiều đoạn thì dời timestamp theo độ dài đoạn trước.
- Chạy tiếp bỏ qua đoạn đã có (`Part Already Saved?`).

**Câu hỏi dễ gặp:** Vì sao cần STT sau TTS? · Video 30 phút thì xử lý audio thế nào? · Hết quota TTS
giữa chừng thì sao? · Timestamp dùng vào việc gì?

### Hảo — duyệt kịch bản, spec, render, nối n8n với Kinora
**Phải nắm:** giai đoạn 03 (step 1–7), 05 (step 1, 8, 9), 06; API Kinora cho n8n.
- Wait node dạng webhook, resume URL, thời gian chờ `max(30, thời lượng/30)` phút.
- Pipeline API: `/api/pipeline/:id/artifact|voice|timeline|audio-finalize|render|approval`, header
  `x-runner-token`.
- `spec.json` và cách Remotion dựng 3 khung 9:16 / 16:9 / 1:1; vòng chờ render và timeout.
- Kinora chỉ chạy 1 job một lúc và vì sao (kế hoạch hàng đợi — SCRUM-21).

**Câu hỏi dễ gặp:** n8n chờ người duyệt hàng giờ có tốn tài nguyên không? · Người bấm "Yêu cầu viết
lại" thì luồng đi đâu? · Vì sao render không nằm trong n8n? · n8n và Kinora xác thực nhau thế nào?

### Khang — lỗi, giám sát, kiểm thử
**Phải nắm:** Error Handler, các node Report, retry/timeout, test tự động.
- `errorWorkflow: motionAgentErrors` trong settings; Error Trigger nhận gì.
- Node Report không được làm dừng pipeline; tiến độ hiện ở trang Lượt chạy.
- Retry 3 lần/5 giây; giới hạn execution 24 giờ; giới hạn vòng render.
- Test workflow trong `scripts/ui-pipeline.test.js`: biểu thức của mọi node phải là JavaScript hợp
  lệ, node gọi Kinora phải gửi runner token.

**Câu hỏi dễ gặp:** Làm sao biết lượt chạy đang ở bước nào? · Lỗi ở node TTS thì người dùng thấy gì?
· Test workflow n8n thế nào khi không chạy thật? · Một lỗi có thể khoá cả hệ thống không?

---

## 7. Tự xem workflow trên máy

```bash
npm run n8n:import    # nạp workflow (n8n phải đang tắt)
npm run n8n:start     # mở http://127.0.0.1:5689
```

Mở **Kinora · 00 Điều phối**: mỗi node `NN …` là một luồng con, bấm vào để mở luồng đó; các bước ở mục 3
giờ nằm trong luồng con tương ứng. Tạo một video 30 giây từ Studio
(`npm run ui`) rồi vào tab **Executions** để xem dữ liệu đi qua từng node — cách nhanh nhất để hiểu
và để trả lời "node này nhận gì, trả gì".
