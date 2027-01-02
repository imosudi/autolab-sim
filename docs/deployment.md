# AutoLab Deployment Guide

This guide covers building, configuring, securing, and operating AutoLab as a portable, stateless single-container application using **Docker** or **Podman**.

---

## 1. Deployment Architecture

AutoLab serves both the compiled React frontend (`dist/`) and the Python Flask API (`/api/*`) from the same origin through Gunicorn inside a single container:

```text
             User Browser
                  |
                  v
       Host Port (${HOST_PORT:-8080})
                  |
                  v
          AutoLab Container
       (Gunicorn + Flask, :8080)
          +-------+-------+
          |               |
          v               v
      React SPA        Flask API
      /app/dist         /api/*
                          |
                          v
                   Google Gemini API
```

### Multi-Stage Build (`Containerfile`)

1. **Stage 1 (`node:22-alpine`):** Installs Node.js dependencies reproducibly via `npm ci` (using `package-lock.json`) and builds the frontend into `/app/dist`.
2. **Stage 2 (`python:3.12-slim`):** Installs pinned Python runtime dependencies from `server/requirements.lock`, copies `/app/dist` and `server/`, and launches Gunicorn (`server.app:app`) as the unprivileged `autolab` user (`UID 10001`).

Node.js, npm, Git history, local virtual environments, and `.env` files are excluded from the runtime image via `.dockerignore` and `.containerignore`.

---

## 2. Prerequisites

- **Container runtime:** Docker (`docker compose`) **or** Podman (`podman-compose` / `podman compose`).
- **Gemini API key (optional):** Required only for AI scenario compilation (`POST /api/compile`) and root-cause diagnosis (`POST /api/diagnose`). AutoLab operates fully for preset and manual simulations without AI credentials.

---

## 3. Environment Configuration

Run `./scripts/setup.sh` or copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Never commit `.env` or embed real API keys in image layers or build arguments.

### Environment Variables

| Variable | Consumed By | Default | Description |
|---|---|---|---|
| `HOST_PORT` | Compose | `8080` | Host port mapped to container port `8080`. |
| `GEMINI_API_KEY` | Flask | *(empty)* | Google Gemini API key. Leave blank to run without AI features. |
| `GEMINI_MODEL` | Flask | `gemini-3.5-flash-lite` | Gemini model identifier (for example `gemini-3.5-flash-lite`, `gemini-3.8-flash`, `gemini-4-helium`, `gemini-4-carbon`, `gemini-4-hydrogen`, `gemini-4-neon`). |
| `PORT` | Flask / Gunicorn | `8080` | Internal HTTP port bound inside the container. |
| `RATE_LIMIT_RPM` | Flask | `20` | Sliding-window API rate limit per client IP per minute. |
| `MAX_REQUEST_BYTES` | Flask | `1048576` | Maximum HTTP request payload size in bytes (`1 MiB`). |
| `GEMINI_TIMEOUT` | Flask | `30` | Upstream Gemini API request timeout in seconds. |
| `TRUST_PROXY` | Flask | `false` | Set `true` only when deployed behind a trusted reverse proxy that sets `X-Forwarded-For`. |
| `CORS_ALLOW_ORIGIN` | Flask | *(unset)* | Optional `Access-Control-Allow-Origin` header for cross-origin development. |

> **Tip for reasoning models:** When using higher-latency models such as `gemini-4-neon`, increase `GEMINI_TIMEOUT` (for example `60`) and Gunicorn's `--timeout` accordingly.

---

## 4. Quick Start (Portable Scripts)

All scripts in `scripts/` are POSIX-compliant and can be executed from any working directory. Set `CONTAINER_RUNTIME=docker` or `CONTAINER_RUNTIME=podman` to force a specific runtime.

```bash
# 1. Verify runtime and initialise .env (preserves existing .env)
./scripts/setup.sh

# 2. Build the multi-stage container image (autolab-sim:latest)
./scripts/build.sh

# 3. Start AutoLab in detached mode via compose.yml
./scripts/run.sh

# 4. Verify container health and Gemini configuration status
./scripts/healthcheck.sh

# 5. Stop the container cleanly (preserves .env and built image)
./scripts/stop.sh
```

Override the host port without editing `.env`:

```bash
HOST_PORT=8081 ./scripts/run.sh
HOST_PORT=8081 ./scripts/healthcheck.sh
```

---

## 5. Direct Docker and Podman Workflows

### Docker

