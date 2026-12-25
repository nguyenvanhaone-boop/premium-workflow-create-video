# Luồng n8n của Kinora

Tài liệu này giải thích cách Kinora biến một prompt tiếng Việt thành video MP4 thông qua n8n, Motion Desk và Remotion.

## 1. Workflow đang được dùng

Pipeline gồm 16 workflow, đều sinh từ `n8n/build-motion-agent.mjs`. Mỗi thành viên phụ trách ít nhất 3 luồng; tên workflow ghi người phụ trách (ví dụ `Kinora · 01 Tiếp nhận & kiểm tra — Thái`), mỗi workflow có tag `kinora` và tag tên người phụ trách, ghi chú ở góc trên bên trái canvas nêu mục đích, vào/ra, luồng nào gọi nó và nó gọi gì. Bảng đầy đủ (số node, vào/ra) và sơ đồ gọi nhau ở [`docs/PHAN-CONG-LUONG-N8N.md`](../docs/PHAN-CONG-LUONG-N8N.md).

| Mã | Workflow | Phụ trách | File | Vai trò |
|---|---|---|---|---|
| 00 | **Điều phối** | Hảo | `motion-agent-workflow.json` | Nhận webhook `motion-agent-generate`, gọi các luồng con theo thứ tự, giữ vòng viết lại và nhánh chạy tiếp. ID vẫn là `motionAgentPipeline`. |
| 01 | **Tiếp nhận & kiểm tra** | Thái | `subworkflows/01-intake.json` | Kiểm tra và chuẩn hoá yêu cầu; sai thì báo Kinora lý do rồi dừng. |
| 02 | **Nghiên cứu & dàn ý** | Thái | `subworkflows/02-research.json` | Research & Plan Agent (tìm trong tài liệu đính kèm qua pgvector, Wikipedia), lưu `plan.json`. |
| 03 | **Viết kịch bản** | Thái | `subworkflows/03-write.json` | Script Writer viết từng phần theo ngân sách số từ. |
| 04 | **Kiểm duyệt** | Lâm | `subworkflows/04-review.json` | Critic Agent chấm điểm, cổng chất lượng. |
| 05 | **Người duyệt kịch bản** | Hảo | `subworkflows/05-approval.json` | Chờ người duyệt; Switch duyệt / viết lại / hết giờ / quá 8 lượt viết. |
| 06 | **Giọng đọc** | Lâm | `subworkflows/06-voice.json` | Gemini TTS từng phần, có model dự phòng. |
| 07 | **Phụ đề & timeline** | Lâm | `subworkflows/07-captions.json` | Groq Whisper lấy mốc thời gian từng từ, ghép timeline. |
| 08 | **Căn thời gian cảnh** | Duy | `subworkflows/08-timing.json` | Kiểm tra transcript, căn cảnh, nới cảnh quá ngắn, cảnh báo cảnh quá dài. |
| 09 | **Ảnh minh hoạ** | Duy | `subworkflows/09-media.json` | Chọn cảnh cần ảnh, tìm ảnh, đếm cảnh thiếu ảnh. |
| 10 | **Director** | Duy | `subworkflows/10-director.json` | Director Agent thiết kế dữ liệu hình từng cảnh. |
| 11 | **Dựng spec** | Khang | `subworkflows/11-spec.json` | Ghép `spec.json`, kiểm tra bằng luật render của Kinora rồi mới lưu. |
| 12 | **Render** | Khang | `subworkflows/12-render.json` | Render Remotion, hỏi trạng thái mỗi 5 giây. |
| 13 | **Xử lý lỗi** | Hảo | `motion-agent-error-workflow.json` | Error Workflow của 00: phân loại lỗi, báo Kinora đánh dấu job thất bại, ghi sự kiện theo loại lỗi. ID vẫn là `motionAgentErrors`. |
| 14 | **Báo tiến độ** | Khang | `subworkflows/14-progress.json` | Chuẩn hoá và gửi tiến độ về Studio; Kinora không nhận thì chỉ ghi cảnh báo. |
| 15 | **Nạp tài liệu (RAG)** | Thái | `subworkflows/15-ingest.json` | Chia toàn văn tài liệu đính kèm thành đoạn, tạo embedding Gemini, lưu vào `document_chunks` (pgvector) để 02 tìm. |
| — | **Toàn cảnh (chỉ để xem)** | — | `motion-agent-overview.json` | Mọi bước của 16 luồng trên một canvas, tô màu theo người phụ trách. Chỉ import, không publish, không chạy. |

