<p align="center">
  <img src="branding/identity/logo-symbol.svg" alt="AutoLab logo" width="88" />
</p>

# AutoLab

**Describe. Simulate. Experiment.**

Natural-language-driven discrete-event IoT & edge network simulator with live fault injection, AI root-cause diagnosis, and A/B experiments.

- **Live App:** `[LIVE_APP_URL]`
- **Demo Video:** https://youtu.be/12crCIKG_7s
- **Public Repository:** https://github.com/imosudi/autolab-sim

<p align="center">
  <img src="https://img.shields.io/badge/AutoLab-Intelligent%20Systems%20Simulation-14B8A6?style=for-the-badge" alt="AutoLab" />
  <img src="https://img.shields.io/badge/AI-Assisted-4285F4?style=for-the-badge&logo=google" alt="AI Assisted" />
  <img src="https://img.shields.io/badge/Simulation-Deterministic-16A085?style=for-the-badge" alt="Deterministic Simulation" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite" alt="Vite" />
  <img src="https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python" />
  <img src="https://img.shields.io/badge/Flask-000000?style=flat-square&logo=flask" alt="Flask" />
  <img src="https://img.shields.io/badge/Gunicorn-499848?style=flat-square&logo=gunicorn&logoColor=white" alt="Gunicorn" />
  <img src="https://img.shields.io/badge/Pydantic-E92063?style=flat-square&logo=pydantic&logoColor=white" alt="Pydantic" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Testing-Vitest-6E9F18?style=flat-square&logo=vitest" alt="Vitest" />
  <img src="https://img.shields.io/badge/Testing-pytest-0A9EDC?style=flat-square&logo=pytest" alt="pytest" />
  <img src="https://img.shields.io/badge/Deployment-Containerised-2496ED?style=flat-square&logo=docker" alt="Containerised Deployment" />
</p>

---

## Problem

Modelling connected IoT and edge-computing networks, reproducing transient link or node faults, diagnosing cascading queue congestion or QoS 1 retransmission storms, and comparing alternative topologies typically requires assembling a physical hardware testbed or maintaining fragile ad-hoc scripts. Engineers need a fast, reproducible environment to test failure modes and evaluate architectural changes before deploying to real infrastructure.

## Who It Helps

- **IoT and edge-computing engineers** designing sensor, gateway, and backhaul architectures.
- **Distributed-systems developers** testing failover paths, queue bounds, and retry behaviour.
- **Network researchers and students** studying discrete-event queueing, latency, and packet loss.
- **Systems engineers** evaluating network resilience and counterfactual design trade-offs.

## How It Works

AutoLab follows a three-stage experimental workflow that keeps deterministic simulation separate from AI assistance:

1. **Describe:** Enter a natural-language description of an IoT/edge topology (or pick a reference preset). Gemini compiles the prompt into validated scenario JSON.
2. **Simulate:** A deterministic TypeScript discrete-event simulation engine (`src/core/`) executes the scenario inside a browser Web Worker using a seeded Mulberry32 PRNG and binary min-heap event queue.
3. **Experiment:** Inject live faults, inspect authoritative metrics and event logs, request Gemini root-cause diagnosis, and apply a validated counterfactual patch to spawn and compare **Experiment B** against **Experiment A**.

## How Gemini API Is Used

AutoLab integrates Google Gemini through a stateless Python Flask proxy (`server/app.py`) exposing two structured-output endpoints:

### `POST /api/compile`

- Receives a natural-language scenario description.
- Uses Gemini Structured Outputs (`response_mime_type="application/json"` with the Pydantic `Scenario` JSON schema) to generate simulation JSON.
- Validates the returned scenario against the Pydantic schema and directed-topology semantic rules before returning it to the frontend.

### `POST /api/diagnose`

- Receives the active scenario configuration, authoritative simulation metrics, and sampled event-log evidence.
- Uses Gemini Structured Outputs (`DiagnosisResponse`) to identify evidence-backed root causes and remediation strategies.
- Produces a validated partial `counterfactualPatch` that the frontend applies to a copy of Experiment A to create Experiment B.

