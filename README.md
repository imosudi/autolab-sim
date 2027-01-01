# AutoLab

<p align="center">
  <strong>Intelligent Systems Simulation</strong>
</p>

<p align="center">
  <em>Describe. Simulate. Experiment.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/AutoLab-Intelligent%20Systems%20Simulation-087E8B?style=for-the-badge" alt="AutoLab" />
  <img src="https://img.shields.io/badge/AI-Assisted-4285F4?style=for-the-badge&logo=google" alt="AI Assisted" />
  <img src="https://img.shields.io/badge/Simulation-Deterministic-16A085?style=for-the-badge" alt="Deterministic Simulation" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react" alt="React" />
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite" alt="Vite" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Hono-E36002?style=flat-square&logo=hono&logoColor=white" alt="Hono" />
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest" alt="Vitest" />
  <img src="https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-In%20Development-orange?style=flat-square" alt="Development Status" />
  <img src="https://img.shields.io/badge/Deployment-Containerised-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Containerised Deployment" />
  <img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="MIT Licence" />
</p>

---

## Overview

AutoLab is an AI-assisted intelligent systems simulation platform designed for modelling, configuring, executing and analysing interconnected and distributed systems.

It provides an interactive engineering environment in which users can define system components, establish network relationships, configure operating conditions and conduct controlled simulation experiments.

AutoLab combines visual system modelling with a deterministic discrete-event simulation engine and AI-assisted scenario authoring.

The platform deliberately separates artificial intelligence from simulation execution. Gemini assists with translating natural-language descriptions into structured scenarios and analysing simulation results, while the simulation engine independently executes validated scenarios.

This separation supports reproducibility, predictable execution, independent testing and deployment without requiring continuous AI connectivity.

AutoLab is designed to support engineering experimentation across Internet of Things (IoT), edge computing, network infrastructure, distributed systems and industrial automation environments.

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

AutoLab follows a modular, client-first architecture that separates visual modelling, simulation execution, AI integration and application services.

```text
                         AUTOLAB
                            |
             +--------------+--------------+
             |                             |
        REACT FRONTEND                API SERVER
             |                             |
      +------+-------+              +------+------+
      |              |              |             |
  Topology       Simulation      /compile      /diagnose
   Canvas           Core            |             |
      |              |              +------+------+
      |        +-----+------+              |
      |        |            |           GEMINI API
      |     Event Queue  System Models      |
      |        |            |          Structured
      |        +------+-----+          Responses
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

**2. Simulation core**

A standalone TypeScript simulation engine implements discrete-event execution, event scheduling, seeded randomness and system behaviour models.

The simulation engine has no dependency on React, Gemini or browser-specific UI components.

**3. Validation and scenario management**

Zod provides runtime validation for manually configured scenarios and AI-generated structured outputs.

Validated scenario definitions form the boundary between scenario authoring and simulation execution.

**4. AI integration**

Google Gemini supports two principal workflows:

- Scenario compilation from natural-language descriptions.
- Simulation-result diagnosis and generation of structured diagnostic recommendations and proposed configuration patches.

AI-generated content must pass schema validation before being accepted by the application.

**5. Portable API server**

A lightweight Node.js and Hono server provides the API endpoints, serves the production frontend and proxies requests to Gemini.

The Gemini API key remains on the server and is never exposed through client-side application configuration.

**6. Persistence**

Browser IndexedDB stores scenario definitions, experiment configurations and locally retained execution records.

Simulation execution state and experiment history are treated as separate data concerns.

## Deterministic Simulation Engine

Deterministic execution is a central engineering requirement of AutoLab.

The simulation core is designed around discrete-event simulation rather than continuous UI-driven updates.

### Core Implementation

| Component | Implementation | Responsibility |
|---|---|---|
| Simulation Runtime | Pure TypeScript | Independent simulation execution. |
| Event Queue | Binary Min-Heap | Efficient priority-based event scheduling. |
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

The engine should be independently testable without launching the React application or connecting to Gemini.

## AI-Assisted Engineering

AutoLab integrates Google Gemini as an optional engineering assistant rather than as the simulation runtime.

### Scenario Compilation

The scenario compilation workflow accepts a natural-language description and produces a structured simulation specification.

```text
Natural-Language Description
            |
            v
       Gemini API
            |
            v
   Structured Scenario
            |
            v
      Zod Validation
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

### System Diagnosis

The diagnostic workflow analyses simulation outputs and returns structured findings.

Expected outputs may include:

- Observed system behaviour.
- Relevant simulation events.
- Potential root causes.
- Supporting evidence.
- Proposed configuration changes.
- Patch diffs for user review.

Diagnostic recommendations do not automatically modify the simulation configuration. Proposed changes should be reviewed, validated and explicitly applied.

### API Endpoints

| Endpoint | Method | Responsibility |
|---|---|---|
| `/api/health` | GET | Application health and service availability. |
| `/api/compile` | POST | Compile natural-language descriptions into structured scenarios. |
| `/api/diagnose` | POST | Analyse simulation results and generate diagnostic recommendations. |

## Technology Stack

AutoLab uses a lightweight, TypeScript-centred technology stack designed for portability and maintainability.