```bash
docker build -f Containerfile -t autolab-sim:latest .
docker compose -f compose.yml --env-file .env up -d
docker compose -f compose.yml ps
docker compose -f compose.yml logs -f autolab
docker compose -f compose.yml down
```

### Podman

```bash
podman build -f Containerfile -t autolab-sim:latest .
podman-compose -f compose.yml --env-file .env up -d
podman ps
podman-compose -f compose.yml logs -f autolab
podman-compose -f compose.yml down
```

### Running Without Gemini Credentials

```bash
GEMINI_API_KEY="" docker compose -f compose.yml up -d
```

`GET /api/health` will report `"aiConfigured": false` while the React Lab Bench and deterministic simulation engine remain fully usable.

---

## 6. Security Hardening and Resource Controls

`compose.yml` applies the following production defaults:

- **Non-root execution:** Runs as `autolab` (`UID 10001`, `/usr/sbin/nologin`).
- **Read-only root filesystem (`read_only: true`):** Prevents runtime writes to `/app`.
- **Bounded temporary storage (`tmpfs`):** Mounts `/tmp` (`rw,noexec,nosuid,size=64m`) for Gunicorn worker heartbeat files (`--worker-tmp-dir /tmp --no-control-socket`).
- **Privilege restriction:** `no-new-privileges:true` and `cap_drop: [ALL]`.
- **Resource limits:** `mem_limit: 512m` and `cpus: "1.0"`.
- **Static serving safety:** Flask serves `index.html` with `Cache-Control: no-cache`, blocks path traversal outside `/app/dist`, and returns `404` for missing `/assets/*` and `/api/*` paths.

---

## 7. Health Monitoring and Operations

- **Application URL:** `http://127.0.0.1:${HOST_PORT:-8080}`
- **Health endpoint:** `GET http://127.0.0.1:${HOST_PORT:-8080}/api/health`

Expected healthy JSON response:

```json
{
  "status": "ok",
  "aiConfigured": true,
  "model": "gemini-3.5-flash-lite"
}
```

The container health check invokes Python's standard library (`urllib.request`) every `30s` (`timeout: 5s`, `retries: 3`, `start_period: 10s`) and never triggers a Gemini generation request.

### Scaling and Rate-Limiting Notes

- **Gunicorn concurrency:** Default command uses `--workers 2 --threads 4 --timeout 60`. Adjust worker and thread counts to match available vCPUs and memory.
- **Process-local rate limiting:** AutoLab's in-memory sliding-window rate limiter (`RATE_LIMIT_RPM`) is per Gunicorn worker process. For strict global limits across multiple workers or replicas, enforce rate limiting at a reverse proxy (such as Nginx, Caddy, or a cloud load balancer) and set `TRUST_PROXY=true`.

---

## 8. Single-Host and Cloud PaaS Notes

### Behind a Reverse Proxy (VPS / Linux Host)

1. Keep AutoLab bound locally (`127.0.0.1:${HOST_PORT}:8080` or firewall host port `8080`).
2. Terminate TLS at Nginx/Caddy and forward `X-Forwarded-For`.
3. Set `TRUST_PROXY=true` in `.env`.

### Container Platforms (e.g. Google Cloud Run)

- The container binds `0.0.0.0:${PORT}` dynamically (`PORT` defaults to `8080`), requires no persistent disk, and exposes `/api/health` for startup/liveness probes.
- Inject `GEMINI_API_KEY` via the platform's secret manager rather than baking `.env` into the image.

---

## 9. Troubleshooting

| Symptom | Cause | Resolution |
|---|---|---|
| Port binding fails on startup | Another service is using port `8080` | Set `HOST_PORT=8081` in `.env` or prefix `HOST_PORT=8081 ./scripts/run.sh`. |
| UI shows `Gemini Not Configured` | `GEMINI_API_KEY` is empty or unset | Populate `GEMINI_API_KEY` in `.env`, then run `./scripts/stop.sh && ./scripts/run.sh`. |
| `/api/compile` returns `503` with a valid key | Configured `GEMINI_MODEL` is unavailable for your account | Set `GEMINI_MODEL` to an active model (such as `gemini-3.5-flash-lite` or `gemini-3.8-flash`) and restart. |
| Browser reports worker load failure after rebuild | Cached `index.html` referencing an old hashed worker file | Perform a hard refresh (`Ctrl+Shift+R`). |
| Podman warns `HEALTHCHECK is not supported for OCI image format` | Podman defaults to OCI image format | Safe to ignore when using `compose.yml` (which defines `healthcheck:`), or pass `--format docker` to `podman build`. |

