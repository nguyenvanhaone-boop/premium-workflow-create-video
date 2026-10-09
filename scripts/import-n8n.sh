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
"$BIN" import:workflow --input="$ROOT/n8n/video-generation-workflow.json"
"$BIN" publish:workflow --id=motionDeskVideoGen