Các luồng 01–15 ghi sự kiện vào bảng Postgres `pipeline_events` qua credential `kinoraPostgres` (tên `Kinora Postgres`). Node ghi sự kiện đặt **On Error → Continue**: chưa có cơ sở dữ liệu thì pipeline vẫn chạy như cũ. Chi tiết ở mục 3 của `docs/PHAN-CONG-LUONG-N8N.md`.

`video-generation-workflow.json` là workflow orchestration cũ của Motion Desk. Nó chỉ khởi động một local Codex runner rồi polling trạng thái; các bước AI không chạy trong n8n. UI hiện tại gửi job vào webhook `motion-agent-generate`, vì vậy luồng chính cần dùng là **Kinora · Prompt to Video**.

## 2. Sơ đồ tổng quan

```mermaid
flowchart TD
    UI[Kinora Studio :4182] -->|POST webhook| W[Motion Desk Trigger]
    W --> V[Validate Job Input]
    V --> P[Research & Plan Agent<br/>Wikipedia nếu cần]
    P --> S[Script Writer]
    S --> C[Critic Agent]
    C --> G{Score >= 7<br/>và không nhạy cảm?}
    G -->|Không, attempt dưới 2| S
    G -->|Có, hoặc attempt từ 2| A[Chờ người duyệt]
    A --> D{Approve?}
    D -->|Reject + feedback| S
    D -->|Approve| T[Gemini TTS]
    T --> STT[Groq Whisper<br/>word timestamps]
    STT --> DR[Director Agent]
    DR --> SPEC[Assemble & Validate Spec]
    SPEC --> R[Remotion Render]
    R --> DONE[Video Ready]
    W -. lỗi bất kỳ .-> E[Kinora · Error Handler]
    E --> FAIL[/api/n8n/execution-failed]
```

Các bước `Save ...`, `Report: ...` gọi API của Motion Desk để lưu file và cập nhật tiến độ. n8n giữ logic agent; Motion Desk giữ job state, file artifact, approval và tiến trình render.

## 3. Payload đầu vào

Motion Desk gửi `POST /webhook/motion-agent-generate` với payload tương tự:

```json
{
  "jobId": "uuid",
  "slug": "chu-de-video",
  "content": "Nội dung hoặc chủ đề cần dựng video",
  "templateId": "news/tech-dark",
  "audioMode": "template",
  "options": {
    "aspect": "9:16",
    "quality": "1080p",
    "voice": "Achird",
    "duration": 45,
    "music": true
  },
  "callbackUrl": "http://127.0.0.1:4182/api/generation/<jobId>/event",
  "pipelineUrl": "http://127.0.0.1:4182/api/pipeline/<jobId>",
  "statusUrl": "http://127.0.0.1:4182/api/generation/<jobId>",
  "runnerToken": "secret-per-job"
}
```

Node **Validate Job Input** bắt buộc các trường `jobId`, `slug`, `content`, `templateId`, `pipelineUrl`, `callbackUrl`, `runnerToken`; giới hạn nội dung gửi cho model là 8.000 ký tự. Thời lượng hợp lệ từ 30 giây đến 60 phút (`30, 45, 60, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600`), với mục tiêu khoảng 2,35–2,85 từ mỗi giây.

Đây là payload minh họa, không phải request có thể gửi nguyên xi: backend phải tạo job và token trước. Cách chạy thông thường là bấm **Dựng phim** trong Studio; UI gọi `POST /api/generation`, backend tạo job rồi gọi webhook. Webhook trả lời ngay khi nhận request, không chờ video render xong. Mỗi lần backend chỉ cho chạy một job.

