<div align="center">

<img src="ui/favicon.svg" width="72" alt="Kinora logo"/>

# Kinora

**Một câu lệnh. Một thước phim. · One prompt. One film.**

An AI video studio built on a multi‑agent **n8n** workflow: research, write, self‑review, voice and render a short video from a single Vietnamese prompt — with a human approving the script.

[English](#english) · [Tiếng Việt](#tiếng-việt) · [Báo cáo · Report](docs/Bao-cao-giua-ky-Kinora.docx)

`n8n 2.40` · `Google Gemini` · `Groq Whisper` · `Remotion 4` · `React + Vite` · `Node.js 24`

</div>

---

## English

### What it does

You type a topic. Kinora's n8n workflow turns it into a finished MP4:

1. **Research Agent** (AI Agent + Wikipedia tool) checks facts and outlines 4–6 scenes.
2. **Script Writer** writes Vietnamese narration at the length you chose (30 / 45 / 60 s).
3. **Critic Agent** scores the draft out of 10; under 7 it goes back to the writer (max 2 drafts).
4. **You approve the script** in Kinora Studio — or send feedback and the writer rewrites it.
5. **Gemini TTS** reads it in one of ten voices (with a fallback TTS model).
6. **Groq Whisper** returns word‑level timestamps for scene timing and subtitles.
7. **Director Agent** designs the on‑screen text; code assembles and validates `spec.json`.
8. **Remotion** renders the video natively in **9:16, 16:9 or 1:1**, at **720p or 1080p**.

Every step reports progress to the dashboard, HTTP calls retry 3×, AI nodes fall back to a second model on quota errors, and an n8n **Error Workflow** marks the run failed with the reason.

### Screens

| Screen | Purpose |
|---|---|
| **Landing** `#/` | Product introduction with real Kinora films, playable voices, styles and formats |
| **Studio** `#/studio` | Prompt bar · video settings (style, frame, quality, length, voice, music) · live preview stage · script review · pipeline reel |
| **Library** `#/library` | Every rendered film at its true aspect ratio; preview, open, download |
| **Runs** `#/runs` | History of pipeline runs: steps reached, duration, errors, link to the n8n execution |

### Architecture

```mermaid
flowchart LR
  UI[Kinora Studio<br/>React · :4174] -- webhook --> N8N
  subgraph N8N[n8n workflow · :5689]
    A[Research Agent<br/>+ Wikipedia] --> W[Script Writer] --> C{Critic Agent<br/>score ≥ 7?}
    C -- no --> W
    C -- yes --> H[[Human approval<br/>Wait node]]
    H -- rewrite --> W
    H -- approve --> T[Gemini TTS] --> S[Groq Whisper] --> D[Director Agent] --> R[Render + poll]
  end
  N8N -- progress events / artifacts --> API[Kinora pipeline API]
  API --> REM[Remotion SpecVideo<br/>9:16 · 16:9 · 1:1]
  N8N -. on error .-> ERR[Error Workflow] -.-> API
```

### Built with

Kinora is assembled from open-source tools and free-tier AI services. Every version below is the one the project runs on.

**Automation & orchestration**

| Component | Version | Role in Kinora |
|---|---|---|
| [n8n](https://n8n.io) (self-hosted, project-local) | 2.40.7 | Runs the whole pipeline: 58-node workflow *Kinora · Prompt to Video* + *Kinora · Error Handler* |
| n8n AI Agent node (LangChain) | v3.1 | **Research Agent** with a tool-calling loop |
| n8n Basic LLM Chain | v1.7 | **Script Writer**, **Critic Agent**, **Director Agent** |
| n8n Structured Output Parser | v1.3 | JSON-schema output with **autoFix** (a second model repairs malformed JSON) |
| n8n Wikipedia tool | v1 | Fact lookup for the Research Agent |
| n8n Wait node | v1.1 | **Human-in-the-loop**: pauses until the script is approved or rejected |
| n8n HTTP Request, IF, Code, Webhook, Error Trigger | 4.2 · 2.2 · 2 · 2 · 1 | Calls, branching, data shaping, intake, failure handling |

**AI models (free tier)**

| Model | Provider | Used for |
|---|---|---|
| `gemini-3.5-flash-lite` | Google Gemini API | Primary model for all four agents |
| `gemini-3.1-flash-lite` | Google Gemini API | Automatic fallback when the primary hits quota (429/503) |
| `gemini-flash-lite-latest` | Google Gemini API | JSON repair for the structured output parsers |
| `gemini-3.1-flash-tts-preview` | Google Gemini API | Vietnamese voice-over, 10 prebuilt voices (Achird, Charon, Kore, Puck, Aoede, Sulafat, Despina, Zephyr, Orus, Iapetus) |
| `gemini-3.8-flash-lite-tts` | Google Gemini API | Fallback text-to-speech |
| `whisper-large-v3-turbo` | Groq | Speech-to-text with word-level timestamps for timing and subtitles |

**Video rendering**

| Component | Version | Role in Kinora |
|---|---|---|
| [Remotion](https://www.remotion.dev) | 4.0.451 | Renders `spec.json` to MP4 with React (`src/spec-video/`) |
| Remotion Google Fonts · Transitions · Media | 4.0.451 | Be Vietnam Pro in videos, scene transitions, audio |
| [FFmpeg](https://ffmpeg.org) | 9.0 | PCM / WAV → MP3 conversion, media probing |

**Web app (Kinora Studio)**

| Component | Version | Role in Kinora |
|---|---|---|
| [React](https://react.dev) | 18.3 | Landing, Studio, Library and Runs screens |
| [Vite](https://vite.dev) | 5.4 | Dev server and module bundling (middleware mode inside the Node server) |
| [TypeScript](https://www.typescriptlang.org) | 5.9 | Typed UI and renderer code |
| Node.js `http` server | Node 24 | Dashboard API, job store, pipeline routes for n8n |
| [Lucide](https://lucide.dev) | 0.511 | Icon set |
| Archivo · Be Vietnam Pro · JetBrains Mono | Google Fonts | Display, text and timecode typefaces |

**Quality & tooling**

| Component | Version | Role in Kinora |
|---|---|---|
| [Vitest](https://vitest.dev) | 2.1 | Unit tests (`npm test`) |
| [Playwright](https://playwright.dev) | 1.60 | Automated layout audit across 11 Studio states × 3 viewports (`npm run audit:ui`) |
| dotenv | 17.4 | Local API keys from `.env` |

### Requirements

- **Node.js 22.16+** (developed on Node 24) and npm
- **ffmpeg** on `PATH`
- macOS, Linux or Windows (WSL)
- Free API keys: **Gemini** ([aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)) and **Groq** ([console.groq.com/keys](https://console.groq.com/keys))

### Setup (first time)

```bash
# 1. Install dependencies
npm ci
npm run n8n:install
npx playwright install chromium        # used for previews and the UI audit

# 2. Configure keys
cp .env.example .env                   # then set GEMINI_API_KEY and GROQ_API_KEY

# 3. Import credentials + workflows into the project-local n8n
#    (credentials are read from .env; see "Credentials" below)
npm run n8n:import
```

**Credentials.** The workflows expect three n8n credentials with fixed IDs: `motionGeminiPalm` (Google Gemini API), `motionGeminiHeader` (HTTP header `x-goog-api-key`) and `motionGroqHeader` (HTTP header `Authorization: Bearer …`). Create them once in the n8n UI (Credentials → New) with those names, or import them with `n8n import:credentials`.

> **n8n 2.40 note:** after a CLI import the first boot still serves the previously published version. Start n8n, stop it, then start it again before testing.

### Run

> **Docker:** `docker compose up --build` starts both services and imports credentials and workflows from `.env`. See [docs/DOCKER.md](docs/DOCKER.md).

Open two terminals:

```bash
npm run n8n:start      # n8n editor + webhooks → http://127.0.0.1:5689
npm run ui             # Kinora → http://127.0.0.1:4174
```

On the first visit to **http://127.0.0.1:5689**, create the n8n owner account to see the workflows **Kinora · Prompt to Video** and **Kinora · Error Handler**.

Then open **http://127.0.0.1:4174**, click **Mở Studio**, type a topic (≥ 20 characters), choose the settings and press **Dựng phim**. When the script appears, approve it or ask for a rewrite. A typical run takes about one minute plus your review time.

### Useful commands

| Command | What it does |
|---|---|
| `npm test` | Unit tests (pipeline API, options validation, job store) |
| `npm run audit:ui` | Renders every Studio state at 1440 / 1280 / 390 px and fails on overlapping blocks or sideways scroll (needs `npm run ui`) |
| `node n8n/build-motion-agent.mjs` | Regenerates the workflow JSON from code |
| `npm run n8n:stop` | Stops the project n8n |

### Troubleshooting

| Symptom | Cause and fix |
|---|---|
| `The service is receiving too many requests` | Gemini free tier is limited per model per day. The workflow already falls back to a second model; wait or try later. |
| TTS 429 after several runs in a row | The TTS model allows 3 requests per minute. Wait one minute. |
| Changes to the workflow do not apply | Restart n8n twice after `npm run n8n:import` (see note above). |
| Studio says *n8n offline* | Run `npm run n8n:start`. |
| `Port 5689 is already in use` | `npm run n8n:stop`, then start again. |

### Project structure

```
n8n/build-motion-agent.mjs     workflow generator → motion-agent-workflow.json, motion-agent-error-workflow.json
scripts/ui-server.mjs          Kinora server (dashboard, job store, pipeline routes)
scripts/ui-pipeline.mjs        API used by n8n: artifacts, voice, timeline, render, approval
scripts/audit-ui-layout.mjs    automated layout audit
src/spec-video/SpecVideo.tsx   renderer for spec.json (news templates, 9:16)
src/spec-video/Frames.tsx      native 16:9 and 1:1 layouts
ui/                            Kinora web app (landing, studio, library, runs)
ui/looks · ui/voices · ui/reels   real sample clips, voices and reels (provenance in each README)
videos/<slug>/                 per-run artifacts: context, plan, script, spec, output/video.mp4
DESIGN.md · PRODUCT.md         design system and product brief
```

---

## Tiếng Việt

### Kinora làm gì

Bạn nhập một chủ đề. Workflow n8n của Kinora biến nó thành một video MP4 hoàn chỉnh:

1. **Research Agent** (AI Agent + tool Wikipedia) kiểm chứng dữ kiện và lập dàn ý 4–6 cảnh.
2. **Script Writer** viết lời dẫn tiếng Việt theo độ dài bạn chọn (từ 30 giây đến 60 phút).
3. **Critic Agent** chấm bản nháp trên thang 10; dưới 7 điểm thì trả lại cho Writer (tối đa 2 bản).
4. **Bạn duyệt kịch bản** trong Kinora Studio, hoặc ghi góp ý để agent viết lại.
5. **Gemini TTS** đọc kịch bản bằng một trong mười giọng (có model TTS dự phòng).
6. **Groq Whisper** trả mốc thời gian từng từ để căn cảnh và làm phụ đề.
7. **Director Agent** thiết kế chữ trên từng cảnh; code ghép và kiểm tra `spec.json`.
8. **Remotion** dựng video với bố cục riêng cho **9:16, 16:9 hoặc 1:1**, chất lượng **720p hoặc 1080p**.

Mỗi bước đều báo tiến độ về dashboard, các lệnh HTTP tự thử lại 3 lần, các node AI tự chuyển sang model dự phòng khi hết quota, và **Error Workflow** của n8n đánh dấu lượt chạy lỗi kèm lý do.

### Các màn hình

| Màn hình | Chức năng |
|---|---|
| **Giới thiệu** `#/` | Giới thiệu sản phẩm bằng video thật, giọng đọc nghe thử, phong cách và khung hình |
| **Studio** `#/studio` | Ô nhập câu lệnh · thiết lập video (phong cách, khung hình, chất lượng, độ dài, giọng, nhạc) · sân khấu xem trước · duyệt kịch bản · dải tiến trình |
| **Thư viện** `#/library` | Mọi video đã dựng, đúng tỉ lệ thật; xem nhanh, mở, tải về |
| **Lượt chạy** `#/runs` | Lịch sử pipeline: bước đã qua, thời gian, lỗi, đường dẫn tới execution trong n8n |

### Công nghệ sử dụng

Kinora được xây dựng từ các công cụ mã nguồn mở và dịch vụ AI gói miễn phí. Phiên bản ghi dưới đây là phiên bản project đang chạy.

| Nhóm | Thành phần | Vai trò |
|---|---|---|
| Tự động hoá | **n8n 2.40.7** tự host trong project | Chạy toàn bộ pipeline: workflow 58 node *Kinora · Prompt to Video* và *Kinora · Error Handler* |
| Tự động hoá | AI Agent, Basic LLM Chain, Structured Output Parser, Wikipedia tool, Wait node của n8n | 4 agent (Research, Writer, Critic, Director), JSON có tự sửa lỗi, tra cứu dữ kiện, bước duyệt của người dùng |
| AI | **Gemini** `3.5-flash-lite` · `3.1-flash-lite` · `flash-lite-latest` | Model chính, model dự phòng khi hết quota, model sửa JSON |
| AI | **Gemini TTS** `3.1-flash-tts-preview` · `3.8-flash-lite-tts` | Giọng đọc tiếng Việt (10 giọng) và giọng dự phòng |
| AI | **Groq Whisper** `whisper-large-v3-turbo` | Nhận dạng giọng nói, mốc thời gian từng từ |
| Dựng video | **Remotion 4.0.451**, FFmpeg 9 | Dựng `spec.json` thành MP4 ở 9:16 / 16:9 / 1:1; chuyển đổi âm thanh |
| Giao diện | **React 18.3**, Vite 5.4, TypeScript 5.9, Lucide | Trang giới thiệu, Studio, Thư viện, Lượt chạy |
| Giao diện | Archivo · Be Vietnam Pro · JetBrains Mono | Font tiêu đề, nội dung và timecode |
| Máy chủ | Node.js 24 (`http`) | API dashboard, lưu lịch sử job, API cho n8n gọi |
| Kiểm thử | Vitest 2.1, Playwright 1.60 | Unit test và kiểm tra giao diện tự động |

### Yêu cầu

- **Node.js 22.16+** (phát triển trên Node 24) và npm
- **ffmpeg** có trong `PATH`
- macOS, Linux hoặc Windows (WSL)
- API key miễn phí: **Gemini** ([aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)) và **Groq** ([console.groq.com/keys](https://console.groq.com/keys))

### Cài đặt (lần đầu)

```bash
# 1. Cài thư viện
npm ci
npm run n8n:install
npx playwright install chromium        # dùng cho xem trước và kiểm tra giao diện

# 2. Khai báo key
cp .env.example .env                   # rồi điền GEMINI_API_KEY và GROQ_API_KEY

# 3. Import credentials và workflow vào n8n của project
npm run n8n:import
```

**Credentials.** Workflow cần ba credential trong n8n với ID cố định: `motionGeminiPalm` (Google Gemini API), `motionGeminiHeader` (HTTP header `x-goog-api-key`) và `motionGroqHeader` (HTTP header `Authorization: Bearer …`). Tạo một lần trong giao diện n8n (Credentials → New) đúng các tên đó, hoặc import bằng `n8n import:credentials`.

> **Lưu ý n8n 2.40:** sau khi import bằng CLI, lần khởi động đầu tiên vẫn chạy bản cũ. Hãy chạy n8n, tắt, rồi chạy lại trước khi thử.

### Chạy

> **Docker:** `docker compose up --build` dựng cả hai service và tự import credential, workflow từ `.env`. Xem [docs/DOCKER.md](docs/DOCKER.md).

Mở hai cửa sổ terminal:

```bash
npm run n8n:start      # n8n (editor + webhook) → http://127.0.0.1:5689
npm run ui             # Kinora → http://127.0.0.1:4174
```

Lần đầu vào **http://127.0.0.1:5689**, tạo tài khoản owner của n8n để xem hai workflow **Kinora · Prompt to Video** và **Kinora · Error Handler**.

Sau đó mở **http://127.0.0.1:4174**, bấm **Mở Studio**, nhập chủ đề (ít nhất 20 ký tự), chọn thiết lập rồi bấm **Dựng phim**. Khi kịch bản hiện ra, bấm **Duyệt & thu giọng** hoặc **Yêu cầu viết lại**. Một lượt chạy thường mất khoảng 1 phút cộng thời gian bạn duyệt.

### Lệnh hữu ích

| Lệnh | Tác dụng |
|---|---|
| `npm test` | Unit test (pipeline API, kiểm tra tuỳ chọn, lưu lịch sử job) |
| `npm run audit:ui` | Dựng mọi trạng thái Studio ở 1440 / 1280 / 390 px, báo lỗi nếu có khối đè nhau hoặc tràn ngang (cần đang chạy `npm run ui`) |
| `node n8n/build-motion-agent.mjs` | Sinh lại file workflow JSON từ code |
| `npm run n8n:stop` | Tắt n8n của project |

### Xử lý sự cố

| Hiện tượng | Nguyên nhân và cách xử lý |
|---|---|
| `The service is receiving too many requests` | Gói free của Gemini giới hạn theo ngày cho từng model. Workflow đã tự chuyển model dự phòng; chờ hoặc thử lại sau. |
| TTS báo 429 khi chạy nhiều lần liên tiếp | Model TTS chỉ cho 3 request mỗi phút. Chờ một phút. |
| Sửa workflow mà không thấy thay đổi | Khởi động lại n8n hai lần sau `npm run n8n:import`. |
| Studio báo *n8n offline* | Chạy `npm run n8n:start`. |
| `Port 5689 is already in use` | `npm run n8n:stop` rồi chạy lại. |

### Cấu trúc thư mục

Xem phần [Project structure](#project-structure) ở bản tiếng Anh.

---

## Documents · Tài liệu

| Document · Tài liệu | File |
|---|---|
| Mid-term report (work allocation, results, requirements mapping) · Báo cáo giữa kỳ (phân công, kết quả, đối chiếu đề bài) | [📄 Word (.docx)](docs/Bao-cao-giua-ky-Kinora.docx) · [Markdown](docs/BAO-CAO-PHAN-CONG.md) |
| Product brief · Định hướng sản phẩm | [PRODUCT.md](PRODUCT.md) |
| Design system · Hệ thống thiết kế | [DESIGN.md](DESIGN.md) |
| n8n workflow source · Mã nguồn workflow n8n | [n8n/build-motion-agent.mjs](n8n/build-motion-agent.mjs) |

## Team · Nhóm thực hiện

Lớp **24SE1** — Trường Đại học Công nghệ Thông tin và Truyền thông Việt – Hàn (VKU), Đại học Đà Nẵng.

Nguyễn Ngọc Thái · Nguyễn Hải Lâm · Nguyễn Đức Duy · Lê Duy Khang · Nguyễn Văn Hảo

<details>
<summary>Legacy CLI toolkit · Bộ công cụ CLI gốc</summary>

The repository still contains the original Remotion + AI‑agent CLI pipeline (`/gen-video`, `/setup`, template sync, music and logo tools). See `AGENTS.md` and `docs/SKILL-*.md`. Kinora does not depend on it.

Repository vẫn giữ bộ công cụ CLI gốc (`/gen-video`, `/setup`, đồng bộ template, nhạc, logo). Xem `AGENTS.md` và `docs/SKILL-*.md`. Kinora không phụ thuộc vào phần này.

</details>

## Long videos / Video dài

Studio supports target durations of 30/45 seconds and 1, 2, 3, 5, 10, 15, 20,
30, 45, or 60 minutes. The final duration follows the generated narration;
Kinora does not accelerate or repeat audio to force an exact duration.

The workflow plans up to 60 sections, writes each section separately, and asks
for human approval of the complete script. Speech is synthesized and transcribed
in sequential parts of at most 180 words. The server decodes each part to PCM,
joins the audio, and offsets timestamps by measured part duration (including
pauses). The Director handles six scenes per request. Parts remain under
`public/<slug>/parts/`. If a run fails or is interrupted after the script was
approved (for example when the TTS quota runs out), open it in **Runs** and
press **Chạy tiếp**: a new run reuses the approved script and the same slug,
skips every part that already has both `voice.mp3` and `timeline.json`, and
continues from the voice step. Re-import the workflow after updating
(`npm run n8n:import`).

Long videos require more provider requests, quota, disk space and render time.
Human approval allows 30–120 minutes depending on target length; the workflow
execution timeout is 24 hours. After changing the workflow source, import it
and restart n8n using the setup instructions. The local tests cover a 60-minute
synthetic timeline and real audio concatenation; a full 60-minute AI generation
requires separate end-to-end validation with provider quota.