| Layer | Technology | Role |
|---|---|---|
| Frontend Framework | React + TypeScript + Vite | Application interface, type-safe development and SPA build system. |
| Styling and Icons | Tailwind CSS + Lucide React | Responsive styling, engineering interface and iconography. |
| Topology Canvas | `@xyflow/react` | Interactive node/link graphs, topology editing and simulation visualisation. |
| Simulation Core | Pure TypeScript | Independent deterministic discrete-event simulation. |
| Event Scheduling | Binary Min-Heap | Priority-based event scheduling. |
| Randomness | Mulberry32 PRNG | Reproducible pseudo-random behaviour. |
| Validation and Schemas | Zod | Runtime validation of scenarios, API requests and AI responses. |
| State Management | Zustand | Client-side application and simulation state management. |
| Persistence | Browser IndexedDB | Local scenario and experiment persistence. |
| AI Integration | Google Gemini API | Structured scenario compilation and diagnostic assistance. |
| API Server | Node.js + Hono | Static frontend serving, AI request proxying and API middleware. |
| Testing | Vitest + Playwright | Simulation unit testing, integration testing and end-to-end verification. |
| Containerisation | Containerfile (`node:22-alpine`) | Multi-stage production image with non-root execution. |
| Container Runtime | Podman / Docker | Portable application execution. |
| Orchestration | Podman Compose / Docker Compose | Container configuration and local deployment. |

## Repository Structure

The proposed repository structure separates application features, simulation logic, API services, tests and deployment configuration.

```text
autolab-sim/
│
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
│   ├── engine/
│   │   ├── core/
│   │   ├── events/
│   │   ├── scheduler/
│   │   ├── random/
│   │   ├── models/
│   │   └── metrics/
│   │
│   ├── integrations/
│   │   └── gemini/
│   │
│   ├── schemas/
│   ├── stores/
│   ├── types/
│   └── utils/
│
├── server/
│   ├── routes/
│   │   ├── health.ts
│   │   ├── compile.ts
│   │   └── diagnose.ts
│   ├── middleware/
│   ├── services/
│   │   └── gemini.ts
│   └── index.ts
│
├── tests/
│   ├── unit/
│   ├── integration/
│   ├── determinism/
│   └── e2e/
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

- Node.js 22 or compatible supported runtime.
- npm.
- Git.
- Podman or Docker (optional, for containerised deployment).

### Installation

Clone the repository:

```bash
git clone https://github.com/USERNAME/autolab-sim.git
cd autolab-sim
```

Install dependencies:

```bash
npm install
```

### Environment Configuration

Create a local environment file:

```bash
cp .env.example .env
```

Configure the server-side environment variables:

```dotenv
# Gemini API credentials
GEMINI_API_KEY=your_gemini_api_key

# Application server
PORT=3000
NODE_ENV=development

# Rate limiting
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX_REQUESTS=30
```

The exact configuration may evolve during implementation.

**Security considerations:**

- Never expose `GEMINI_API_KEY` through `VITE_` environment variables.
- Never commit `.env` or other files containing credentials.
- Keep production credentials in server-side environment configuration.
- Apply request validation, rate limiting and appropriate proxy trust settings.

### Development

Start the frontend development server:

```bash
npm run dev
```

Start the API server using the configured development script:

```bash
npm run dev:server
```

The development frontend and API server may run separately, with the development server configured to proxy `/api` requests.

### Production Build

Build the frontend:

```bash
npm run build
```

Start the production application:

```bash
npm run start
```

The production Hono server serves the generated frontend assets and handles API requests.

### Testing

Run unit tests:

```bash
npm run test
```

Run the test suite with coverage:

```bash
npm run test:coverage
```

Run end-to-end tests:

```bash
npm run test:e2e
```

Verify deterministic execution independently of the user interface:

```bash
npm run test:determinism
```

These commands should be implemented as corresponding package scripts.

## Containerised Deployment

AutoLab is designed to support single-container deployment using a multi-stage Containerfile.

The production container should:

- Use Node.js 22 Alpine as its base image.
- Build the frontend separately from the production runtime.
- Include only the dependencies required for production.
- Run under a dedicated non-root user.
- Keep credentials outside the image.
- Expose the application through a configurable HTTP port.

### Build the Container Image

```bash
podman build \
  -f deployment/Containerfile \
  -t autolab-sim:latest .
```

### Run the Container

```bash
podman run -d \
  --name autolab-sim \
  -p 3000:3000 \
  --env-file .env \
  autolab-sim:latest
```

### Access the Application

```text
http://localhost:3000
```

Docker users can substitute `docker` for `podman`.

The same image can be adapted for VPS hosting and container-based platforms such as Cloud Run, Fly.io, Render and Railway.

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

### Experimental Considerations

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

## Potential Application Domains

AutoLab is intended to support experimentation and engineering analysis in areas including:

- Internet of Things (IoT).
- Multi-access Edge Computing (MEC).
- Distributed computing environments.
- Network infrastructure and communication systems.
- Industrial automation.
- Connected device ecosystems.
- Fault tolerance and resilience.
- Resource allocation and scheduling.
- Network and service behaviour analysis.

## Design Principles

**Engineering before presentation**

Simulation models, execution semantics and validation take priority over visual presentation.

**Determinism before approximation**

Simulation inputs, random seeds and event ordering should support reproducible execution.

**AI as an assistant**

AI facilitates scenario authoring and diagnostics without replacing the simulation engine.

**Separation of concerns**

The frontend, simulation runtime, AI integration and API services remain independently maintainable.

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
6. Follow the established TypeScript conventions.
7. Include relevant documentation for new API endpoints and system models.

## Licence

AutoLab is released under the MIT Licence.

You are free to use, copy, modify, merge, publish, distribute, sublicense and sell copies of the software, subject to the conditions of the MIT Licence.

See the [LICENSE](LICENSE) file for the complete licence terms.

---

<p align="center">
  <strong>AutoLab</strong>
  <br />
  Intelligent Systems Simulation
  <br />
  <em>Describe. Simulate. Experiment.</em>
</p>