### Architectural Separation

- **Gemini** provides natural-language scenario compilation and evidence-based diagnostic assistance.
- **Flask proxy (`server/app.py`)** handles request validation, rate limiting, Gemini orchestration, and SPA static serving.
- **Deterministic simulation core (`src/core/`)** owns all discrete-event scheduling, routing, queueing, edge filtering, QoS 0/1 semantics, and metrics calculation.
- **Web Worker (`src/ui/workers/simulation.worker.ts`)** executes simulation workloads off the browser main thread.
- All simulation metrics, latencies, drops, and event outcomes are computed exclusively by the deterministic engine—never generated by Gemini.

## Quick Start and Portable Deployment

Clone the repository:

```bash
git clone https://github.com/imosudi/autolab-sim.git && cd autolab-sim
```

### Local Development

```bash
# Install frontend dependencies
npm ci

# Create Python environment and install backend dependencies
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r server/requirements.txt

# Configure environment variables
cp .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=your_supported_gemini_model
PORT=8080
```

Start the Flask API proxy and Vite frontend in separate terminals:

```bash
# Terminal 1: Flask API proxy (port 8080)
source .venv/bin/activate
flask --app server.app run --debug --port 8080

# Terminal 2: Vite frontend dev server (proxies /api -> localhost:8080)
npm run dev
```

### Container Build and Run

**Podman build**

```bash
podman build -t autolab:latest -f Containerfile .
```

**Docker build**

```bash
docker build -t autolab:latest -f Containerfile .
```

**Podman run**

```bash
podman run --rm \
  --name autolab \
  -p 8080:8080 \
  --env-file .env \
  autolab:latest
```

**Compose deployment (`compose.yml`)**

```bash
# Podman Compose
podman compose up --build -d

# Docker Compose
docker compose up --build -d
```

For full container hardening, helper scripts (`./scripts/*.sh`), and troubleshooting, see [docs/deployment.md](docs/deployment.md).

---

## Overview

AutoLab is an AI-assisted intelligent systems simulation platform designed for modelling, configuring, executing and analysing interconnected and distributed systems.

It provides an interactive engineering environment for defining system components, establishing network relationships, configuring operating conditions and conducting controlled simulation experiments.

AutoLab combines visual system modelling with a deterministic discrete-event simulation engine and AI-assisted scenario authoring.

The platform separates artificial intelligence from simulation execution. Google Gemini assists with translating natural-language descriptions into structured scenarios and analysing simulation results, while the simulation engine independently executes validated scenarios.

The application adopts a browser-based simulation architecture supported by a lightweight Python backend. This keeps simulation execution independent of external AI services while providing a portable server-side integration layer.

AutoLab is intended to support engineering experimentation across Internet of Things (IoT), edge computing, network infrastructure, distributed systems and industrial automation environments.

## Objectives

- Provide an accessible environment for modelling interconnected and distributed systems.
- Translate natural-language descriptions into structured and validated simulation scenarios.
- Implement a deterministic discrete-event simulation engine independent of the application interface.
- Model interactions between devices, network links, services and system components.
- Support controlled fault injection and counterfactual experimentation.
- Capture simulation events, operational metrics and component behaviour.
- Provide AI-assisted diagnostics and structured recommendations for investigating system behaviour.
- Support reproducible experiments through controlled initial conditions, configuration snapshots and seeded randomness.
- Enable portable deployment through containerisation.

## Core Capabilities

The following capabilities describe the intended platform functionality. Their implementation status will evolve throughout development.

| Capability | Description |
|---|---|
| Visual Scenario Modelling | Define system components, devices, services and network relationships using an interactive topology canvas. |
| AI-Assisted Scenario Authoring | Convert natural-language descriptions into structured simulation specifications. |
| Deterministic Simulation | Execute scenarios using a discrete-event simulation engine with controlled randomisation. |
| Event Scheduling | Manage time-dependent events using a priority-based event queue. |
| Network Modelling | Represent communication links, latency, connectivity and component interactions. |
| Fault Injection | Introduce controlled component and communication failures. |
| Counterfactual Experiments | Execute alternative configurations under comparable initial conditions. |
| System Diagnostics | Analyse simulation events and identify potential causes of observed behaviour. |
| Metrics Collection | Capture latency, availability, event counts and other simulation indicators. |
| Experiment Management | Save, organise, reproduce and compare simulation runs. |

