import { create } from 'zustand';
import {
  createSimulationSession,
  type EventLogEntry,
  type LiveLinkState,
  type LiveNodeState,
  type SimulationResult,
  type SimulationSession,
} from '../core/engine';
import { scenarioA_CongestedWifiGateway } from '../core/examples';
import { ScenarioSchema, type Scenario, type ScheduledFault } from '../core/schema';
import { validateScenarioTopology } from '../core/validator';
import {
  applyCounterfactualPatchToScenario,
  type ApiStatus,
  type CounterfactualPatch,
  type DiagnosisResponse,
  type ExperimentResult,
  type LiveFault,
  type PacketState,
  type SimulationController,
  type SimulationState,
  type SpeedMultiplier,
  type WorkerInboundMessage,
  type WorkerOutboundMessage,
} from './types';

export interface SimStoreState {
  currentScenario: Scenario | null;
  scenarioA: Scenario | null;
  scenarioB: Scenario | null;

  simulationState: SimulationState;
  speedMultiplier: SpeedMultiplier;
  virtualTimeMs: number;
  durationMs: number;

  liveNodes: Record<string, LiveNodeState>;
  liveLinks: Record<string, LiveLinkState>;
  liveSnapshot: SimulationResult | null;
  activePackets: PacketState[];

  activeExperimentA: ExperimentResult | null;
  activeExperimentB: ExperimentResult | null;
  activeExperiment: 'A' | 'B';

  injectedFaults: LiveFault[];
  scheduledFaults: ScheduledFault[];

  diagnosis: DiagnosisResponse | null;
  appliedPatch: CounterfactualPatch | null;
  apiStatus: ApiStatus;
  apiModel: string | null;

  isDiagnosing: boolean;
  isCompiling: boolean;
  manualMode: boolean;

  selectedNodeId: string | null;
  selectedEdgeId: string | null;
  layoutVersion: number;
  errorMessage: string | null;
}

export interface SimStoreActions {
  loadScenario: (scenario: Scenario, options?: { experiment?: 'A' | 'B'; keepExperimentA?: boolean }) => void;
  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;
  applyNodeLayout: (laidOutScenario: Scenario) => void;
  updateScenarioManual: (scenario: Scenario) => boolean;
  setManualMode: (enabled: boolean) => void;
  setSpeedMultiplier: (speed: SpeedMultiplier) => void;
  runSim: () => void;
  pauseSim: () => void;
  resumeSim: () => void;
  stepSim: () => void;
  resetSim: () => void;
  injectFault: (fault: Omit<LiveFault, 'id' | 'atTimeMs' | 'source'>) => void;
  applyCounterfactualPatch: (patch: CounterfactualPatch) => Scenario;
  switchExperiment: (experiment: 'A' | 'B') => void;
  selectNode: (nodeId: string | null) => void;
  selectEdge: (edgeId: string | null) => void;
  clearError: () => void;
  setError: (message: string) => void;
  checkApiHealth: () => Promise<void>;
  compileScenarioFromPrompt: (prompt: string) => Promise<Scenario | null>;
  diagnoseActiveExperiment: () => Promise<DiagnosisResponse | null>;
  exportExperimentResults: (format?: 'json' | 'csv') => ExportBundle;
  _setControllerFactory: (factory: ((onMessage: (msg: WorkerOutboundMessage) => void) => SimulationController) | null) => void;
}

export type SimStore = SimStoreState & SimStoreActions;

export interface ExportBundle {
  json: string;
  csv: {
    metrics: string;
    packets: string;
    events: string;
    faults: string;
    comparison: string;
  };
}

const MAX_ACTIVE_PACKETS = 80;
const PACKET_TTL_WALL_MS = 550;

