# Motion Desk (legacy)

> **Legacy.** This page describes the earlier Motion Desk flow that started a local Codex runner. Kinora no longer uses it: every generation now goes through the n8n Motion Agent workflow (`n8n/build-motion-agent.mjs`). See `README.md` and `CONTRIBUTING.md` for the current setup.

Motion Desk is a local control panel for video projects in this repository. It edits existing motion specifications and launches the `/gen-video` pipeline through local Codex or the project-local n8n workflow.

## Start

Start both local services in the background (logs in `n8n/data/`):

```bash
npm run desk:start
npm run desk:status
```

This uses dashboard port 4182 and n8n port 5689 by default, reuses healthy services,
and does not depend on the terminal staying open. It does not install login-time
autostart or automatically resume interrupted jobs. For foreground UI development:

```bash
npm run ui
```

Open the URL printed by the command, usually `http://127.0.0.1:4174`.

The dashboard can:

- switch between discovered projects and jump the MP4 preview to a scene;
- edit supported motion timing fields, easing and voice cue anchors;
- save with a revision check and a backup under `videos/<slug>/ui-backups/`;
- resolve cue anchors, run motion verification, render a preview, and render one still frame;
- show job status and the latest output link without exposing arbitrary filesystem commands.
- open the Generation Desk to write a brief, choose a registry template/audio mode, and launch the existing `/gen-video` workflow through local Codex;
- send the same job to a local n8n webhook and receive stage callbacks in the dashboard;
- show a live generation board for `Setup → Planner → Teller → Audio → Transcribe → Spec → Coder → Render`.

The current Remotion source is coupled to the Bresenham project, so only `2026-10-01-bresenham-explained` can be edited or rendered. Other projects remain available for preview and metadata inspection. Scene 6 keeps its duration fields locked because the scene uses a fixed decision state machine.

Set `UI_PORT` when another local service owns the default port:

```bash
UI_PORT=4180 npm run ui
```

## n8n bridge

Install and start the project-local n8n instance with:

```bash
npm run n8n:install
npm run n8n:import
npm run n8n:start
```

The editor is available at `http://127.0.0.1:5689`. `n8n:import` imports and publishes the workflow once; restart n8n after changing the JSON.

```text
http://127.0.0.1:5689/webhook/motion-desk-generate
```

The project-local n8n database and encryption config live in `n8n/data/.n8n` (ignored by Git). This instance does not use `~/.n8n`. The npm runtime is pinned to 2.40.7 under `n8n/node_modules`, separate from the video app's dependencies. Editor/webhook port is 5689; task broker port is 5690. Set `MOTION_N8N_PORT` consistently for both services if changing the editor port.

The workflow calls Motion Desk's token-protected runner endpoint, polls every three seconds until completion, and records a failed execution if the pipeline fails. The local Codex runner uses `codex exec --approve-for-me`; this is the current CLI equivalent of the removed `--full-auto` flag. Shell execution is not required inside n8n. Motion Desk shows logs and an estimated stage/progress inferred from runner output; these percentages are not measurements of remaining render time. A zero exit code without the expected MP4 is reported as failed.

Start Motion Desk separately (`UI_PORT=4182 npm run ui`), choose **Viết content & gent → n8n webhook**, then enter the brief and template. The default webhook is already configured. **Mở workflow n8n** opens the editor; the running job also links to its execution. The first editor visit asks you to create your own local owner account; webhook execution already works without completing that browser setup.

Stop with `npm run n8n:stop`; it only signals the recorded process when its command belongs to this project. For workflow updates, stop n8n, run `npm run n8n:import`, then start again. Stopping preserves all workflows and execution history. Back up the entire `n8n/data/.n8n` directory while stopped, including `config`, to preserve the credential encryption key.

Validation: health/readiness and published webhook checked; real n8n polling tested with a fixture runner, plus the Motion Desk missing-output failure path. No new video was rendered during this installation check. Generation jobs currently live in Motion Desk memory and do not resume after restarting that service.

## 2026-10-09 runner repair

Generation Desk now opens by default, remembers the selected job ID and recent metadata in browser storage, and reattaches to live status/logs after refresh or panel reopen. `GET /api/generation` lists recent jobs on updated servers. The UI also supports the previous server's GET-by-ID endpoint; `ui/generation-recovery.json` supplies execution 8's job ID to recover it in a fresh browser without restarting its active runner. This file contains an ID only, not tokens or the brief. Backend job history is still in memory; browser recovery does not resume processes after a server restart.

Execution 5 reached the runner but remained at Setup with `Reading additional input from stdin...`, then failed at `Read Pipeline Status` when Motion Desk went offline. The subprocess now inherits a closed stdin (`stdio: ['ignore', 'pipe', 'pipe']`) because the brief is already passed as an argument. A regression test uses a child that must receive EOF before it can exit. The real runner returned `MOTION_RUNNER_OK`; token refresh warnings still appeared and a full video render was not performed.

The published workflow now checks `/api/health` before launching the runner and routes HTTP errors to `Runner Service Unavailable`. Execution 6 verified health/runner/polling success with fixtures; execution 7 verified the offline branch. These executions are connectivity tests, not generated videos.

The eight generation stages still run within one Codex process. n8n orchestrates that process; it does not yet execute eight independent stage workers. Adding boxes alone would not provide per-stage retries or resume.

Before the workflow update, its nodes/connections/settings were saved to `n8n/data/workflow-before-2026-10-09.json`. To roll back the workflow, stop n8n, import that backup with the project-local CLI and `N8N_USER_FOLDER` set to this project's `n8n/data`, publish `motionDeskVideoGen`, and restart n8n. Do not roll back while an execution is active.