## Architecture

AutoLab follows a client-first architecture that separates visual modelling, simulation execution, AI integration and backend services.

```text
                         AUTOLAB
                            |
             +--------------+--------------+
             |                             |
        REACT FRONTEND                PYTHON BACKEND
             |                             |
      +------+-------+              +------+------+
      |              |              |             |
  Topology       Simulation       Flask API    Static SPA
   Canvas           Core          Endpoints     Hosting
      |              |              |
      |        +-----+------+       +-------------+
      |        |            |              |
      |     Event Queue  System Models   Pydantic
      |        |            |           Validation
      |        +------+-----+              |
      |               |                   |
      |               |              GEMINI SERVICE
      |               |                   |
      |               |              google-genai
      |               |                   |
      |               |              Gemini API
      |               |
      +-------- Execution Results
                      |
             +--------+--------+
             |        |        |
           Metrics  Events  Diagnostics
             |        |        |
             +--------+--------+
                      |
              EXPERIMENT STORAGE
                    IndexedDB
```

### Architectural Components

**1. Frontend and visual modelling**

React and TypeScript provide the application interface, while React Flow provides the interactive topology canvas for defining system components and relationships.

Tailwind CSS handles interface styling, and Lucide React provides iconography.

**2. Simulation core**

A standalone TypeScript simulation engine implements discrete-event execution, event scheduling, seeded randomness and system behaviour models.

The simulation engine has no dependency on React, Flask, Gemini or browser-specific UI components.

**3. Frontend validation and state management**

Zod validates manually configured scenarios and frontend data structures.

Zustand manages application and simulation state, while IndexedDB provides local persistence for scenarios and experiment records.

**4. Python backend**

Python 3.12 and Flask provide the application API, request orchestration, Gemini integration and production static frontend hosting.

Gunicorn serves the Flask application in production.

**5. Backend validation**

Pydantic v2 validates incoming requests, outgoing responses and structured AI-generated data.

Backend schemas define the authoritative API contract and generate JSON Schema representations for compatible Gemini Structured Outputs.

Frontend Zod schemas are maintained against the same contract and verified through compatibility tests.

**6. AI integration**

The Google Gen AI Python SDK (`google-genai`) provides access to Gemini.

The integration supports natural-language scenario compilation and simulation-result diagnosis.

**7. Persistence**

Browser IndexedDB stores scenario definitions, experiment configurations and locally retained execution records.

Simulation execution state and experiment history remain separate data concerns.

## Deterministic Simulation Engine

Deterministic execution is a central engineering requirement of AutoLab.

The simulation core uses discrete-event execution rather than continuous UI-driven updates.

### Core Implementation

| Component | Implementation | Responsibility |
|---|---|---|
| Simulation Runtime | Pure TypeScript | Independent simulation execution. |
| Event Queue | Binary Min-Heap | Priority-based event scheduling. |
| Random Number Generator | Mulberry32 PRNG | Seeded pseudo-random number generation. |
| Simulation Clock | Logical Simulation Time | Advances according to scheduled events. |
| Event Ordering | Timestamp and Sequence Number | Stable ordering of events with identical timestamps. |
| System Models | Modular TypeScript Models | Represent component behaviour and interactions. |
| Metrics Engine | Event-driven Collection | Capture simulation measurements and execution statistics. |

### Reproducibility

AutoLab aims to ensure that identical simulation inputs produce equivalent execution results.

Reproducibility is supported through:

- Explicit random seeds.
- Consistent initial conditions.
- Versioned scenario configurations.
- Deterministic event ordering.
- Controlled simulation parameters.
- Recorded execution metadata.

For counterfactual experiments, alternative configurations should use equivalent initial conditions and explicitly documented random-seed policies.