function extractPacketsFromEvents(
  events: readonly EventLogEntry[],
  wallNow: number,
): PacketState[] {
  const created: PacketState[] = [];

  for (const ev of events) {
    if (ev.eventType === 'TRANSMIT_START' && ev.packetId && ev.linkId) {
      const fromNodeId = String(ev.details.fromNodeId ?? ev.nodeId ?? '');
      const toNodeId = String(ev.details.toNodeId ?? '');
      const totalLinkDelayMs = Number(ev.details.totalLinkDelayMs ?? 20);
      const attempt = Number(ev.details.attempt ?? 1);

      created.push({
        id: `${ev.packetId}-${ev.seq}`,
        packetId: ev.packetId,
        linkId: ev.linkId,
        fromNodeId,
        toNodeId,
        startTimeMs: ev.timeMs,
        endTimeMs: ev.timeMs + totalLinkDelayMs,
        status: attempt > 1 ? 'retransmit' : 'transmitting',
        createdWallMs: wallNow,
      });
    } else if (
      (ev.eventType === 'PACKET_LOSS' || ev.eventType === 'PACKET_DROP') &&
      ev.packetId &&
      ev.linkId
    ) {
      created.push({
        id: `drop-${ev.packetId}-${ev.seq}`,
        packetId: ev.packetId,
        linkId: ev.linkId,
        fromNodeId: '',
        toNodeId: ev.nodeId ?? '',
        startTimeMs: ev.timeMs,
        endTimeMs: ev.timeMs + 50,
        status: 'dropped',
        createdWallMs: wallNow,
      });
    }
  }

  return created;
}

function buildInitialNodeStates(scenario: Scenario): Record<string, LiveNodeState> {
  const out: Record<string, LiveNodeState> = {};
  for (const node of scenario.nodes) {
    out[node.id] = {
      nodeId: node.id,
      up: true,
      queuedCount: 0,
      queueCapacity: node.queueCapacity,
    };
  }
  return out;
}

function buildInitialLinkStates(scenario: Scenario): Record<string, LiveLinkState> {
  const out: Record<string, LiveLinkState> = {};
  for (const link of scenario.links) {
    out[link.id] = {
      linkId: link.id,
      up: link.up,
      latencyMs: link.latencyMs,
      packetLoss: link.packetLoss,
      bandwidthKbps: link.bandwidthKbps,
    };
  }
  return out;
}

/**
 * Fallback synchronous controller when Web Worker is unavailable (e.g. jsdom tests).
 */
function createFallbackController(
  onMessage: (msg: WorkerOutboundMessage) => void,
): SimulationController {
  let session: SimulationSession | null = null;
  let scenarioRef: Scenario | null = null;
  let speed: SpeedMultiplier = 1;
  let playbackCursorMs = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;

  const stopTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const emitDone = (): void => {
    if (!session) return;
    running = false;
    stopTimer();
    onMessage({
      type: 'COMPLETE',
      result: session.getResult(),
      liveNodes: session.getLiveNodeStates(),
      liveLinks: session.getLiveLinkStates(),
    });
  };

  const tickBatch = (): void => {
    stopTimer();
    if (!running || !session) return;
    if (session.isFinished()) {
      emitDone();
      return;
    }
    const stepMs = speed === 'real-time' ? 30 : speed * 300;
    playbackCursorMs = Math.min(
      session.durationMs,
      Math.max(playbackCursorMs, session.getVirtualTimeMs()) + stepMs,
    );
    const target = playbackCursorMs;
    const emitted: EventLogEntry[] = [];
    let count = 0;

    while (!session.isFinished() && count < 2000) {
      const next = session.peekNextTimeMs();
      if (next === undefined || next > target) break;
      const res = session.step();
      emitted.push(...res.emittedEvents);
      count++;
    }

    if (session.isFinished()) {
      onMessage({
        type: 'TICK',
        virtualTimeMs: session.getVirtualTimeMs(),
        emittedEvents: emitted,
        liveNodes: session.getLiveNodeStates(),
        liveLinks: session.getLiveLinkStates(),
        snapshot: session.getSnapshot(),
      });
      emitDone();
      return;
    }

    onMessage({
      type: 'TICK',
      virtualTimeMs: target,
      emittedEvents: emitted,
      liveNodes: session.getLiveNodeStates(),
      liveLinks: session.getLiveLinkStates(),
      snapshot: session.getSnapshot(),
    });

    timer = setTimeout(tickBatch, 25);
  };

  return {
    initialise: (scenario: Scenario) => {
      stopTimer();
      running = false;
      playbackCursorMs = 0;
      scenarioRef = scenario;
      session = createSimulationSession(scenario);
      onMessage({
        type: 'INITIALISED',
        virtualTimeMs: session.getVirtualTimeMs(),
        durationMs: session.durationMs,
        liveNodes: session.getLiveNodeStates(),
        liveLinks: session.getLiveLinkStates(),
        snapshot: session.getSnapshot(),
      });
    },
    run: () => {
      if (!session) return;
      running = true;
      tickBatch();
    },
    pause: () => {
      running = false;
      stopTimer();
    },
    resume: () => {
      if (!session || session.isFinished()) return;
      running = true;
      tickBatch();
    },
    step: () => {
      if (!session) return;
      running = false;
      stopTimer();
      const res = session.step();
      playbackCursorMs = res.virtualTimeMs;
      onMessage({
        type: 'STEPPED',
        virtualTimeMs: res.virtualTimeMs,
        finished: res.finished,
        emittedEvents: res.emittedEvents,
        liveNodes: session.getLiveNodeStates(),
        liveLinks: session.getLiveLinkStates(),
        snapshot: session.getSnapshot(),
      });
      if (res.finished) emitDone();
    },
    injectFault: (fault: LiveFault) => {
      if (!session) return;
      const emitted = session.injectLiveFault({
        id: fault.id,
        targetId: fault.targetId,
        action: fault.action,
        value: fault.value,
      });
      onMessage({
        type: 'FAULT_APPLIED',
        virtualTimeMs: session.getVirtualTimeMs(),
        emittedEvents: emitted,
        liveNodes: session.getLiveNodeStates(),
        liveLinks: session.getLiveLinkStates(),
        snapshot: session.getSnapshot(),
      });
    },
    setSpeed: (nextSpeed: SpeedMultiplier) => {
      speed = nextSpeed;
    },
    reset: () => {
      stopTimer();
      running = false;
      playbackCursorMs = 0;
      if (scenarioRef) {
        session = createSimulationSession(scenarioRef);
        onMessage({
          type: 'INITIALISED',
          virtualTimeMs: session.getVirtualTimeMs(),
          durationMs: session.durationMs,
          liveNodes: session.getLiveNodeStates(),
          liveLinks: session.getLiveLinkStates(),
          snapshot: session.getSnapshot(),
        });
      }
    },
    dispose: () => {
      running = false;
      stopTimer();
    },
  };
}

