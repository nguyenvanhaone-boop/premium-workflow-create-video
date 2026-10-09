# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
A Vietnamese university student (the project owner) who builds and demos the system for an n8n / AI-automation course midterm; secondarily the lecturer and classmates watching the live demo on a projector. The operator types a topic in Vietnamese, reviews the AI-written script, and expects a finished vertical video in about a minute.

## Product Purpose
Kinora turns one prompt into a finished short vertical video (9:16, Vietnamese voice-over, timed subtitles). Success: a prompt goes in, a human approves the script, and a playable MP4 comes out, with every pipeline stage visible and recoverable when something fails.

## Positioning
The video is produced by a multi-agent n8n workflow (research agent with Wikipedia tool, script writer, critic agent with a quality gate, human approval, Gemini TTS, Groq Whisper timestamps, director agent, Remotion render), and the dashboard shows that machinery working rather than hiding it.

## Operating Context
Runs locally: Kinora dashboard on 127.0.0.1:4174, project n8n on 127.0.0.1:5689. Free-tier Gemini and Groq keys (daily per-model quotas; 429s happen). One generation runs at a time; a run takes ~1 minute plus human review time. Demo happens on a laptop and projector.

## Capabilities and Constraints
- Templates supported by the agent pipeline: news/tech-dark, news/tech-light, news/current-affairs-dark, news/current-affairs-light. Composition is 9:16; 16:9 and 1:1 are exported from the 9:16 master over a blurred backdrop. Quality 720p/1080p; six Gemini voices; target length 30/45/60 s; optional background music.
- Stages: Intake, Research Agent, Writer ⇄ Critic, Human review, Voice (TTS), Transcribe, Director, Render.
- Human review can approve or send feedback that loops back to the writer.
- The legacy motion/beat editor for Codex-era projects is intentionally removed from the UI (server API kept).
- UI language: Vietnamese.

## Brand Commitments
- Name: **Kinora** (kinetic + aurora). Tagline: “Một câu lệnh. Một thước phim.”
- User-pinned direction (2026-10-10): cinematic editorial — warm charcoal, paper ink, one Kodak-gold accent, condensed display type; must not look AI-generated (the earlier neon/aurora dark look was rejected). Professional, modern, smooth.
- Credit line: student project, Trường Đại học Công nghệ Thông tin và Truyền thông Việt – Hàn (VKU), kept low-key.
- Landing page introduces Kinora's products (Script, Voice, Frames, Review & Runs) with real artefacts only.

## Evidence on Hand
Real generated videos and scripts under `videos/<slug>/` and job history in `n8n/data/motion-desk-jobs.json`. No users, metrics, testimonials or benchmarks exist; none may be invented.

## Product Principles
1. Show the pipeline working: every stage, its state and its failure are visible.
2. The human stays in control at the one step that matters: the script.
3. One clear path: prompt → review → video, no settings maze.
4. Failures explain themselves and say what to do next (quota, service offline).