Lưu ý theo code hiện tại: API chấp nhận nội dung tới 40.000 ký tự nhưng node n8n chỉ dùng 8.000 ký tự đầu. Video dài được chia thành các phần viết, TTS, STT và cảnh rồi ghép lại; thời lượng đầu ra dựa trên audio thực tế, nên không nhất thiết bằng thời lượng mục tiêu. `audioMode` được gửi kèm nhưng workflow này vẫn luôn tạo voice; bật/tắt nhạc dùng `options.music`.

## 4. Luồng chi tiết

### A. Nhận và kiểm tra job

1. **Motion Desk Trigger** nhận webhook.
2. **Validate Job Input** (luồng 01) kiểm tra dữ liệu (trường bắt buộc, brief ≥ 20 ký tự, template, URL, dữ liệu chạy tiếp), chuẩn hóa options (giá trị lạ → mặc định, kèm cảnh báo) và tạo ngày hiện tại theo múi giờ `Asia/Ho_Chi_Minh`. Yêu cầu sai thì **Báo Kinora: từ chối** gửi lý do về Studio ngay (không phải chờ 60 giây) rồi **Dừng: yêu cầu không hợp lệ**.
3. **Save Context** lưu prompt vào `videos/<slug>/context.txt`.
4. **Report: Planner** báo tiến độ 15% về `callbackUrl`.

### B. Nghiên cứu và lập dàn ý

**Research & Plan Agent** dùng Gemini. Khi cần dữ kiện, agent có thể gọi tool **Wikipedia**. Kết quả bắt buộc có chủ đề, đối tượng xem, góc kể chuyện, dữ kiện đã kiểm chứng và 4–6 cảnh gồm `hook`, `body`, `ending`.

**Plan Schema** ép output về JSON; **Gemini Flash Lite (JSON fixer)** tự sửa JSON sai định dạng. **Save Plan** lưu `videos/<slug>/plan.json`.

### C. Viết và kiểm duyệt kịch bản

1. **Script Writer** viết lời dẫn tiếng Việt theo dàn ý và giới hạn số từ.
2. **Critic Agent** chấm 0–10 về độ chính xác, hook, mạch lạc, độ dài và gắn cờ nội dung nhạy cảm.
3. **Quality Gate**:
   - `score >= 7` và `sensitive == false`: đi tiếp.
   - Không đạt: quay lại **Prepare Writer Input** để viết lại.
   - Khi `attempt >= 2`, chuyển sang người duyệt dù điểm thấp hoặc có cờ nhạy cảm. Đây là ngưỡng dừng vòng sửa tự động, không phải giới hạn số lần người dùng yêu cầu viết lại. Node tính `attempt` từ dữ liệu lần chạy của **Prepare Writer Input**; cần xem giá trị thực tế khi debug vòng lặp.
4. **Save Script** lưu `videos/<slug>/script/script.json` và critique.
5. **Request Human Approval** gửi script lên dashboard.
6. **Wait for Approval** tạm dừng execution tối đa 30 phút với video ngắn và tối đa 120 phút với video dài.
   - **Quyết định của người duyệt** (Switch) rẽ 4 nhánh, nhánh nào cũng ghi sự kiện:
   - Approve: tiếp tục tạo audio.
   - Reject: nhận feedback rồi quay lại **Prepare Writer Input**, chạy Writer và Critic lần nữa. Dàn ý nghiên cứu ban đầu được giữ lại.
   - Hết giờ chờ: dừng với lỗi "Hết thời gian chờ duyệt kịch bản."
   - Reject ở lượt viết thứ 8 trở đi: dừng với lỗi "Đã tới giới hạn lượt viết lại", vì mỗi lần viết lại tốn quota Gemini.

Motion Desk giữ `$execution.resumeUrl` phía server. Khi bạn duyệt, UI gọi `POST /api/generation/<jobId>/approval`; server chuyển `{decision, feedback}` tới URL đó để đánh thức Wait node. Nhánh **Human Feedback** có kiểm tra thiếu body để báo hết thời gian chờ.

