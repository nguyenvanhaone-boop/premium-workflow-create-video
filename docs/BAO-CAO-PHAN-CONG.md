# BÁO CÁO GIỮA KỲ — PHÂN CÔNG CÔNG VIỆC

**Đề tài:** Kinora — Hệ thống multi-agent trên n8n tự động tạo video ngắn từ một câu lệnh
**Học phần:** Chuyên đề 2 — No-code / Low-code Automation (n8n)
**Lớp:** 24SE1 — Trường Đại học Công nghệ Thông tin và Truyền thông Việt – Hàn (VKU), Đại học Đà Nẵng

| STT | Thành viên | Phụ trách |
|---|---|---|
| 1 | **Nguyễn Ngọc Thái** | Kiến trúc & các AI agent trong n8n · Thương hiệu & giao diện (UI/UX) |
| 2 | **Nguyễn Văn Hảo** | Luồng điều khiển n8n & Pipeline API · Bộ dựng video 9:16 / 16:9 / 1:1 |
| 3 | Nguyễn Hải Lâm | Hạ tầng & cấu hình n8n tự host · Nội dung mẫu, thư viện & tài liệu |
| 4 | Nguyễn Đức Duy | Tích hợp giọng đọc Gemini TTS · Nhận dạng giọng nói & căn nhịp (STT) |
| 5 | Lê Duy Khang | Kiểm thử tự động & unit test · Giám sát lượt chạy & tình huống lỗi |

---

## 1. Tóm tắt sản phẩm

Người dùng nhập một chủ đề bằng tiếng Việt trên web Kinora. Workflow n8n **Kinora · Prompt to Video** (49 node) điều phối toàn bộ quy trình:

`Webhook → Research Agent (tool Wikipedia) → Script Writer ⇄ Critic Agent → Người dùng duyệt (Wait node) → Gemini TTS → Groq Whisper STT → Director Agent → Kiểm tra spec → Render Remotion → Thông báo kết quả`

- Video xuất ra ở **9:16, 16:9 hoặc 1:1** với bố cục riêng cho từng khung, chất lượng **720p / 1080p**, **6 giọng đọc**, độ dài **30 / 45 / 60 giây**, có/không nhạc nền.
- Xử lý lỗi nhiều lớp: retry 3 lần cho mọi lệnh HTTP, **model dự phòng** khi Gemini hết quota, kiểm tra "có audio hay không" trước khi lưu, **Error Workflow** báo lỗi về dashboard.
- Có giao diện web hoàn chỉnh: trang giới thiệu, Studio (thiết lập + xem trước + duyệt kịch bản), Thư viện, Lượt chạy.

## 2. Phân chia module

| Module | Phụ trách | Nội dung chính | Sản phẩm (file) |
|---|---|---|---|
| M1. Kiến trúc & các AI agent trong n8n | **Nguyễn Ngọc Thái** | Kiến trúc web – n8n – renderer và định dạng `spec.json`; Research Agent + tool Wikipedia, Script Writer, Critic Agent, Director Agent; prompt, JSON schema, 3 model Gemini | `n8n/build-motion-agent.mjs`, `n8n/motion-agent-workflow.json`, `PRODUCT.md` |
| M2. Thương hiệu & giao diện (UI/UX) | **Nguyễn Ngọc Thái** | Thương hiệu Kinora và hệ thống thiết kế; trang giới thiệu có ô nhập câu lệnh và dải phim thật; Studio dạng phần mềm dựng phim với bảng thiết lập, sân khấu xem trước, màn duyệt | `ui/landing.tsx`, `ui/studio.tsx`, `ui/styles.css` |
| M3. Luồng điều khiển n8n & Pipeline API | **Nguyễn Ngọc Thái**, **Nguyễn Văn Hảo** | Webhook nhận yêu cầu, kiểm tra đầu vào, Human-in-the-loop bằng Wait node, retry, vòng chờ render, Error Workflow; API cho n8n gọi để lưu artifact, render và duyệt | `n8n/motion-agent-error-workflow.json`, `scripts/ui-pipeline.mjs`, `scripts/ui-server.mjs` |
| M4. Bộ dựng video 9:16 / 16:9 / 1:1 | **Nguyễn Văn Hảo** | Composition Remotion đọc `spec.json` cho video dọc; bố cục 16:9 và 1:1 dựng thật theo bảng màu từng phong cách: tiêu đề, thẻ số liệu, phụ đề có nền; xuất 720p / 1080p | `src/spec-video/SpecVideo.tsx`, `src/spec-video/Frames.tsx`, `src/spec-video/index.ts` |
| M5. Hạ tầng n8n, nội dung mẫu & tài liệu | Nguyễn Hải Lâm | Cài đặt n8n tự host, credentials và API key, script import / khởi động / dừng; chọn 4 phong cách, clip mẫu, trang Thư viện, README song ngữ | `scripts/import-n8n.sh`, `ui/library.tsx`, `README.md` |
| M6. Giọng đọc & nhận dạng giọng nói | Nguyễn Đức Duy | Tích hợp Gemini TTS (6 giọng, chuyển PCM/WAV sang MP3, TTS dự phòng), giọng mẫu; Groq Whisper lấy timestamp từng từ, căn thời lượng cảnh theo giọng đọc | Các node TTS/STT trong workflow, `ui/voices/` |
| M7. Kiểm thử & giám sát | Lê Duy Khang | Unit test, bộ kiểm tra giao diện tự động, trang Lượt chạy (tỉ lệ thành công, thời gian, lỗi), thử các tình huống lỗi quota | `scripts/*.test.js`, `scripts/audit-ui-layout.mjs`, `ui/runs.tsx` |

