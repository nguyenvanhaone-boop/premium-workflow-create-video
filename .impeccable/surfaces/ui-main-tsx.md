---
version: 1
slug: "ui-main-tsx"
primary_target: "ui/main.tsx"
related_targets: ["ui/studio.tsx","ui/library.tsx","ui/runs.tsx"]
---

# Kinora dashboard (ui/)

Scope: the whole local web app — Studio, Thư viện (library), Lượt chạy (runs). Mode: Operate. Build path: code-led (Operate surface). Direction pinned by the user (cinematic dark, aurora accent, brand Kinora); concept-seed not run because the brief pins the direction.

Audience/task: student operator and projector audience; type a Vietnamese brief, watch agents work, approve the script, play the MP4; browse past videos; inspect runs and failures.

## Direction contract
THESIS: a night colour-grading suite, not an admin dashboard — the pipeline is shown as a developing film reel; refuses the cream card-grid "control center" with stat tiles.
OWN-WORLD: blue-black graphite ground (#0A0C11 → #10131A panels), aurora signal (violet #8E7BFF → teal #34E0C4) only on the primary action, the live stage and selection; Be Vietnam Pro throughout (same face the rendered videos use), JetBrains Mono only for timecodes/IDs; hairline 1px borders, 14px radii, no glass.
STORY: the operator sees services are ready, writes a brief, picks a look from real template swatches, presses Tạo video, watches each agent frame develop, approves or redirects the script, then plays the finished vertical video beside the reel.
FIRST VIEWPORT: left rail (logo, 3 nav items, service health at the bottom); Studio splits composer (left, ~56%: large prompt field, example chips, template swatches, aurora button) and the Monitor (right: 9:16 screen showing live state/approval/video; under it the 8-frame reel).
FORM: pinned direction; signature move = the "film reel" stage strip whose frames expose with aurora light as stages complete and pulse at human review. Seed key: none (pinned).
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

ADAPTATION (build): the reel sits under the composer in the left column (areas main/monitor, reel/monitor) instead of under the Monitor, so the whole Studio fits a 1440×900 first viewport and the monitor never overlaps the reel.
