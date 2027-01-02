#!/bin/sh
# AutoLab — Stop the containerised service cleanly
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)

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

printf 'Stopping AutoLab container service...\n'
run_compose down
printf 'AutoLab stopped cleanly (configuration and images preserved).\n'

