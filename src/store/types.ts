import type {
  EventLogEntry,
  LinkStatistics,
  LiveFaultInput,
  LiveLinkState,
  LiveNodeState,
  NodeStatistics,
  PacketRecord,
  SimulationMetrics,
  SimulationResult,
} from '../core/engine';
import {
  ScenarioSchema,
  type FaultAction,
  type NetworkLink,
  type NetworkNode,
  type Scenario,
  type ScheduledFault,
} from '../core/schema';
import { validateScenarioTopology } from '../core/validator';

export type SimulationState = 'idle' | 'running' | 'paused';

export type SpeedMultiplier = 1 | 2 | 5 | 'real-time';

export type ApiStatus =
  | 'checking'
  | 'configured'
  | 'not_configured'
  | 'unavailable';

export interface LiveFault {
  id: string;
  atTimeMs: number;
  targetId: string;
  action: FaultAction;
  value?: number;
  source: 'live';
}

export interface PacketState {
  id: string;
  packetId: string;
  linkId: string;
  fromNodeId: string;
  toNodeId: string;
  startTimeMs: number;
  endTimeMs: number;
  status: 'transmitting' | 'dropped' | 'queued' | 'retransmit' | 'delivered';
  createdWallMs: number;
}

export interface ExperimentResult {
  experiment: 'A' | 'B';
  scenario: Scenario;
  seed: number;
  durationMs: number;
  metrics: SimulationMetrics;
  packets: PacketRecord[];
  nodeStats: Record<string, NodeStatistics>;
  linkStats: Record<string, LinkStatistics>;
  eventLog: EventLogEntry[];
  faultHistory: Array<ScheduledFault | LiveFault>;
  status: 'completed' | 'in_progress';
  completedAtVirtualMs: number;
}

export interface RootCause {
  id: string;
  title: string;
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  evidence: string[];
  affectedNodes: string[];
  affectedLinks: string[];
}

export interface CounterfactualPatch {
  nodes: NetworkNode[];
  links: NetworkLink[];
  faults: ScheduledFault[];
  removeNodeIds: string[];
  removeLinkIds: string[];
  removeFaultIds: string[];
}

export interface DiagnosisResponse {
  rootCauses: RootCause[];
  remediationSummary: string;
  counterfactualPatch: CounterfactualPatch;
}

export interface SimulationController {
  initialise(scenario: Scenario): void;
  run(): void;
  pause(): void;
  resume(): void;
  step(): void;
  injectFault(fault: LiveFault): void;
  setSpeed(speed: SpeedMultiplier): void;
  reset(): void;
  dispose(): void;
}

export type WorkerInboundMessage =
  | { type: 'INIT'; scenario: Scenario; speed: SpeedMultiplier }
  | { type: 'RUN' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'STEP' }
  | { type: 'INJECT_FAULT'; fault: LiveFaultInput }
  | { type: 'SET_SPEED'; speed: SpeedMultiplier }
  | { type: 'RESET' };

export type WorkerOutboundMessage =
  | {
      type: 'INITIALISED';
      virtualTimeMs: number;
      durationMs: number;
      liveNodes: Record<string, LiveNodeState>;
      liveLinks: Record<string, LiveLinkState>;
      snapshot: SimulationResult;
    }
  | {
      type: 'TICK';
      virtualTimeMs: number;
      emittedEvents: EventLogEntry[];
      liveNodes: Record<string, LiveNodeState>;
      liveLinks: Record<string, LiveLinkState>;
      snapshot: SimulationResult;
    }
  | {
      type: 'STEPPED';
      virtualTimeMs: number;
      finished: boolean;
      emittedEvents: EventLogEntry[];
      liveNodes: Record<string, LiveNodeState>;
      liveLinks: Record<string, LiveLinkState>;
      snapshot: SimulationResult;
    }
  | {
      type: 'FAULT_APPLIED';
      virtualTimeMs: number;
      emittedEvents: EventLogEntry[];
      liveNodes: Record<string, LiveNodeState>;
      liveLinks: Record<string, LiveLinkState>;
      snapshot: SimulationResult;
    }
  | {
      type: 'COMPLETE';
      result: SimulationResult;
      liveNodes: Record<string, LiveNodeState>;
      liveLinks: Record<string, LiveLinkState>;
    }
  | {
      type: 'ERROR';
      message: string;
    };

/**
 * Applies a CounterfactualPatch to a deep copy of `original`, validates the resulting
 * scenario against the Phase 1 Zod schema and topology validator, and returns it.
 */
export function applyCounterfactualPatchToScenario(
  original: Scenario,
  patch: CounterfactualPatch,
): Scenario {
  const nodeMap = new Map<string, NetworkNode>(
    original.nodes.map((n) => [n.id, structuredClone(n)]),
  );
  const linkMap = new Map<string, NetworkLink>(
    original.links.map((l) => [l.id, structuredClone(l)]),
  );
  const faultMap = new Map<string, ScheduledFault>(
    original.faults.map((f) => [f.id, structuredClone(f)]),
  );

  for (const id of patch.removeNodeIds) {
    if (!nodeMap.has(id)) {
      throw new Error(`Counterfactual patch removes unknown node "${id}".`);
    }
    nodeMap.delete(id);
  }
  for (const id of patch.removeLinkIds) {
    if (!linkMap.has(id)) {
      throw new Error(`Counterfactual patch removes unknown link "${id}".`);
    }
    linkMap.delete(id);
  }
  for (const id of patch.removeFaultIds) {
    if (!faultMap.has(id)) {
      throw new Error(`Counterfactual patch removes unknown fault "${id}".`);
    }
    faultMap.delete(id);
  }

  for (const node of patch.nodes) {
    nodeMap.set(node.id, structuredClone(node));
  }
  for (const link of patch.links) {
    linkMap.set(link.id, structuredClone(link));
  }
  for (const fault of patch.faults) {
    faultMap.set(fault.id, structuredClone(fault));
  }

  const candidate = ScenarioSchema.parse({
    name: `${original.name} (Experiment B)`,
    description: original.description,
    durationSec: original.durationSec,
    seed: original.seed,
    nodes: [...nodeMap.values()],
    links: [...linkMap.values()],
    faults: [...faultMap.values()],
  });

  const validation = validateScenarioTopology(candidate);
  if (!validation.valid) {
    const summary = validation.errors.map((e) => e.message).join('; ');
    throw new Error(`Patched scenario has invalid topology: ${summary}`);
  }

  return candidate;
}