function createWorkerController(
  onMessage: (msg: WorkerOutboundMessage) => void,
  speed: SpeedMultiplier,
): SimulationController {
  if (typeof Worker === 'undefined') {
    return createFallbackController(onMessage);
  }

  const worker = new Worker(
    new URL('../ui/workers/simulation.worker.ts', import.meta.url),
    { type: 'module' },
  );

  worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
    onMessage(event.data);
  };
  worker.onerror = (err) => {
    onMessage({
      type: 'ERROR',
      message:
        err.message ||
        'Simulation worker failed to load or crashed. Hard-refresh the page (Ctrl+Shift+R) if the app was rebuilt.',
    });
  };

  let currentSpeed = speed;
  const post = (msg: WorkerInboundMessage): void => worker.postMessage(msg);

  return {
    initialise: (scenario) => post({ type: 'INIT', scenario, speed: currentSpeed }),
    run: () => post({ type: 'RUN' }),
    pause: () => post({ type: 'PAUSE' }),
    resume: () => post({ type: 'RESUME' }),
    step: () => post({ type: 'STEP' }),
    injectFault: (fault) =>
      post({
        type: 'INJECT_FAULT',
        fault: {
          id: fault.id,
          targetId: fault.targetId,
          action: fault.action,
          value: fault.value,
        },
      }),
    setSpeed: (nextSpeed) => {
      currentSpeed = nextSpeed;
      post({ type: 'SET_SPEED', speed: nextSpeed });
    },
    reset: () => post({ type: 'RESET' }),
    dispose: () => worker.terminate(),
  };
}

// ------------------------------------------------------------------------------
// CSV & JSON export helpers
// ------------------------------------------------------------------------------

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvRow(cells: readonly unknown[]): string {
  return cells.map(escapeCsvCell).join(',');
}

