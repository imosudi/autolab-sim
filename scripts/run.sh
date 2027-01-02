#!/bin/sh
# AutoLab — Start the containerised service via Compose
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
ENV_FILE="$REPO_ROOT/.env"

run_compose() {
  if [ "${CONTAINER_RUNTIME:-}" = "docker" ]; then
    docker compose -f "$REPO_ROOT/compose.yml" "$@"
  elif [ "${CONTAINER_RUNTIME:-}" = "podman" ]; then
    if command -v podman-compose >/dev/null 2>&1; then
      podman-compose -f "$REPO_ROOT/compose.yml" "$@"
    else
      podman compose -f "$REPO_ROOT/compose.yml" "$@"
    fi
  elif command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    docker compose -f "$REPO_ROOT/compose.yml" "$@"
  elif command -v podman-compose >/dev/null 2>&1; then
    podman-compose -f "$REPO_ROOT/compose.yml" "$@"
  elif command -v podman >/dev/null 2>&1 && podman compose version >/dev/null 2>&1; then
    podman compose -f "$REPO_ROOT/compose.yml" "$@"
  else
    printf 'Error: no supported Compose command found.\n' >&2
    exit 1
  fi
}

HOST_PORT_VAL="${HOST_PORT:-}"
if [ -z "$HOST_PORT_VAL" ] && [ -f "$ENV_FILE" ]; then
  HOST_PORT_VAL=$(awk -F= '/^[[:space:]]*HOST_PORT=/{print $2; exit}' "$ENV_FILE" | tr -d '[:space:]"'\''')
fi
HOST_PORT_VAL="${HOST_PORT_VAL:-8080}"

printf 'Starting AutoLab container service...\n'
if [ -f "$ENV_FILE" ]; then
  run_compose --env-file "$ENV_FILE" up -d
else
  run_compose up -d
fi

printf 'AutoLab is starting at: http://127.0.0.1:%s\n' "$HOST_PORT_VAL"
printf 'Health endpoint:        http://127.0.0.1:%s/api/health\n' "$HOST_PORT_VAL"