The engine must be independently testable without launching the React application or connecting to Gemini.

## AI-Assisted Engineering

AutoLab integrates Google Gemini as an optional engineering assistant rather than as the simulation runtime.

### Scenario Compilation

The scenario compilation workflow accepts a natural-language description and produces a structured simulation specification.

```text
Natural-Language Description
            |
            v
       Flask API
            |
            v
     Scenario Compiler
            |
            v
       Gemini API
            |
            v
   Structured Scenario
            |
            v
    Pydantic Validation
            |
       +----+----+
       |         |
     Valid     Invalid
       |         |
       v         v
   Scenario    Validation
   Builder      Feedback
       |
       v
 Simulation Engine
```

Generated scenarios must pass backend validation before being returned to the frontend.

The frontend performs its own validation before accepting a scenario for simulation.

### System Diagnosis

The diagnostic workflow analyses simulation outputs and returns structured findings.

Expected outputs may include:

- Observed system behaviour.
- Relevant simulation events.
- Potential root causes.
- Supporting evidence.
- Proposed configuration changes.
- Counterfactual recommendations.
- Structured patch diffs for user review.

Diagnostic recommendations do not automatically modify the simulation configuration. Proposed changes should be reviewed, validated and explicitly applied.

### API Endpoints

| Endpoint | Method | Responsibility |
|---|---|---|
| `/api/health` | GET | Application and service health. |
| `/api/compile` | POST | Compile natural-language descriptions into structured scenarios. |
| `/api/diagnose` | POST | Analyse simulation results and generate diagnostic recommendations. |

### API Design Principles

- Versionable and structured request/response contracts.
- Pydantic validation at the backend boundary.
- Consistent error response formats.
- Configurable request timeouts.
- IP-based rate limiting.
- Server-side API credential management.
- Explicit validation of AI-generated responses.

## Technology Stack

AutoLab uses a TypeScript-centred simulation architecture supported by a lightweight Python backend.

| Layer | Technology | Role |
|---|---|---|
| Frontend Framework | React + TypeScript + Vite | Application interface, type-safe development and SPA build system. |
| Styling and Icons | Tailwind CSS + Lucide React | Responsive styling, engineering interface and iconography. |
| Topology Canvas | `@xyflow/react` | Interactive node/link graphs, topology editing and simulation visualisation. |
| Simulation Core | Pure TypeScript | Independent deterministic discrete-event simulation. |
| Event Scheduling | Binary Min-Heap | Priority-based event scheduling. |
| Randomness | Mulberry32 PRNG | Reproducible pseudo-random behaviour. |
| Frontend Validation | Zod | Client-side validation of scenarios and manual edits. |
| State Management | Zustand | Client-side application and simulation state. |
| Persistence | Browser IndexedDB | Local scenario and experiment persistence. |
| API Proxy Backend | Python 3.12 + Flask | API orchestration, static SPA hosting and Gemini request proxying. |
| Production Server | Gunicorn | Production WSGI application serving. |
| Backend Validation | Pydantic v2 | Request/response validation and JSON Schema generation. |
| AI Integration | `google-genai` | Gemini scenario compilation and diagnostic assistance. |
| Frontend Testing | Vitest + Playwright | Unit testing, simulation testing and end-to-end UI verification. |
| Backend Testing | pytest | API, schema, service and backend integration testing. |
| Containerisation | Multi-stage Containerfile | Node.js frontend build and Python production runtime. |
| Container Runtime | Podman / Docker | Portable application execution. |
| Container Orchestration | Podman Compose / Docker Compose | Local container configuration and deployment. |

## Repository Structure

The repository separates frontend features, simulation logic, Python backend services, automated tests and deployment configuration.

