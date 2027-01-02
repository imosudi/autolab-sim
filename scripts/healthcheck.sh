#!/bin/sh
# AutoLab — Check local /api/health endpoint
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
ENV_FILE="$REPO_ROOT/.env"

HOST_PORT_VAL="${HOST_PORT:-}"
if [ -z "$HOST_PORT_VAL" ] && [ -f "$ENV_FILE" ]; then
  HOST_PORT_VAL=$(awk -F= '/^[[:space:]]*HOST_PORT=/{print $2; exit}' "$ENV_FILE" | tr -d '[:space:]"'\''')
fi
HOST_PORT_VAL="${HOST_PORT_VAL:-8080}"
URL="http://127.0.0.1:${HOST_PORT_VAL}/api/health"

if command -v python3 >/dev/null 2>&1; then
  python3 - "$URL" <<'EOF'
import json
import sys
import urllib.request

url = sys.argv[1]
try:
    with urllib.request.urlopen(url, timeout=5) as resp:
        status = resp.status
        body = json.loads(resp.read().decode("utf-8"))
except Exception as exc:
    print(f"Health check failed for {url}: {exc}", file=sys.stderr)
    sys.exit(1)

if status != 200 or body.get("status") != "ok":
    print(f"Unhealthy response (HTTP {status}): {body}", file=sys.stderr)
    sys.exit(1)

ai_state = "configured" if body.get("aiConfigured") else "not configured"
model = body.get("model", "unknown")
print(f"AutoLab healthy at {url} | Gemini: {ai_state} | Model: {model}")
EOF
elif command -v curl >/dev/null 2>&1; then
  BODY=$(curl -fsS --max-time 5 "$URL")
  printf 'AutoLab healthy at %s | Response: %s\n' "$URL" "$BODY"
else
  printf 'Error: neither python3 nor curl is available to run the health check.\n' >&2
  exit 1
fi

