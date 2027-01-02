#!/bin/sh
# AutoLab — Initial container environment setup
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
ENV_FILE="$REPO_ROOT/.env"
EXAMPLE_FILE="$REPO_ROOT/.env.example"

detect_runtime() {
  if [ -n "${CONTAINER_RUNTIME:-}" ]; then
    if command -v "$CONTAINER_RUNTIME" >/dev/null 2>&1; then
      printf '%s\n' "$CONTAINER_RUNTIME"
      return 0
    fi
    printf 'Error: requested CONTAINER_RUNTIME "%s" is not installed.\n' "$CONTAINER_RUNTIME" >&2
    return 1
  fi

  if command -v podman >/dev/null 2>&1; then
    printf 'podman\n'
    return 0
  fi
  if command -v docker >/dev/null 2>&1; then
    printf 'docker\n'
    return 0
  fi

  printf 'Error: neither Podman nor Docker was found in PATH.\n' >&2
  printf 'Install Podman (https://podman.io) or Docker (https://docs.docker.com/get-docker/) and re-run.\n' >&2
  return 1
}

check_compose() {
  runtime="$1"
  if [ "$runtime" = "podman" ]; then
    if podman compose version >/dev/null 2>&1; then
      printf 'Compose provider: podman compose\n'
      return 0
    fi
    if command -v podman-compose >/dev/null 2>&1; then
      printf 'Compose provider: podman-compose\n'
      return 0
    fi
  else
    if docker compose version >/dev/null 2>&1; then
      printf 'Compose provider: docker compose\n'
      return 0
    fi
    if command -v docker-compose >/dev/null 2>&1; then
      printf 'Compose provider: docker-compose\n'
      return 0
    fi
  fi

  printf 'Warning: no Compose provider detected for %s.\n' "$runtime" >&2
  return 1
}

RUNTIME=$(detect_runtime)
printf 'Detected container runtime: %s (%s)\n' "$RUNTIME" "$("$RUNTIME" --version | head -n 1)"
check_compose "$RUNTIME"

if [ ! -f "$EXAMPLE_FILE" ]; then
  printf 'Error: missing %s.\n' "$EXAMPLE_FILE" >&2
  exit 1
fi

if [ -f "$ENV_FILE" ]; then
  printf 'Preserving existing environment file: %s\n' "$ENV_FILE"
else
  cp "$EXAMPLE_FILE" "$ENV_FILE"
  printf 'Created %s from .env.example.\n' "$ENV_FILE"
fi

# Validate basic environment settings without printing credentials.
HOST_PORT_VAL=$(awk -F= '/^[[:space:]]*HOST_PORT=/{print $2; exit}' "$ENV_FILE" | tr -d '[:space:]"'\''')
if [ -n "$HOST_PORT_VAL" ]; then
  case "$HOST_PORT_VAL" in
    *[!0-9]*)
      printf 'Error: HOST_PORT in .env must be numeric.\n' >&2
      exit 1
      ;;
  esac
fi

KEY_PRESENT=$(awk -F= '/^[[:space:]]*GEMINI_API_KEY=/{gsub(/^[[:space:]"'\'']+|[[:space:]"'\'']+$/, "", $2); if (length($2) > 0) print "yes"; exit}' "$ENV_FILE")
if [ "$KEY_PRESENT" = "yes" ]; then
  printf 'Gemini API key: configured in .env (value hidden).\n'
else
  printf 'Gemini API key: not set in .env.\n'
  printf 'Set GEMINI_API_KEY in %s to enable AI scenario compilation and root-cause diagnosis.\n' "$ENV_FILE"
  printf 'AutoLab will still run without AI credentials for local simulation and preset experiments.\n'
fi

printf '\nNext steps:\n'
printf '  1. Build image:  ./scripts/build.sh\n'
printf '  2. Start app:    ./scripts/run.sh\n'
printf '  3. Check health: ./scripts/healthcheck.sh\n'

