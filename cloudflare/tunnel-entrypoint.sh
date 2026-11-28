#!/bin/sh
set -eu

: "${WORKER_SYNC_URL:?WORKER_SYNC_URL is required}"
: "${WORKER_SYNC_SECRET:?WORKER_SYNC_SECRET is required}"
BACKEND_INTERNAL_URL="${BACKEND_INTERNAL_URL:-http://app:3000}"
LOG_FILE="/tmp/cloudflared.log"
: > "$LOG_FILE"

cloudflared tunnel --no-autoupdate --url "$BACKEND_INTERNAL_URL" >"$LOG_FILE" 2>&1 &
TUNNEL_PID=$!

tail -n +1 -f "$LOG_FILE" &
TAIL_PID=$!

cleanup() {
  trap - TERM INT
  kill -TERM "$TUNNEL_PID" 2>/dev/null || true
  kill "$TAIL_PID" 2>/dev/null || true
  wait "$TUNNEL_PID" 2>/dev/null || true
  exit 0
}
trap cleanup TERM INT

LAST_REGISTERED=""
while kill -0 "$TUNNEL_PID" 2>/dev/null; do
  URL=$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG_FILE" 2>/dev/null | tail -n 1 || true)
  if [ -n "$URL" ] && [ "$URL" != "$LAST_REGISTERED" ]; then
    if curl -fsS --max-time 20 -X POST "$WORKER_SYNC_URL" \
      -H "Authorization: Bearer $WORKER_SYNC_SECRET" \
      -H "Content-Type: application/json" \
      --data "{\"url\":\"$URL\"}" >/tmp/sync-response.json 2>/tmp/sync-error.log; then
      echo "Registered stable proxy backend: $URL"
      LAST_REGISTERED="$URL"
    else
      echo "Could not register $URL with the Worker; retrying in 3s." >&2
    fi
  fi
  sleep 2
done

wait "$TUNNEL_PID" || true