```text
autolab-sim/
├── branding/
│   ├──  identity/
│   ├──   guidelines/
│   ├──  social/
│   ├──  application/
│   └── README.md
├── public/
│   ├── favicon.svg
│   ├── logo.svg
│   └── og-image.png
│
├── src/
│   ├── app/
│   ├── components/
│   │
│   ├── features/
│   │   ├── scenario-builder/
│   │   ├── simulation/
│   │   ├── fault-injection/
│   │   ├── diagnostics/
│   │   └── experiments/
│   │
│   ├── core/
│   │   └── schema.ts
│   │
│   ├── engine/
│   │   ├── core/
│   │   ├── events/
│   │   ├── scheduler/
│   │   ├── random/
│   │   ├── models/
│   │   └── metrics/
│   │
│   ├── integrations/
│   ├── stores/
│   ├── types/
│   └── utils/
│
├── server/
│   ├── app/
│   │   ├── __init__.py
│   │   ├── config.py
│   │   │
│   │   ├── routes/
│   │   │   ├── health.py
│   │   │   ├── compile.py
│   │   │   └── diagnose.py
│   │   │
│   │   ├── schemas/
│   │   │   ├── scenario.py
│   │   │   ├── diagnosis.py
│   │   │   └── common.py
│   │   │
│   │   ├── services/
│   │   │   ├── gemini.py
│   │   │   ├── scenario_compiler.py
│   │   │   └── diagnostics.py
│   │   │
│   │   └── middleware/
│   │       └── rate_limit.py
│   │
│   ├── tests/
│   │   ├── test_health.py
│   │   ├── test_compile.py
│   │   ├── test_diagnose.py
│   │   └── test_schemas.py
│   │
│   ├── requirements.txt
│   └── wsgi.py
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── determinism/
│   └── e2e/
│
├── branding/
│   ├── README.md
│   ├.── application/
│   ├── guidelines/
│   ├── identity/
│   └── social/
│
├── deployment/
│   ├── Containerfile
│   └── compose.yaml
│
├── docs/
│   ├── architecture/
│   ├── simulation-model/
│   ├── api/
│   └── experiments/
│
├── .github/
│   └── workflows/
│
├── .env.example
├── .containerignore
├── .gitignore
├── LICENSE
├── README.md
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## Getting Started

### Prerequisites

- Node.js 22.
- Python 3.12.
- npm.
- Git.
- Podman or Docker (optional, for containerised deployment).

### 1. Clone the Repository

```bash
git clone https://github.com/imosudi/autolab-sim.git && cd autolab-sim
```

### 2. Install Frontend Dependencies

```bash
npm ci
```

### 3. Configure the Python Backend

Create a Python virtual environment:

```bash
python3.12 -m venv .venv
```

Activate the environment:

```bash
source .venv/bin/activate
```

Install backend dependencies:

```bash
pip install -r server/requirements.txt
```

### 4. Environment Configuration

Create the local environment file:

```bash
cp .env.example .env
```

Configure the server-side environment variables:

```dotenv
# Gemini API credentials
GEMINI_API_KEY=your_gemini_api_key

# Gemini model selection
GEMINI_MODEL=your_supported_gemini_model

# Application server
PORT=8080
```

### 5. Start the Development Environment

Start the Vite development server:

```bash
npm run dev
```

Start the Flask backend in a separate terminal:

```bash
source .venv/bin/activate
flask --app server.app run --debug --port 8080
```

Vite proxies `/api` requests to `http://localhost:8080`.

### 6. Production Build

Build the frontend:

```bash
npm run build
```

Start the production application using Gunicorn:

```bash
gunicorn \
  --bind 0.0.0.0:8080 \
  --workers 2 \
  --threads 4 \
  --timeout 60 \
  --access-logfile - \
  --error-logfile - \
  server.app:app
```

The Flask application serves the compiled SPA from `dist/` and handles the `/api/*` endpoints.

The exact worker configuration should be adjusted according to deployment resources and workload.

## Containerised Deployment

AutoLab packages the compiled React frontend and Python Flask + Gunicorn backend into a single portable container using a root-level multi-stage [`Containerfile`](Containerfile) and [`compose.yml`](compose.yml).

For full operational details, security hardening, reverse-proxy setup, and cloud PaaS notes, see the [Deployment Guide](docs/deployment.md).

### Prerequisites

