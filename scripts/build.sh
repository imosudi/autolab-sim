#!/bin/sh
# AutoLab — Build the multi-stage container image
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
IMAGE_TAG="${IMAGE_TAG:-autolab-sim:latest}"

if [ -n "${CONTAINER_RUNTIME:-}" ]; then
  RUNTIME="$CONTAINER_RUNTIME"
elif command -v podman >/dev/null 2>&1; then
  RUNTIME="podman"
elif command -v docker >/dev/null 2>&1; then
  RUNTIME="docker"
else
  printf 'Error: neither Podman nor Docker is installed.\n' >&2
  exit 1
fi

printf 'Building AutoLab image "%s" using %s...\n' "$IMAGE_TAG" "$RUNTIME"
"$RUNTIME" build \
  -f "$REPO_ROOT/Containerfile" \
  -t "$IMAGE_TAG" \
  "$REPO_ROOT"

printf 'Build succeeded: %s\n' "$IMAGE_TAG"