### D. Tạo voice và căn timing

1. **Build TTS Request** ghép narration của tất cả cảnh.
2. **Gemini TTS** tạo audio bằng voice đã chọn.
3. Nếu request lỗi hoặc response không có audio, **Gemini TTS (fallback)** được gọi.
4. **Save Voice** gửi base64 về Motion Desk; server chuyển PCM/WAV thành `public/<slug>/voice.mp3` bằng FFmpeg.
5. **Groq Whisper STT** nhận file audio và trả về segment + word timestamps.
6. **Save Timeline** lưu `public/<slug>/timeline.json`.
7. Luồng 08: **Kiểm tra transcript** dừng khi Whisper không trả về mốc thời gian dùng được; **Compute Scene Timing** đặt mỗi cảnh vào chỗ lời đọc của nó ở 30 FPS; **Điều chỉnh cảnh ngắn/dài** nới cảnh dưới 1,2 giây bằng khung hình của cảnh bên cạnh và cảnh báo cảnh trên 20 giây. Cảnh vẫn dưới 15 frame sau khi nới thì pipeline dừng.

### E. Thiết kế hình ảnh và render

1. **Director Agent** tạo headline, text, badge, tags và stat cho từng cảnh; không tự quyết định frame.
2. **Assemble & Validate Spec** ghép dữ liệu model với timing, template, aspect ratio, chất lượng và nhạc nền.
3. **Kiểm tra spec** chạy đúng luật `validateAutoSpec` mà Kinora dùng trước khi render; spec sai thì dừng với danh sách lỗi, không lưu.
4. **Save Spec** lưu `videos/<slug>/spec.json`.
5. **Start Render** gọi Motion Desk để chạy Remotion `SpecVideo`.
6. **Wait 5s → Read Render Status** polling mỗi 5 giây.
7. Nếu `render.status == running`, tiếp tục polling.
8. Nếu `passed`, **Report: Video Ready** gửi `status: passed` và tiến độ 100%. URL MP4 được trả trong **Read Render Status**, dạng `/api/projects/<slug>/media/output/video.mp4`.
9. Nếu `failed`, node **Render Failed** dừng execution.

## 5. Artifact được tạo

```text
videos/<slug>/
├── context.txt
├── plan.json
├── script/script.json
├── spec.json
├── render-props.json
└── output/video.mp4

public/<slug>/
├── voice.mp3
└── timeline.json
```

Job history, trạng thái approval và `executionId` được lưu trong `n8n/data/motion-desk-jobs.json`. Mỗi request tới pipeline API phải gửi header `x-runner-token`; n8n cũng gửi `x-n8n-execution` để dashboard liên kết job với execution n8n.

Critique nằm trong `script/script.json`; API có hỗ trợ ghi `critic.json` nhưng workflow hiện tại không tạo file đó riêng. Token và resume URL không được lưu trong job history. Nếu restart UI server giữa chừng, job đang chạy được đánh dấu `interrupted` và không tự resume. Lượt lỗi hoặc gián đoạn **sau khi kịch bản đã được duyệt** có thể bấm **Chạy tiếp** trong trang Lượt chạy: server gửi webhook mới kèm `resume: {script, doneParts}`; node **Resume?** bỏ qua nghiên cứu/viết/duyệt, đi thẳng vào **Script For Audio**, và **Part Already Saved?** bỏ qua các phần audio đã có `voice.mp3` + `timeline.json`.

Pipeline hiện hỗ trợ năm template tin tức: `news/tech-dark`, `news/tech-light`, `news/current-affairs-dark`, `news/current-affairs-light`, `news/health-briefing-light` (cảnh sức khoẻ được chuyển từ dạng hook/body/ending trong `src/spec-video/health.ts`). Remotion dùng renderer có sẵn tại `src/spec-video/`; workflow này không sinh lại các file scene TSX như luồng Codex cũ. Đầu ra hỗ trợ 9:16, 16:9, 1:1 và 720p/1080p.

