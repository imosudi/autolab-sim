# ==============================================================================
# AutoLab — Single-Container Multi-Stage Build (Docker & Podman Compatible)
# ==============================================================================

# ------------------------------------------------------------------------------
# Stage 1: Frontend build (Node.js 22 Alpine)
# ------------------------------------------------------------------------------
FROM node:22-alpine AS builder

WORKDIR /app

COPY package*.json ./

RUN npm ci

COPY index.html tsconfig.json vite.config.ts ./
COPY src/ ./src/
COPY branding/ ./branding/

RUN npm run build

# ------------------------------------------------------------------------------
# Stage 2: Python 3.12 runtime (minimal, non-root)
# ------------------------------------------------------------------------------
FROM python:3.12-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

COPY server/requirements.txt server/requirements.lock ./server/

RUN pip install --no-cache-dir -r ./server/requirements.lock

COPY --from=builder /app/dist ./dist

COPY server/__init__.py server/app.py ./server/

RUN useradd -m -u 10001 -s /usr/sbin/nologin autolab \
    && chown -R autolab:autolab /app

USER autolab

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/api/health', timeout=3)" || exit 1

CMD ["sh", "-c", "exec gunicorn --bind 0.0.0.0:${PORT} --workers 2 --threads 4 --timeout 60 --worker-tmp-dir /tmp --no-control-socket --access-logfile - --error-logfile - server.app:app"]