## 3. Chi tiết công việc từng thành viên

### Nguyễn Ngọc Thái — Kiến trúc & các AI agent trong n8n · Thương hiệu & giao diện (UI/UX)
- Thiết kế kiến trúc ba lớp web Kinora ↔ n8n ↔ renderer Remotion và định dạng `spec.json`; cùng Hảo xây dựng luồng điều khiển n8n.
- Xây dựng Research Agent dùng tool Wikipedia và Script Writer viết lời dẫn tiếng Việt theo độ dài 30 / 45 / 60 giây người dùng chọn.
- Xây dựng Critic Agent chấm điểm và trả bản nháp dưới 7 điểm, Director Agent dàn chữ trên cảnh; viết prompt và JSON schema cho từng agent.
- Cấu hình 3 model Gemini (chính, dự phòng khi hết quota, sửa JSON); xử lý sự cố model bị ngừng cho tài khoản mới và quota theo ngày.
- Xây dựng thương hiệu Kinora (tên, logo, bảng màu) và hệ thống giao diện "biên tập điện ảnh" dùng chung cho mọi màn hình.
- Thiết kế trang giới thiệu: ô nhập câu lệnh dùng được ngay, dải phim thật, giới thiệu 4 sản phẩm, quy trình 8 bước và thư viện phim.
- Thiết kế Studio dạng phần mềm dựng phim: thanh câu lệnh, bảng thiết lập, sân khấu xem trước có transport và màn duyệt kịch bản.

### Nguyễn Văn Hảo — Luồng điều khiển n8n & Pipeline API · Bộ dựng video 9:16 / 16:9 / 1:1
- Xây dựng luồng điều khiển workflow: webhook nhận yêu cầu, kiểm tra đầu vào, retry cho 19 lệnh HTTP, vòng chờ render và Error Workflow.
- Xây dựng Human-in-the-loop bằng Wait node và webhook duyệt, cùng nhánh gửi góp ý của người dùng về cho agent viết lại kịch bản.
- Viết bộ sinh workflow bằng code (`build-motion-agent.mjs`) kèm bước kiểm tra lúc build để chặn lỗi biểu thức trước khi import vào n8n.
- Xây dựng Pipeline API cho n8n gọi: lưu artifact, nhận timeline, khởi động và theo dõi render, chuyển tiếp quyết định duyệt bằng runner token.
- Xây dựng renderer Remotion đọc `spec.json` từ n8n, dùng lại các cảnh hook / body / ending của template tin tức cho video dọc 9:16.
- Lập trình bố cục 16:9 và 1:1 dựng thật theo bảng màu từng phong cách: tiêu đề, thẻ số liệu, thanh tiến độ cảnh, phụ đề có nền.
- Xử lý xuất video 720p hoặc 1080p và kiểm chứng end-to-end bằng các lượt chạy thật ở cả ba khung hình 9:16, 16:9 và 1:1.

### Nguyễn Hải Lâm — Hạ tầng & cấu hình n8n tự host · Nội dung mẫu, thư viện & tài liệu
- Cài đặt n8n tự host ngay trong project (cổng 5689, dữ liệu riêng), tạo tài khoản owner và publish hai workflow lên môi trường chạy.
- Quản lý credentials Gemini, Groq và file `.env`; viết các script import, khởi động và dừng n8n, bảo đảm API key không bị đưa lên git.
- Chọn 4 phong cách tin tức (Tech sáng/tối, Thời sự sáng/tối) và dựng clip mẫu cho từng phong cách ở cả 3 khung hình.
- Làm trang Thư viện video: hiển thị đúng tỉ lệ từng video, lọc theo phong cách, tìm theo tiêu đề, xem nhanh và tải MP4.
- Viết README song ngữ Anh – Việt gồm giới thiệu, sơ đồ kiến trúc, hướng dẫn cài đặt, cách chạy và bảng xử lý sự cố.