- **Podman** (with `podman-compose` or `podman compose`) **or** **Docker** (with `docker compose`).
- Optional: a Google Gemini API key for AI scenario compilation and root-cause diagnosis. AutoLab runs locally without AI credentials for manual/preset simulation.

### Container Architecture

- **Stage 1 (`node:22-alpine`):** Installs Node dependencies with `npm ci` and compiles the React SPA into `/app/dist`.
- **Stage 2 (`python:3.12-slim`):** Installs pinned Python runtime dependencies from `server/requirements.lock`, copies `/app/dist` and `server/`, and runs Gunicorn (`server.app:app`) on port `8080` as the non-root `autolab` user (`UID 10001`). Node.js and development artefacts are excluded from the runtime image.

### Initial Setup & Environment Configuration

Run the setup script to detect your container runtime and create `.env` from [`.env.example`](.env.example) without overwriting existing credentials:

```bash
./scripts/setup.sh
```

Key environment variables in `.env`:

| Variable | Consumed By | Default | Purpose |
|---|---|---|---|
| `HOST_PORT` | Compose | `8080` | Host port mapped to container port `8080` |
| `GEMINI_API_KEY` | Flask | *(empty)* | Google Gemini API credential |
| `GEMINI_MODEL` | Flask | `gemini-3.5-flash-lite` | Configurable Gemini model ID |
| `PORT` | Flask / Gunicorn | `8080` | Internal container HTTP port |
| `RATE_LIMIT_RPM` | Flask | `20` | Per-IP API rate limit (requests/minute) |

### Build, Run, Health Check & Stop

Using the portable helper scripts (set `CONTAINER_RUNTIME=docker` or `CONTAINER_RUNTIME=podman` to choose a specific runtime):

```bash
# Build image (autolab-sim:latest)
./scripts/build.sh

# Start service via Compose
./scripts/run.sh

# Verify /api/health
./scripts/healthcheck.sh

# Stop service cleanly (preserves .env and built image)
./scripts/stop.sh
```

Or run Docker / Podman commands directly:

```bash
# Docker
docker build -f Containerfile -t autolab-sim:latest .
docker compose -f compose.yml up -d
docker compose -f compose.yml down

# Podman
podman build -f Containerfile -t autolab-sim:latest .
podman-compose -f compose.yml up -d
podman-compose -f compose.yml down
```

### Access & Health Monitoring

- **Application URL:** `http://127.0.0.1:8080` (or `http://127.0.0.1:${HOST_PORT}`)
- **Health-check URL:** `http://127.0.0.1:8080/api/health`

### Troubleshooting

- **Port already in use:** Set `HOST_PORT=8081` in `.env` (or prefix `HOST_PORT=8081 ./scripts/run.sh`).
- **Gemini shows "Not Configured":** Ensure `GEMINI_API_KEY` is populated in `.env` and restart with `./scripts/stop.sh && ./scripts/run.sh`.
- **Stale assets after rebuild:** Hard-refresh the browser (`Ctrl+Shift+R`) after rebuilding the image.
- **Inspect container logs:** `docker compose -f compose.yml logs -f autolab` (or `podman-compose -f compose.yml logs -f autolab`).

The container image is designed to be adaptable to:

- VPS hosting.
- Google Cloud Run.
- Fly.io.
- Render.
- Railway.
- Other compatible container platforms.

Deployment-specific networking, health checks, resource limits and persistent storage settings may require adjustment.

## Experimentation and Evaluation

AutoLab is designed around a repeatable experimental workflow.

1. Define the system under investigation.
2. Create the topology and configure system components.
3. Specify initial conditions and operational parameters.
4. Validate the scenario configuration.
5. Establish the simulation seed and execution settings.
6. Execute the simulation.
7. Inspect generated events and system metrics.
8. Introduce controlled faults or alternative configurations.
9. Execute counterfactual experiments.
10. Compare and preserve experimental results.

### Experimental Metadata

Experiment records should retain sufficient metadata to support subsequent reproduction and comparison.

Recommended metadata includes:

