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
"$BIN" import:workflow --input="$ROOT/n8n/motion-agent-error-workflow.json"
"$BIN" import:workflow --input="$ROOT/n8n/motion-agent-workflow.json"
"$BIN" publish:workflow --id=motionAgentErrors
"$BIN" publish:workflow --id=motionAgentPipeline
# n8n 2.40 keeps serving the previously published version on the first boot
# after a CLI import; start, stop, and start again before testing.
echo "Imported. Start n8n, then restart it once (npm run n8n:stop && npm run n8n:start) before testing."