### Nguyễn Đức Duy — Tích hợp giọng đọc Gemini TTS · Nhận dạng giọng nói & căn nhịp (STT)
- Tích hợp Gemini TTS qua lệnh HTTP trong n8n, cấu hình 6 giọng đọc tiếng Việt để người dùng chọn trong Studio trước khi dựng.
- Chuyển âm thanh PCM / WAV sang MP3 bằng ffmpeg; thiết lập model TTS dự phòng và nhánh kiểm tra audio rỗng khi model chính lỗi.
- Tạo bộ giọng mẫu cho cả 6 giọng để người dùng nghe thử trên trang giới thiệu và trong bảng chọn giọng đọc của Studio.
- Tích hợp Groq Whisper gửi file dạng multipart để lấy mốc thời gian từng từ, làm dữ liệu cho phụ đề trong video đầu ra.
- Viết thuật toán căn ranh giới cảnh theo số từ kịch bản, để mỗi cảnh xuất hiện đúng lúc giọng đọc nói tới nội dung đó.

### Lê Duy Khang — Kiểm thử tự động & unit test · Giám sát lượt chạy & tình huống lỗi
- Viết 13 unit test cho pipeline API, kiểm tra tuỳ chọn video và lưu lịch sử job, chạy lại sau mỗi lần thay đổi mã nguồn.
- Xây dựng bộ kiểm tra giao diện tự động `npm run audit:ui` cho 11 trạng thái Studio trên 3 kích thước màn hình khác nhau.
- Phát hiện các lỗi khối chồng lấn và tràn ngang trên điện thoại, ghi nhận lại để sửa và kiểm tra lại cho đến khi không còn lỗi.
- Làm trang Lượt chạy hiển thị tỉ lệ thành công, thời gian trung bình, tiến độ từng bước, nhật ký và liên kết execution n8n.
- Thử nghiệm các tình huống lỗi như hết quota, n8n ngừng chạy, quá hạn duyệt kịch bản, và ghi lại cách xử lý vào tài liệu.

## 4. Kết quả đạt được (số liệu đo trên máy chạy thử)

| Chỉ số | Giá trị |
|---|---|
| Tổng số lượt chạy | 12 |
| Lượt chạy thành công | 7 (5 lượt lỗi phát sinh trong giai đoạn phát triển, đã được khắc phục) |
| Thời gian trung bình từ câu lệnh tới MP4 (gồm thời gian duyệt) | ~1 phút 27 giây |
| Lượt chạy nhanh nhất | 49 giây |
| Điểm Critic Agent cho các kịch bản được duyệt | 9 – 10 / 10 |
| Định dạng đã kiểm chứng bằng lượt chạy thật | 9:16 · 16:9 (1280×720) · 1:1 (720×720) |
| Kiểm thử | 13/13 unit test đạt · kiểm tra giao diện tự động không phát hiện lỗi |

## 5. Đối chiếu yêu cầu đề bài

| Công nghệ trong ma trận | Mức độ | Thể hiện trong Kinora |
|---|---|---|
| Webhook | Hoàn thành | Web → n8n; Wait node nhận quyết định duyệt qua webhook |
| REST API | Hoàn thành | Gemini, Groq, pipeline API nội bộ |
| LLM | Hoàn thành | Lập dàn ý, viết, chấm điểm, dàn cảnh |
| AI Agent / Tool calling | Hoàn thành | Research Agent dùng tool Wikipedia |
| STT / TTS | Hoàn thành | Gemini TTS, Groq Whisper |
| Human-in-the-loop | Hoàn thành | Duyệt / yêu cầu viết lại kịch bản |
| Docker / Self-hosting | Một phần | n8n tự host trong project; Docker Compose ở cuối kỳ |
| Queue / Event-driven | Một phần | Sự kiện tiến độ, vòng chờ render; chưa có hàng đợi nhiều job |
| Monitoring | Một phần | Trang Lượt chạy, Error Workflow; chưa có cảnh báo |
| Database | Cuối kỳ | Lưu lượt chạy vào cơ sở dữ liệu |
| RAG | Cuối kỳ | Kho tài liệu + vector store cho Research Agent |
| OAuth | Cuối kỳ | Đăng video lên YouTube |

## 6. Kế hoạch cuối kỳ

| Hạng mục | Phụ trách |
|---|---|
| RAG: tải tài liệu, nhúng Gemini embeddings, vector store, nối vào Research Agent | Nguyễn Ngọc Thái |
| Hàng đợi nhiều job, đăng video lên YouTube qua OAuth | Nguyễn Văn Hảo |
| Docker Compose cho toàn hệ thống (n8n + Kinora + cơ sở dữ liệu) | Nguyễn Hải Lâm |
| Nhận câu lệnh bằng giọng nói (voice input) | Nguyễn Đức Duy |
| Database lưu lượt chạy + bảng số liệu giám sát + cảnh báo lỗi | Lê Duy Khang |