- Scenario identifier and schema version.
- Simulation engine version.
- Initial system configuration.
- Random seed.
- Simulation duration and execution parameters.
- Injected faults and their configuration.
- Event and metric summaries.
- Experiment timestamp.

## Testing and Quality Assurance

AutoLab uses separate testing frameworks for its frontend, simulation engine and Python backend.

| Test Area | Framework | Purpose |
|---|---|---|
| Frontend Unit Tests | Vitest | Validate frontend functions and components. |
| Simulation Tests | Vitest | Verify event scheduling, simulation behaviour and deterministic execution. |
| End-to-End Tests | Playwright | Verify complete application workflows. |
| Backend Unit Tests | pytest | Validate Python services and application logic. |
| API Integration Tests | pytest | Verify endpoints, request validation and response handling. |
| Schema Contract Tests | pytest + Vitest | Verify compatibility between Pydantic and Zod contracts. |
| Determinism Tests | Vitest | Verify reproducibility across simulation executions. |

### Essential Determinism Tests

The simulation engine should be tested for:

- Identical results from repeated executions with identical inputs.
- Reproducible pseudo-random sequences for identical seeds.
- Stable ordering of events sharing the same simulation timestamp.
- Independent execution contexts for A/B experiments.
- Correct event scheduling and cancellation behaviour.
- Consistent simulation metrics across repeated runs.

## Design Principles

**Engineering before presentation**

Simulation models, execution semantics and validation take priority over visual presentation.

**Determinism before approximation**

Simulation inputs, random seeds and event ordering should support reproducible execution.

**AI as an assistant**

AI facilitates scenario authoring and diagnostics without replacing the simulation engine.

**Separation of concerns**

The frontend, simulation runtime, AI integration and Python API services remain independently maintainable.

**Portability by design**

The application should remain deployable across compatible container environments without dependence on a particular hosting provider.

**Transparency and traceability**

Simulation events, configurations and experimental results should be inspectable and auditable.

## Development Status

AutoLab is under active development.

The architecture and technology choices described in this document establish the intended engineering direction. Individual capabilities will be documented as they are implemented and verified.

Features described as planned or intended should not be interpreted as completed functionality.

## Contributing

Technical contributions, suggestions and discussions are welcome.

When contributing:

1. Keep simulation logic independent of presentation and AI integrations.
2. Include appropriate tests for new simulation behaviours.
3. Preserve deterministic execution wherever applicable.
4. Document changes to scenario schemas and execution semantics.
5. Avoid unnecessary dependencies.
6. Follow the established TypeScript and Python conventions.
7. Include relevant documentation for new API endpoints and system models.

## Brand Assets

Brand assets and usage rules are stored in [`branding/`](branding/README.md). See [branding/guidelines/brand-guidelines.md](branding/guidelines/brand-guidelines.md) before adapting the identity.

| Directory | Contents |
|---|---|
| `branding/identity/` | Primary, horizontal, symbol, monochrome and favicon SVG variants |
| `branding/guidelines/` | Brand guidelines, colour tokens (`colour-palette.json`) and typography (`typography.md`) |
| `branding/application/` | Application icon (`app-icon.png`, `app-icon.svg`) and loading mark |
| `branding/social/` | GitHub social preview, social banner and project cover |

### Brand Tokens

- **Primary colours:** Midnight Navy (`#0B1220`), Panel Navy (`#111C2E`), Slate (`#1E293B`), Technical Teal (`#14B8A6`), Signal Cyan (`#22D3EE`), Soft White (`#F1F5F9`), Muted Grey (`#94A3B8`)
- **Typography:** Space Grotesk (headings), Inter (body and UI), JetBrains Mono (code and telemetry)

## Licence

AutoLab is intended to be released under the MIT Licence.

The MIT Licence permits use, modification, distribution, sublicensing and commercial use, subject to its copyright and licence-notice requirements.

See [LICENSE](LICENSE) for the complete licence terms.

---

<p align="center">
  <strong>AutoLab</strong>
  <br />
  Intelligent Systems Simulation
  <br />
  <em>Describe. Simulate. Experiment.</em>
</p>