export function buildExportBundle(
  expA: ExperimentResult | null,
  expB: ExperimentResult | null,
  appliedPatch: CounterfactualPatch | null,
): ExportBundle {
  const comparison =
    expA && expB
      ? {
          pdrDeltaPp: expB.metrics.pdrPercent - expA.metrics.pdrPercent,
          averageLatencyDeltaMs:
            expB.metrics.averageLatencyMs - expA.metrics.averageLatencyMs,
          p95LatencyDeltaMs: expB.metrics.p95LatencyMs - expA.metrics.p95LatencyMs,
          dropsDelta: expB.metrics.totalPacketDrops - expA.metrics.totalPacketDrops,
          throughputDeltaKbps:
            expB.metrics.throughputKbps - expA.metrics.throughputKbps,
          queueUtilMaxDeltaPp:
            expB.metrics.queueUtilisation.maxPercent -
            expA.metrics.queueUtilisation.maxPercent,
        }
      : null;

  const jsonObj = {
    metadata: {
      exportedAt: new Date().toISOString(),
      platform: 'AutoLab',
      version: '0.3.0',
    },
    experimentA: expA
      ? {
          scenario: expA.scenario,
          seed: expA.seed,
          metrics: expA.metrics,
          eventLog: expA.eventLog,
          faultHistory: expA.faultHistory,
        }
      : null,
    experimentB: expB
      ? {
          scenario: expB.scenario,
          seed: expB.seed,
          metrics: expB.metrics,
          eventLog: expB.eventLog,
          faultHistory: expB.faultHistory,
        }
      : null,
    counterfactualPatch: appliedPatch,
    comparison,
  };

  const experiments = [expA, expB].filter((e): e is ExperimentResult => e !== null);

  // Metrics CSV
  const metricsLines = [
    toCsvRow([
      'experiment',
      'scenarioName',
      'seed',
      'durationMs',
      'pdrPercent',
      'averageLatencyMs',
      'p95LatencyMs',
      'throughputKbps',
      'totalGeneratedPackets',
      'totalDeliveredUniquePackets',
      'totalPacketDrops',
      'retransmissionCount',
      'filteredPackets',
      'maxQueueUtilPercent',
    ]),
    ...experiments.map((e) =>
      toCsvRow([
        e.experiment,
        e.scenario.name,
        e.seed,
        e.durationMs,
        e.metrics.pdrPercent.toFixed(2),
        e.metrics.averageLatencyMs.toFixed(2),
        e.metrics.p95LatencyMs,
        e.metrics.throughputKbps.toFixed(2),
        e.metrics.totalGeneratedPackets,
        e.metrics.totalDeliveredUniquePackets,
        e.metrics.totalPacketDrops,
        e.metrics.retransmissionCount,
        e.metrics.filteredPackets,
        e.metrics.queueUtilisation.maxPercent.toFixed(2),
      ]),
    ),
  ];

  // Packets CSV
  const packetLines = [
    toCsvRow([
      'experiment',
      'packetId',
      'sourceNodeId',
      'destinationNodeId',
      'payloadBytes',
      'qos',
      'generatedAtMs',
      'deliveredAtMs',
      'attempts',
      'status',
      'acknowledged',
      'dropReason',
    ]),
    ...experiments.flatMap((e) =>
      e.packets.map((p) =>
        toCsvRow([
          e.experiment,
          p.packetId,
          p.sourceNodeId,
          p.destinationNodeId ?? '',
          p.payloadBytes,
          p.qos,
          p.generatedAtMs,
          p.deliveredAtMs ?? '',
          p.attempts,
          p.status,
          p.acknowledged,
          p.dropReason ?? '',
        ]),
      ),
    ),
  ];

  // Events CSV
  const eventLines = [
    toCsvRow([
      'experiment',
      'timeMs',
      'seq',
      'eventType',
      'packetId',
      'nodeId',
      'linkId',
      'details',
    ]),
    ...experiments.flatMap((e) =>
      e.eventLog.map((ev) =>
        toCsvRow([
          e.experiment,
          ev.timeMs,
          ev.seq,
          ev.eventType,
          ev.packetId ?? '',
          ev.nodeId ?? '',
          ev.linkId ?? '',
          JSON.stringify(ev.details),
        ]),
      ),
    ),
  ];

  // Faults CSV
  const faultLines = [
    toCsvRow(['experiment', 'faultId', 'atTimeMs', 'targetId', 'action', 'value', 'source']),
    ...experiments.flatMap((e) =>
      e.faultHistory.map((f) =>
        toCsvRow([
          e.experiment,
          f.id,
          f.atTimeMs,
          f.targetId,
          f.action,
          f.value ?? '',
          'source' in f ? f.source : 'scheduled',
        ]),
      ),
    ),
  ];

  // Comparison CSV
  const comparisonLines = [
    toCsvRow(['metric', 'experimentA', 'experimentB', 'delta']),
    ...(expA && expB
      ? [
          toCsvRow([
            'PDR (%)',
            expA.metrics.pdrPercent.toFixed(2),
            expB.metrics.pdrPercent.toFixed(2),
            `${(expB.metrics.pdrPercent - expA.metrics.pdrPercent).toFixed(2)} pp`,
          ]),
          toCsvRow([
            'Average Latency (ms)',
            expA.metrics.averageLatencyMs.toFixed(2),
            expB.metrics.averageLatencyMs.toFixed(2),
            (expB.metrics.averageLatencyMs - expA.metrics.averageLatencyMs).toFixed(2),
          ]),
          toCsvRow([
            'Total Packet Drops',
            expA.metrics.totalPacketDrops,
            expB.metrics.totalPacketDrops,
            expB.metrics.totalPacketDrops - expA.metrics.totalPacketDrops,
          ]),
          toCsvRow([
            'Max Queue Utilisation (%)',
            expA.metrics.queueUtilisation.maxPercent.toFixed(2),
            expB.metrics.queueUtilisation.maxPercent.toFixed(2),
            `${(expB.metrics.queueUtilisation.maxPercent - expA.metrics.queueUtilisation.maxPercent).toFixed(2)} pp`,
          ]),
          toCsvRow([
            'Throughput (kbps)',
            expA.metrics.throughputKbps.toFixed(2),
            expB.metrics.throughputKbps.toFixed(2),
            (expB.metrics.throughputKbps - expA.metrics.throughputKbps).toFixed(2),
          ]),
        ]
      : []),
  ];

  return {
    json: JSON.stringify(jsonObj, null, 2),
    csv: {
      metrics: metricsLines.join('\n'),
      packets: packetLines.join('\n'),
      events: eventLines.join('\n'),
      faults: faultLines.join('\n'),
      comparison: comparisonLines.join('\n'),
    },
  };
}

