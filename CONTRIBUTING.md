# Local development

Use Node.js 22.16+ (Node.js 24 is used on the current development machine), npm,
Git, and Codex CLI. The service scripts use a POSIX shell and `lsof`; on Windows,
use WSL. Install FFmpeg for video/audio verification.

```sh
git clone https://github.com/nguyenvanhaone-boop/premium-workflow-create-video.git
cd premium-workflow-create-video
npm ci
cp .env.example .env
npm run n8n:install
npm run desk:start
```

Open `http://127.0.0.1:5689` and create your own local n8n owner account.
Import and publish the supplied workflow with the instance stopped:

```sh
npm run n8n:stop
npm run n8n:import
npm run desk:start
npm run desk:status
```

Open Motion Desk at `http://127.0.0.1:4182`. Use Generate to write a brief,
choose a template and audio mode, then follow the job in Overview or Activity.
The n8n workflow starts and polls one local Codex runner; the eight video stages
are executed inside that runner.

Configure your own TTS/STT keys in `.env`. Run `codex login` to configure your own
Codex account. Generation requires working model and approval-provider credentials;
an expired session or missing approval credentials can stop generation even when
the dashboard and n8n are online.

## Included source and local artifacts

The repository includes the dashboard, workflow JSON, motion library, templates,
template assets, and two example specs imported by the current video source.
Generated voice files, transcripts, MP4 exports, job logs, n8n accounts/database,
and `.env` are local and are not shared through Git. The example specs do not
include their audio, so generate a new project or supply matching local media
before attempting to render those example videos.

Do not commit API keys or copy your n8n database into the repository. Each
collaborator runs their own services and configures their own credentials.

## Editing together

```sh
git switch main
git pull --ff-only
git switch -c feat/your-change
# Edit source, then validate:
npm test
npx tsc -p ui/tsconfig.json --noEmit
node --check scripts/ui-server.mjs
git add <changed-files>
git commit -m "Describe the change"
git push -u origin feat/your-change
```

Open a pull request to `main` for review. Generation rewrites shared scene files;
avoid simultaneous generation and manual scene edits in the same checkout.
Preserve `src/motion/` and `src/visuals/` as shared libraries.

An interrupted job remains visible in local history but does not resume
automatically. Wait for active jobs to finish before restarting Motion Desk.
