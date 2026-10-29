# Contributing to Kinora

Kinora is a local web studio (`scripts/ui-server.mjs` + `ui/`) that drives a
project-local n8n workflow (Gemini agents, Gemini TTS, Groq Whisper) and renders
the result with Remotion. This guide covers the local setup and the pull-request
flow. A Vietnamese step-by-step guide for running the UI is in
[`docs/CHAY-UI.md`](docs/CHAY-UI.md).
The team's day-to-day process (Jira → branch → pull request → review → merge →
deploy, who may do what) is in [`docs/QUY-TRINH-VAN-HANH.md`](docs/QUY-TRINH-VAN-HANH.md).

## Requirements

- Node.js 22.16+ (Node 24 is used on the development machine) and npm
- Git and FFmpeg on `PATH`
- macOS or Linux; on Windows use WSL (the n8n scripts need a POSIX shell and `lsof`)
- Your own free API keys: Gemini (<https://aistudio.google.com/app/apikey>) and
  Groq (<https://console.groq.com/keys>)

## First-time setup

```sh
git clone https://github.com/nguyenvanhaone-boop/premium-workflow-create-video.git
cd premium-workflow-create-video
npm ci
npm run n8n:install
cp .env.example .env          # set API keys and KINORA_WEBHOOK_SECRET
npm run n8n:import            # n8n must be stopped while importing
```

Start n8n once, open <http://127.0.0.1:5689>, create your own owner account, and
create the four credentials the workflow expects (exact names):

| Credential | Type | Value |
|---|---|---|
| `motionGeminiPalm` | Google Gemini (PaLM) API | Gemini key |
| `motionGeminiHeader` | Header Auth | name `x-goog-api-key`, value = Gemini key |
| `motionGroqHeader` | Header Auth | name `Authorization`, value = `Bearer <Groq key>` |
| `motionWebhookAuth` | Header Auth | name `x-kinora-webhook-secret`, value = `KINORA_WEBHOOK_SECRET` |

n8n 2.40 serves the previously published workflow on the first boot after a CLI
import: start it, stop it, and start it again before testing.

## Running

Two terminals:

```sh
npm run n8n:start             # n8n editor + webhooks → http://127.0.0.1:5689
npm run ui                    # Kinora Studio         → http://127.0.0.1:4174
```

Or both in the background:

```sh
npm run desk:start            # note: the UI listens on 4182 in this mode
npm run desk:status
```

`npm run ui` moves to the next free port if 4174 is busy; set `UI_PORT` to pin it.
The server only accepts requests addressed to `127.0.0.1` or `localhost`, plus the
hosts in `UI_ALLOWED_HOSTS` (trusted, e.g. the Docker service name) and
`UI_PUBLIC_HOSTS` (a public domain where every API call needs a Kinora account;
see [`docs/DOCKER.md`](docs/DOCKER.md)).

## What is (not) in Git

The repository holds the web app, workflow source and JSON, renderer, motion
library, templates and their assets, and sample clips used by the UI.
Generated voice files, transcripts, MP4 exports, job history, the n8n database
and accounts, and `.env` stay local. Never commit API keys or copy your n8n
database into the repository; every collaborator runs their own services with
their own credentials.

## Pull requests

```sh
git switch main
git pull --ff-only
git switch -c <type>/<short-name>     # e.g. feat/resume-long-video, fix/tts-retry
```

Before pushing, run the same checks CI runs:

```sh
npx tsc -p tsconfig.json --noEmit
npx tsc -p ui/tsconfig.json --noEmit
for f in scripts/*.mjs n8n/build-motion-agent.mjs; do node --check "$f"; done
npm test
```

For UI changes, also run `npm run audit:ui` (needs `npm run ui` running) and
attach a screenshot to the pull request. If you change
`n8n/build-motion-agent.mjs`, commit the regenerated workflow JSON as well.

Then push and open a pull request against `main`:

```sh
git push -u origin <type>/<short-name>
```

Keep each pull request to one change, and describe how you tested it. Write the
pull request title and description in English (a course requirement): the
"PR description in English" check fails and explains why if Vietnamese prose is
left in them. Vietnamese inside `code`, code blocks or HTML comments is fine.

## Review, merge and deploy

`main` is protected by two GitHub rulesets (Settings → Rules → Rulesets).

1. **No direct pushes to `main`.** Every change, including the team lead's,
   goes through a pull request, and CI (Node 22 and Node 24) must be green.
2. **Members' pull requests:** the author adds the owner of each touched area
   as a reviewer (`.github/CODEOWNERS`, based on `docs/BAO-CAO-PHAN-CONG.md`;
   GitHub requests them automatically). The team lead reviews and approves.
3. **The team lead's pull requests:** the team lead requests all members. At
   least one member must approve before the merge.
4. **Every review conversation must be resolved** before merging, so feedback
   is either applied or answered.
5. **Only the team lead merges,** and only through a pull request. If `main`
   moved and a pull request conflicts, its author merges `main` into the
   branch, resolves the conflict and waits for CI again.
6. **Only the team lead deploys.** `main` must always be deployable; the team
   lead decides when to update the shared server
   (`https://kinora.khobot247.cc`) and is the only one with SSH access to it.
   Never change the server by hand without a pull request, and never edit
   workflows in the server's n8n editor: every deploy re-imports them from
   `n8n/`.

## Working notes

- Generation rewrites shared scene files; do not run a generation and edit
  scenes by hand in the same checkout at the same time.
- Treat `src/motion/` and `src/visuals/` as shared libraries; changes there
  affect every template.
- An interrupted job stays in the run history but does not resume
  automatically. Wait for active jobs to finish before restarting the server.