// ------------------------------------------------------------------------------
// Zustand Store
// ------------------------------------------------------------------------------

let activeController: SimulationController | null = null;
let customControllerFactory:
  | ((onMessage: (msg: WorkerOutboundMessage) => void) => SimulationController)
  | null = null;

export const useSimStore = create<SimStore>((set, get) => {
  const handleWorkerMessage = (msg: WorkerOutboundMessage): void => {
    const state = get();
    const wallNow = Date.now();

    switch (msg.type) {
      case 'INITIALISED': {
        set({
          virtualTimeMs: msg.virtualTimeMs,
          durationMs: msg.durationMs,
          liveNodes: msg.liveNodes,
          liveLinks: msg.liveLinks,
          liveSnapshot: msg.snapshot,
          activePackets: [],
        });
        break;
      }

      case 'TICK':
      case 'STEPPED':
      case 'FAULT_APPLIED': {
        const newPackets = extractPacketsFromEvents(msg.emittedEvents, wallNow);
        const retained = state.activePackets.filter(
          (p) => wallNow - p.createdWallMs < PACKET_TTL_WALL_MS,
        );
        const combined = [...retained, ...newPackets].slice(-MAX_ACTIVE_PACKETS);

        set({
          virtualTimeMs: msg.virtualTimeMs,
          liveNodes: msg.liveNodes,
          liveLinks: msg.liveLinks,
          liveSnapshot: msg.snapshot,
          activePackets: combined,
        });
        break;
      }

      case 'COMPLETE': {
        const scenario = state.currentScenario;
        if (!scenario) return;

        const faultHistory: Array<ScheduledFault | LiveFault> = [
          ...scenario.faults,
          ...state.injectedFaults,
        ].sort((a, b) => a.atTimeMs - b.atTimeMs);

        const completedResult: ExperimentResult = {
          experiment: state.activeExperiment,
          scenario: structuredClone(scenario),
          seed: msg.result.seed,
          durationMs: msg.result.durationMs,
          metrics: msg.result.metrics,
          packets: msg.result.packets,
          nodeStats: msg.result.nodeStats,
          linkStats: msg.result.linkStats,
          eventLog: msg.result.eventLog,
          faultHistory,
          status: 'completed',
          completedAtVirtualMs: msg.result.durationMs,
        };

        set({
          simulationState: 'idle',
          virtualTimeMs: msg.result.durationMs,
          liveNodes: msg.liveNodes,
          liveLinks: msg.liveLinks,
          liveSnapshot: msg.result,
          activePackets: [],
          ...(state.activeExperiment === 'A'
            ? { activeExperimentA: completedResult }
            : { activeExperimentB: completedResult }),
        });
        break;
      }

      case 'ERROR': {
        set({
          simulationState: 'idle',
          errorMessage: msg.message,
        });
        break;
      }
    }
  };

  const ensureController = (): SimulationController => {
    if (!activeController) {
      activeController = customControllerFactory
        ? customControllerFactory(handleWorkerMessage)
        : createWorkerController(handleWorkerMessage, get().speedMultiplier);
    }
    return activeController;
  };

  const initialScenario = scenarioA_CongestedWifiGateway;

  return {
    currentScenario: initialScenario,
    scenarioA: initialScenario,
    scenarioB: null,

    simulationState: 'idle',
    speedMultiplier: 1,
    virtualTimeMs: 0,
    durationMs: initialScenario.durationSec * 1000,

    liveNodes: buildInitialNodeStates(initialScenario),
    liveLinks: buildInitialLinkStates(initialScenario),
    liveSnapshot: null,
    activePackets: [],

    activeExperimentA: null,
    activeExperimentB: null,
    activeExperiment: 'A',

    injectedFaults: [],
    scheduledFaults: [...initialScenario.faults],

    diagnosis: null,
    appliedPatch: null,
    apiStatus: 'checking',
    apiModel: null,

    isDiagnosing: false,
    isCompiling: false,
    manualMode: false,

    selectedNodeId: null,
    selectedEdgeId: null,
    layoutVersion: 0,
    errorMessage: null,

    _setControllerFactory: (factory) => {
      if (activeController) {
        activeController.dispose();
        activeController = null;
      }
      customControllerFactory = factory;
    },

    loadScenario: (incoming, options) => {
      const parsed = ScenarioSchema.parse(incoming);
      const validation = validateScenarioTopology(parsed);
      if (!validation.valid) {
        const msg = validation.errors.map((e) => e.message).join('; ');
        set({ errorMessage: `Invalid scenario topology: ${msg}` });
        throw new Error(`Invalid scenario topology: ${msg}`);
      }

      const targetExp = options?.experiment ?? 'A';
      if (activeController) {
        activeController.dispose();
        activeController = null;
      }

      const ctrl = ensureController();
      ctrl.initialise(parsed);

      set((state) => ({
        currentScenario: parsed,
        scenarioA: targetExp === 'A' ? parsed : state.scenarioA,
        scenarioB: targetExp === 'B' ? parsed : options?.keepExperimentA ? state.scenarioB : null,
        activeExperiment: targetExp,
        activeExperimentA: options?.keepExperimentA ? state.activeExperimentA : targetExp === 'A' ? null : state.activeExperimentA,
        activeExperimentB: targetExp === 'B' ? null : options?.keepExperimentA ? state.activeExperimentB : null,
        simulationState: 'idle',
        virtualTimeMs: 0,
        durationMs: Math.round(parsed.durationSec * 1000),
        liveNodes: buildInitialNodeStates(parsed),
        liveLinks: buildInitialLinkStates(parsed),
        liveSnapshot: null,
        activePackets: [],
        injectedFaults: [],
        scheduledFaults: [...parsed.faults],
        diagnosis: targetExp === 'A' && !options?.keepExperimentA ? null : state.diagnosis,
        appliedPatch: targetExp === 'A' && !options?.keepExperimentA ? null : state.appliedPatch,
        selectedNodeId: null,
        selectedEdgeId: null,
        layoutVersion: state.layoutVersion + 1,
        errorMessage: null,
      }));
    },

    applyNodeLayout: (laidOutScenario) => {
      set((state) => {
        if (!state.currentScenario) return state;
        const posById = new Map(
          laidOutScenario.nodes.map((n) => [n.id, n.position]),
        );
        const applyPositions = (s: Scenario | null): Scenario | null =>
          s
            ? {
                ...s,
                nodes: s.nodes.map((n) => {
                  const pos = posById.get(n.id);
                  return pos ? { ...n, position: pos } : n;
                }),
              }
            : null;
        return {
          currentScenario: applyPositions(state.currentScenario),
          scenarioA:
            state.activeExperiment === 'A'
              ? applyPositions(state.scenarioA)
              : state.scenarioA,
          scenarioB:
            state.activeExperiment === 'B'
              ? applyPositions(state.scenarioB)
              : state.scenarioB,
          layoutVersion: state.layoutVersion + 1,
        };
      });
    },

    updateNodePosition: (nodeId, position) => {
      set((state) => {
        if (!state.currentScenario) return state;
        const nextPos = { x: Math.round(position.x), y: Math.round(position.y) };
        const patchNodes = (s: Scenario | null): Scenario | null =>
          s
            ? {
                ...s,
                nodes: s.nodes.map((n) =>
                  n.id === nodeId ? { ...n, position: nextPos } : n,
                ),
              }
            : null;
        return {
          currentScenario: patchNodes(state.currentScenario),
          scenarioA: state.activeExperiment === 'A' ? patchNodes(state.scenarioA) : state.scenarioA,
          scenarioB: state.activeExperiment === 'B' ? patchNodes(state.scenarioB) : state.scenarioB,
        };
      });
    },

    updateScenarioManual: (updated) => {
      try {
        const parsed = ScenarioSchema.parse(updated);
        const validation = validateScenarioTopology(parsed);
        if (!validation.valid) {
          set({
            errorMessage: validation.errors.map((e) => e.message).join('; '),
          });
          return false;
        }
        get().loadScenario(parsed, {
          experiment: get().activeExperiment,
          keepExperimentA: true,
        });
        return true;
      } catch (err) {
        set({
          errorMessage: err instanceof Error ? err.message : 'Invalid manual scenario edit.',
        });
        return false;
      }
    },

    setManualMode: (enabled) => set({ manualMode: enabled }),

    setSpeedMultiplier: (speed) => {
      set({ speedMultiplier: speed });
      if (activeController) {
        activeController.setSpeed(speed);
      }
    },

    runSim: () => {
      const state = get();
      if (!state.currentScenario) return;
      const ctrl = ensureController();
      ctrl.initialise(state.currentScenario);
      ctrl.setSpeed(state.speedMultiplier);
      set({
        simulationState: 'running',
        injectedFaults: [],
        activePackets: [],
        errorMessage: null,
      });
      ctrl.run();
    },

    pauseSim: () => {
      if (get().simulationState !== 'running') return;
      ensureController().pause();
      set({ simulationState: 'paused' });
    },

    resumeSim: () => {
      if (get().simulationState !== 'paused') return;
      ensureController().resume();
      set({ simulationState: 'running' });
    },

    stepSim: () => {
      const state = get();
      if (!state.currentScenario) return;
      const ctrl = ensureController();
      if (state.simulationState === 'idle' && state.virtualTimeMs === 0) {
        ctrl.initialise(state.currentScenario);
      }
      set({ simulationState: 'paused', errorMessage: null });
      ctrl.step();
    },

    resetSim: () => {
      const state = get();
      if (!state.currentScenario) return;
      const ctrl = ensureController();
      ctrl.reset();
      set({
        simulationState: 'idle',
        virtualTimeMs: 0,
        activePackets: [],
        injectedFaults: [],
        liveNodes: buildInitialNodeStates(state.currentScenario),
        liveLinks: buildInitialLinkStates(state.currentScenario),
        liveSnapshot: null,
        errorMessage: null,
      });
    },

    injectFault: (faultInput) => {
      const state = get();
      if (!state.currentScenario) return;
      const liveFault: LiveFault = {
        ...faultInput,
        id: `live-${Date.now()}-${state.injectedFaults.length + 1}`,
        atTimeMs: state.virtualTimeMs,
        source: 'live',
      };
      const ctrl = ensureController();
      ctrl.injectFault(liveFault);
      set({
        injectedFaults: [...state.injectedFaults, liveFault],
      });
    },

    applyCounterfactualPatch: (patch) => {
      const state = get();
      const baseline = state.activeExperimentA?.scenario ?? state.scenarioA ?? state.currentScenario;
      if (!baseline) {
        throw new Error('No baseline scenario available for counterfactual patch.');
      }

      const patchedScenario = applyCounterfactualPatchToScenario(baseline, patch);
      set({ appliedPatch: patch });
      get().loadScenario(patchedScenario, { experiment: 'B', keepExperimentA: true });
      return patchedScenario;
    },

    switchExperiment: (experiment) => {
      const state = get();
      if (experiment === state.activeExperiment) return;
      const targetScenario =
        experiment === 'A'
          ? state.activeExperimentA?.scenario ?? state.scenarioA
          : state.activeExperimentB?.scenario ?? state.scenarioB;
      if (!targetScenario) return;

      if (activeController) {
        activeController.dispose();
        activeController = null;
      }

      const existingResult =
        experiment === 'A' ? state.activeExperimentA : state.activeExperimentB;

      set({
        activeExperiment: experiment,
        currentScenario: targetScenario,
        simulationState: 'idle',
        virtualTimeMs: existingResult ? existingResult.completedAtVirtualMs : 0,
        durationMs: Math.round(targetScenario.durationSec * 1000),
        liveSnapshot: existingResult
          ? {
              scenarioName: existingResult.scenario.name,
              seed: existingResult.seed,
              durationMs: existingResult.durationMs,
              metrics: existingResult.metrics,
              packets: existingResult.packets,
              nodeStats: existingResult.nodeStats,
              linkStats: existingResult.linkStats,
              eventLog: existingResult.eventLog,
            }
          : null,
        liveNodes: buildInitialNodeStates(targetScenario),
        liveLinks: buildInitialLinkStates(targetScenario),
        scheduledFaults: [...targetScenario.faults],
        injectedFaults: [],
        activePackets: [],
      });
    },

    selectNode: (nodeId) => set({ selectedNodeId: nodeId, selectedEdgeId: null }),
    selectEdge: (edgeId) => set({ selectedEdgeId: edgeId, selectedNodeId: null }),
    clearError: () => set({ errorMessage: null }),
    setError: (message) => set({ errorMessage: message }),

    checkApiHealth: async () => {
      set({ apiStatus: 'checking' });
      try {
        const resp = await fetch('/api/health');
        if (!resp.ok) {
          set({ apiStatus: 'unavailable' });
          return;
        }
        const data = (await resp.json()) as {
          status?: string;
          aiConfigured?: boolean;
          model?: string;
        };
        set({
          apiStatus: data.aiConfigured ? 'configured' : 'not_configured',
          apiModel: data.model ?? null,
        });
      } catch {
        set({ apiStatus: 'unavailable' });
      }
    },

    compileScenarioFromPrompt: async (prompt) => {
      set({ isCompiling: true, errorMessage: null });
      try {
        const resp = await fetch('/api/compile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt }),
        });
        const body = (await resp.json()) as {
          success?: boolean;
          scenario?: Scenario;
          error?: { message?: string };
        };
        if (!resp.ok || !body.success || !body.scenario) {
          throw new Error(body.error?.message ?? 'Scenario compilation failed.');
        }
        get().loadScenario(body.scenario, { experiment: 'A' });
        set({ isCompiling: false });
        return get().currentScenario;
      } catch (err) {
        set({
          isCompiling: false,
          errorMessage: err instanceof Error ? err.message : 'Scenario compilation failed.',
        });
        return null;
      }
    },

    diagnoseActiveExperiment: async () => {
      const state = get();
      const expResult =
        state.activeExperiment === 'A'
          ? state.activeExperimentA
          : state.activeExperimentB;
      const scenario = expResult?.scenario ?? state.currentScenario;
      const snapshot = expResult ?? state.liveSnapshot;

      if (!scenario || !snapshot) {
        set({ errorMessage: 'Run a simulation before requesting Gemini diagnosis.' });
        return null;
      }

      const rawLog = snapshot.eventLog;
      const sampledLog =
        rawLog.length > 300
          ? [...rawLog.slice(0, 100), ...rawLog.slice(-200)]
          : rawLog;

      set({ isDiagnosing: true, errorMessage: null });
      try {
        const resp = await fetch('/api/diagnose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scenario,
            metrics: snapshot.metrics,
            eventLog: sampledLog,
          }),
        });
        const body = (await resp.json()) as {
          success?: boolean;
          diagnosis?: DiagnosisResponse;
          error?: { message?: string };
        };
        if (!resp.ok || !body.success || !body.diagnosis) {
          throw new Error(body.error?.message ?? 'Root-cause diagnosis failed.');
        }
        set({
          diagnosis: body.diagnosis,
          isDiagnosing: false,
        });
        return body.diagnosis;
      } catch (err) {
        set({
          isDiagnosing: false,
          errorMessage: err instanceof Error ? err.message : 'Root-cause diagnosis failed.',
        });
        return null;
      }
    },

    exportExperimentResults: (_format = 'json') => {
      const state = get();
      return buildExportBundle(
        state.activeExperimentA,
        state.activeExperimentB,
        state.appliedPatch,
      );
    },
  };
});