## 6. Model và credential

| Thành phần | Cấu hình |
|---|---|
| Agent chính | Gemini `models/gemini-3.5-flash-lite` |
| Fallback cho agent | Gemini `models/gemini-3.1-flash-lite` |
| Director Agent | Gemini `models/gemini-3.6-flash`; hết quota thì dùng `models/gemini-3.5-flash-lite` |
| Sửa JSON | Gemini `models/gemini-flash-lite-latest` |
| TTS chính | `gemini-3.1-flash-tts-preview` |
| TTS fallback | `gemini-3.8-flash-lite-tts` |
| STT | Groq `whisper-large-v3-turbo` |

Workflow tham chiếu ba credential ID cố định:

- `motionGeminiPalm` — Gemini cho LangChain.
- `motionGeminiHeader` — header `x-goog-api-key` cho TTS.
- `motionGroqHeader` — header `Authorization: Bearer ...` cho Whisper.

Tạo credential trong n8n tại **Credentials → New**, rồi chọn lại credential ở các node tương ứng nếu ID được tạo khác ID trong JSON. Đặt cùng tên không đảm bảo cùng ID. Nếu muốn giữ binding qua các lần import, cập nhật `CRED` trong `build-motion-agent.mjs` theo ID thực tế hoặc import credential với ID phù hợp.

`npm run n8n:import` chỉ build, import và publish workflow; script không đọc `.env` để tạo credential. Chỉ điền API key vào `.env` là chưa đủ cho các node n8n. Các model trong bảng là tên được cấu hình trong mã nguồn; khả năng gọi được còn tùy API key và model provider đang cung cấp.

## 7. Cài đặt và chạy

Cần Node.js đáp ứng phiên bản n8n đang dùng (README dự án ghi 22.16+, phát triển trên Node 24), npm, FFmpeg trên `PATH`, API key Gemini và Groq. Chạy các lệnh sau từ thư mục `premium-text-to-video`. Nếu n8n đang chạy, dùng `npm run n8n:stop` trước khi import:

```bash
npm ci
npm run n8n:install
npm run n8n:import
```

Mở terminal thứ nhất chạy `npm run n8n:start`. Mở terminal thứ hai chạy `npm run ui`; cả hai lệnh đều giữ terminal để phục vụ request. Lần đầu vào n8n, tạo tài khoản owner và cấu hình credential như mục 6. Sau đó vào Studio, nhập ít nhất 20 ký tự, chọn template/options, bấm **Dựng phim** và duyệt kịch bản khi được yêu cầu.

Sau khi import bằng CLI, n8n 2.40 có thể vẫn phục vụ bản workflow cũ. Khởi động n8n, dừng rồi khởi động lại một lần:

```bash
npm run n8n:stop
npm run n8n:start
```

Mặc định:

- Dashboard: `http://127.0.0.1:4182`
- n8n editor: `http://127.0.0.1:5689`
- Webhook: `http://127.0.0.1:5689/webhook/motion-agent-generate`

## 8. Cập nhật workflow

Không sửa trực tiếp `motion-agent-workflow.json` nếu thay đổi prompt, schema hoặc wiring. Sửa nguồn tại `n8n/build-motion-agent.mjs`, sau đó chạy:

```bash
node n8n/build-motion-agent.mjs
npm run n8n:stop
npm run n8n:import
npm run n8n:start
```

Script build sẽ tạo lại `motion-agent-workflow.json`, `motion-agent-error-workflow.json` và thư mục `subworkflows/`, đồng thời gắn error workflow cho luồng điều phối qua `settings.errorWorkflow`. `n8n:import` nạp và publish cả 15 workflow (n8n 2.x chỉ gọi bản đã publish của luồng con). `n8n:import` cũng tự gọi build, nên lệnh build riêng là tùy chọn để kiểm tra trước. Thực hiện thêm một lần stop/start sau import như lưu ý ở mục 7.

