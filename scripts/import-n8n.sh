#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
export N8N_USER_FOLDER="$ROOT/n8n/data"
export N8N_DIAGNOSTICS_ENABLED=false
BIN="$ROOT/n8n/node_modules/.bin/n8n"
if lsof -nP -a -tiTCP:"${MOTION_N8N_PORT:-5689}" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Run npm run n8n:stop before importing. Then restart with npm run n8n:start."
  exit 1
fi
# Regenerate the Motion Agent workflows from n8n/build-motion-agent.mjs, then import + publish.
KINORA_UI_URL="${KINORA_UI_URL:-http://127.0.0.1:${UI_PORT:-4174}}" node "$ROOT/n8n/build-motion-agent.mjs"
# Sub-workflows first, then the orchestrator that calls them. n8n 2.x runs the published
# version of a sub-workflow, so every file is published, not only the orchestrator.
for FILE in "$ROOT"/n8n/subworkflows/*.json "$ROOT/n8n/motion-agent-error-workflow.json" "$ROOT/n8n/motion-agent-workflow.json"; do
  "$BIN" import:workflow --input="$FILE"
  "$BIN" publish:workflow --id="$(node -p "require(process.argv[1]).id" "$FILE")"
done
# View-only map of every step (no trigger): imported, never published.
"$BIN" import:workflow --input="$ROOT/n8n/motion-agent-overview.json"
# n8n 2.40 keeps serving the previously published version on the first boot
# after a CLI import; start, stop, and start again before testing.
echo "Imported. Start n8n, then restart it once (npm run n8n:stop && npm run n8n:start) before testing."
