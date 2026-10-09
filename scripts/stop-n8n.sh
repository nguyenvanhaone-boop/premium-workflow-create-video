#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
PID_FILE="$ROOT/n8n/data/n8n.pid"
PID=$(cat "$PID_FILE" 2>/dev/null || true)
case "$PID" in ''|*[!0-9]*) echo "No project n8n PID recorded"; exit 0;; esac
COMMAND=$(ps -p "$PID" -o command= 2>/dev/null || true)
case "$COMMAND" in *"$ROOT/n8n/node_modules/"*n8n*)
  kill "$PID"
  attempts=0
  while kill -0 "$PID" 2>/dev/null; do
    attempts=$((attempts + 1))
    if [ "$attempts" -ge 20 ]; then
      echo "n8n is still shutting down. Wait before restarting."
      exit 1
    fi
    sleep 1
  done
  echo "Stopped project n8n (PID $PID)"
  ;;
*)
  echo "Recorded PID is not this project's n8n; no process stopped."
  ;;
esac