## 9. Tiến độ, retry và xử lý lỗi

Các node Report gửi mốc tiến độ qua luồng 14 (đã nhận yêu cầu 5%, Planner 15%, Writer 30%, Audio 55%, Transcribe 65%, Director 75%, tìm ảnh 80%, hoàn tất 100%); thiếu % thì 14 lấy % mặc định của stage. Đây là mốc theo giai đoạn, không phải phần trăm thời gian còn lại. Trạng thái job và stage là hai thứ khác nhau: lúc chờ duyệt, job vẫn `running` nhưng stage là `review`.

Các request lưu artifact, TTS/STT và đọc render được cấu hình tối đa 3 lần thử, chờ 5 giây giữa các lần. Các node Report được phép tiếp tục khi callback lỗi và không có cấu hình retry này. Agent dùng model fallback; parser có model sửa JSON; TTS có nhánh fallback riêng. STT hiện chỉ gọi Groq, không có nhánh provider dự phòng.

Lỗi không được xử lý trong workflow chính kích hoạt **13 Xử lý lỗi**: **Phân loại lỗi** xếp lỗi vào một trong năm loại (hết quota/429, quá thời gian, Kinora từ chối, dừng có chủ đích ở các node `Dừng: …`, lỗi node n8n), **Mark Job Failed** gửi `executionId`, node cuối và message về API để đánh dấu job `failed` (payload giữ nguyên), rồi **Theo loại lỗi** ghi một sự kiện riêng cho từng loại vào `pipeline_events`. Callback lỗi thử tối đa 3 lần, cách nhau 3 giây. Cơ chế này cần UI server còn hoạt động và job đã được liên kết với execution; lỗi trước request pipeline đầu tiên có thể chưa tìm được job. Backend có thêm timeout 60 giây nếu n8n nhận webhook nhưng chưa gọi pipeline API.

Để kiểm tra Error Workflow, dùng luồng được kích hoạt qua webhook; Error Trigger không chạy cho execution chạy tay trong editor. URL callback của Error Handler hiện cố định ở `http://127.0.0.1:4182`; nếu đổi port hoặc chuyển n8n sang container/máy khác, cần sửa cả URL này và địa chỉ callback mà backend gửi.

## 10. Lỗi thường gặp

| Hiện tượng | Kiểm tra |
|---|---|
| Studio báo n8n offline | Chạy `npm run n8n:start`, kiểm tra port 5689. |
| Job chạy nhưng không có callback | Kiểm tra UI đang chạy port 4182 và `UI_CALLBACK_BASE_URL`. |
| `403 Runner token` | Không tự gọi pipeline API; token phải là token của job hiện tại. |
| TTS không có audio | Xem quota Gemini và nhánh **Gemini TTS (fallback)**. |
| Không có word timestamps | Kiểm tra credential Groq và `timestamp_granularities[]=word`. |
| Render chạy mãi | Xem `videos/<slug>/output`, log job và execution URL trong dashboard. |
| Job bị failed nhưng không rõ node | Mở execution n8n; **Kinora · Error Handler** gửi node cuối và message tới `/api/n8n/execution-failed`. |

## 11. Checklist debug nhanh

1. Mở `http://127.0.0.1:5689` và kiểm tra workflow **Kinora · Prompt to Video** đã publish.
2. Kiểm tra các node Gemini/Groq đã chọn credential đúng và binding ID còn hợp lệ.
3. Mở dashboard, tạo một prompt ngắn hợp lệ và xem `Runs` để lấy `executionUrl`.
4. Trong execution, xác định node lỗi đầu tiên; không chỉ nhìn node cuối.
5. Nếu sửa workflow bằng code, build lại JSON và restart n8n trước khi test.

Nguồn để đối chiếu: [workflow generator](build-motion-agent.mjs), [UI server và API](../scripts/ui-server.mjs), [lưu artifact và render](../scripts/ui-pipeline.mjs), [lưu lịch sử job](../scripts/ui-job-store.mjs), [script import](../scripts/import-n8n.sh).
