#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
export N8N_USER_FOLDER="$ROOT/n8n/data"
export N8N_PORT="${MOTION_N8N_PORT:-5689}"
export N8N_LISTEN_ADDRESS=127.0.0.1
export N8N_EDITOR_BASE_URL="http://127.0.0.1:${N8N_PORT}"
export N8N_WEBHOOK_URL="http://127.0.0.1:${N8N_PORT}/"
export N8N_RUNNERS_BROKER_PORT=5690
export N8N_SECURE_COOKIE=false
export N8N_DIAGNOSTICS_ENABLED=false
mkdir -p "$N8N_USER_FOLDER"
if lsof -nP -a -tiTCP:"$N8N_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Port $N8N_PORT is already in use. Stop the project instance first."
  exit 1
fi
echo $$ > "$N8N_USER_FOLDER/n8n.pid"
cd "$ROOT/n8n"
exec "$ROOT/n8n/node_modules/.bin/n8n" start
