import {
  EventQueue,
  createPRNG,
  type AckEventPayload,
  type ArriveEventPayload,
  type FaultEventPayload,
  type PRNG,
  type PublishEventPayload,
  type RetransmitEventPayload,
  type SimEvent,
  type TransmitStartEventPayload,
} from './des';
import {
  ScenarioSchema,
  type FaultAction,
  type NetworkLink,
  type NetworkNode,
  type QoSLevel,
  type Scenario,
  type ScenarioInput,
} from './schema';
import { validateScenarioTopology } from './validator';

export interface SimulationOptions {
  /** Acknowledgement timeout in milliseconds for QoS 1 packets (default: 1000). */
  ackTimeoutMs?: number;
  /** Maximum number of QoS 1 retransmission attempts after the initial send (default: 3). */
  maxRetries?: number;
}

export type DropReason =
  | 'packet_loss'
  | 'queue_overflow'
  | 'edge_filtered'
  | 'node_down'
  | 'link_down'
  | 'no_route'
  | 'ack_timeout_exhausted';

export type PacketStatus =
  | 'in_flight'
  | 'delivered'
  | 'dropped'
  | 'filtered'
  | 'failed_ack';

export interface PacketRecord {
  packetId: string;
  sourceNodeId: string;
  destinationNodeId?: string;
  payloadBytes: number;
  qos: Exclude<QoSLevel, 2>;
  generatedAtMs: number;
  attempts: number;
  status: PacketStatus;
  deliveredAtMs?: number;
  acknowledged: boolean;
  dropReason?: DropReason;
}

export interface EventLogEntry {
  timeMs: number;
  seq: number;
  eventType: string;
  packetId?: string;
  nodeId?: string;
  linkId?: string;
  details: Record<string, unknown>;
}

export interface NodeStatistics {
  nodeId: string;
  type: NetworkNode['type'];
  packetsGenerated: number;
  packetsForwarded: number;
  packetsDelivered: number;
  packetsDropped: number;
  packetsFiltered: number;
  currentQueueOccupancy: number;
  maxQueueOccupancy: number;
  averageQueueOccupancy: number;
  queueCapacity: number;
  maxQueueUtilisationPercent: number;
  averageQueueUtilisationPercent: number;
}

export interface LinkStatistics {
  linkId: string;
  source: string;
  target: string;
  medium: NetworkLink['medium'];
  transmissionsStarted: number;
  packetsDelivered: number;
  packetsLost: number;
  bytesTransmitted: number;
}

export interface QueueUtilisationSummary {
  /** Peak queue occupancy across all nodes divided by total capacity, or per-node max. */
  maxPercent: number;
  /** Time-weighted average queue occupancy across all nodes over simulation duration. */
  averagePercent: number;
}

export interface SimulationMetrics {
  pdrPercent: number;
  averageLatencyMs: number;
  /** 95th percentile latency computed via the nearest-rank method (0 if no deliveries). */
  p95LatencyMs: number;
  throughputKbps: number;
  totalGeneratedPackets: number;
  totalDeliveredUniquePackets: number;
  totalTransmissionAttempts: number;
  totalPacketDrops: number;
  dropsByReason: Record<DropReason, number>;
  retransmissionCount: number;
  duplicateArrivals: number;
  filteredPackets: number;
  queueUtilisation: QueueUtilisationSummary;
}

export interface SimulationResult {
  scenarioName: string;
  seed: number;
  durationMs: number;
  metrics: SimulationMetrics;
  packets: PacketRecord[];
  nodeStats: Record<string, NodeStatistics>;
  linkStats: Record<string, LinkStatistics>;
  eventLog: EventLogEntry[];
}

export interface LiveFaultInput {
  id: string;
  targetId: string;
  action: FaultAction;
  value?: number;
}

export interface LiveNodeState {
  nodeId: string;
  up: boolean;
  queuedCount: number;
  queueCapacity: number;
}

export interface LiveLinkState {
  linkId: string;
  up: boolean;
  latencyMs: number;
  packetLoss: number;
  bandwidthKbps: number;
}

export interface SimulationStepResult {
  processed: boolean;
  finished: boolean;
  virtualTimeMs: number;
  emittedEvents: EventLogEntry[];
}

export interface SimulationSession {
  readonly scenario: Scenario;
  readonly durationMs: number;
  getVirtualTimeMs(): number;
  isFinished(): boolean;
  peekNextTimeMs(): number | undefined;
  step(): SimulationStepResult;
  injectLiveFault(fault: LiveFaultInput): EventLogEntry[];
  getLiveNodeStates(): Record<string, LiveNodeState>;
  getLiveLinkStates(): Record<string, LiveLinkState>;
  getSnapshot(): SimulationResult;
  getResult(): SimulationResult;
}

interface RuntimeNode {
  config: NetworkNode;
  up: boolean;
  queuedCount: number;
  maxOccupancy: number;
  occupancyTimeIntegral: number;
  lastQueueUpdateMs: number;
  packetsGenerated: number;
  packetsForwarded: number;
  packetsDelivered: number;
  packetsDropped: number;
  packetsFiltered: number;
}

interface RuntimeLink {
  config: NetworkLink;
  up: boolean;
  latencyMs: number;
  jitterMs: number;
  packetLoss: number;
  bandwidthKbps: number;
  nextFreeTimeMs: number;
  transmissionsStarted: number;
  packetsDelivered: number;
  packetsLost: number;
  bytesTransmitted: number;
}

interface UnackedEntry {
  packetId: string;
  sourceNodeId: string;
  payloadBytes: number;
  generatedAtMs: number;
  currentAttempt: number;
}

interface RouteHop {
  linkId: string;
  nextNodeId: string;
  destinationNodeId: string;
  totalLatencyMs: number;
}

const DESTINATION_TYPES = new Set<NetworkNode['type']>([
  'mqtt_broker',
  'cloud_server',
]);

const DEFAULT_ACK_TIMEOUT_MS = 1000;
const DEFAULT_MAX_RETRIES = 3;
const ACK_PAYLOAD_BYTES = 64;

/**
 * Calculates deterministic transmission delay in integer milliseconds (minimum 1 ms).
 * Formula: T_tx = (PayloadBytes * 8) / BandwidthKbps
 */
function calculateTxDelayMs(payloadBytes: number, bandwidthKbps: number): number {
  const raw = (payloadBytes * 8) / bandwidthKbps;
  return Math.max(1, Math.round(raw));
}

/**
 * Computes the 95th percentile of a numeric sample using the nearest-rank method.
 * Returns 0 when the sample is empty.
 */
function computeP95NearestRank(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil(0.95 * sorted.length);
  const index = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[index];
}

/**
 * Updates the time-weighted queue occupancy integral for a node before modifying `queuedCount`.
 */
function updateQueueOccupancy(node: RuntimeNode, nowMs: number, delta: number): void {
  if (nowMs > node.lastQueueUpdateMs) {
    node.occupancyTimeIntegral += node.queuedCount * (nowMs - node.lastQueueUpdateMs);
    node.lastQueueUpdateMs = nowMs;
  }
  node.queuedCount = Math.max(0, node.queuedCount + delta);
  if (node.queuedCount > node.maxOccupancy) {
    node.maxOccupancy = node.queuedCount;
  }
}

/**
 * Finds the deterministic shortest directed path from `startId` to either a specific
 * `targetId` or the nearest reachable destination (`mqtt_broker` / `cloud_server`).
 * Uses nominal link latency as edge weight, breaking ties by hop count and lexical
 * ordering of node and link identifiers.
 */
function findShortestRoute(
  startId: string,
  targetId: string | undefined,
  nodes: ReadonlyMap<string, RuntimeNode>,
  outgoingLinks: ReadonlyMap<string, readonly RuntimeLink[]>,
): RouteHop | undefined {
  const startNode = nodes.get(startId);
  if (!startNode || !startNode.up) {
    return undefined;
  }

  interface DijkstraState {
    nodeId: string;
    cost: number;
    hops: number;
    firstLinkId: string;
    firstNextNodeId: string;
  }

  const dist = new Map<string, { cost: number; hops: number; pathKey: string }>();
  const firstHop = new Map<string, { linkId: string; nextNodeId: string }>();
  const visited = new Set<string>();
  const frontier: DijkstraState[] = [
    { nodeId: startId, cost: 0, hops: 0, firstLinkId: '', firstNextNodeId: '' },
  ];
  dist.set(startId, { cost: 0, hops: 0, pathKey: '' });

  while (frontier.length > 0) {
    frontier.sort((a, b) => {
      if (a.cost !== b.cost) return a.cost - b.cost;
      if (a.hops !== b.hops) return a.hops - b.hops;
      if (a.firstNextNodeId !== b.firstNextNodeId) {
        return a.firstNextNodeId.localeCompare(b.firstNextNodeId);
      }
      if (a.firstLinkId !== b.firstLinkId) {
        return a.firstLinkId.localeCompare(b.firstLinkId);
      }
      return a.nodeId.localeCompare(b.nodeId);
    });

    const current = frontier.shift()!;
    if (visited.has(current.nodeId)) {
      continue;
    }
    visited.add(current.nodeId);

    if (current.nodeId !== startId) {
      const candidateNode = nodes.get(current.nodeId);
      const isTargetMatch =
        targetId !== undefined
          ? current.nodeId === targetId
          : candidateNode !== undefined && DESTINATION_TYPES.has(candidateNode.config.type);

      if (isTargetMatch) {
        const hop = firstHop.get(current.nodeId);
        if (hop) {
          return {
            linkId: hop.linkId,
            nextNodeId: hop.nextNodeId,
            destinationNodeId: current.nodeId,
            totalLatencyMs: current.cost,
          };
        }
      }
    }

    const links = outgoingLinks.get(current.nodeId) ?? [];
    for (const link of links) {
      if (!link.up) {
        continue;
      }
      const nextNode = nodes.get(link.config.target);
      if (!nextNode || !nextNode.up) {
        continue;
      }

      const nextCost = current.cost + link.latencyMs;
      const nextHops = current.hops + 1;
      const currentDist = dist.get(current.nodeId)!;
      const nextPathKey =
        currentDist.pathKey === ''
          ? `${link.config.target}:${link.config.id}`
          : `${currentDist.pathKey}|${link.config.target}:${link.config.id}`;

      const prevBest = dist.get(link.config.target);
      const isBetter =
        prevBest === undefined ||
        nextCost < prevBest.cost ||
        (nextCost === prevBest.cost && nextHops < prevBest.hops) ||
        (nextCost === prevBest.cost &&
          nextHops === prevBest.hops &&
          nextPathKey.localeCompare(prevBest.pathKey) < 0);

      if (isBetter) {
        dist.set(link.config.target, {
          cost: nextCost,
          hops: nextHops,
          pathKey: nextPathKey,
        });
        const hopInfo =
          current.nodeId === startId
            ? { linkId: link.config.id, nextNodeId: link.config.target }
            : firstHop.get(current.nodeId)!;
        firstHop.set(link.config.target, hopInfo);

        frontier.push({
          nodeId: link.config.target,
          cost: nextCost,
          hops: nextHops,
          firstLinkId: hopInfo.linkId,
          firstNextNodeId: hopInfo.nextNodeId,
        });
      }
    }
  }

  return undefined;
}

/**
 * Executes a deterministic discrete-event simulation for the given AutoLab scenario.
 *
 * Simulation assumptions:
 * - All simulation timestamps are integer milliseconds.
 * - Links are directional; ACKs require a valid directed reverse path.
 * - In-flight packets whose target node or link goes down before arrival are dropped on arrival.
 * - QoS 2 is explicitly rejected in Phase 1.
 */
export function createSimulationSession(
  scenarioInput: ScenarioInput | Scenario,
  options: SimulationOptions = {},
): SimulationSession {
  // 1. Validate scenario schema and network topology.
  const scenario = ScenarioSchema.parse(scenarioInput);
  const topology = validateScenarioTopology(scenario);
  if (!topology.valid) {
    const summary = topology.errors.map((e) => `[${e.code}] ${e.message}`).join('; ');
    throw new Error(`Invalid scenario topology: ${summary}`);
  }

  const ackTimeoutMs = Math.max(1, Math.round(options.ackTimeoutMs ?? DEFAULT_ACK_TIMEOUT_MS));
  const maxRetries = Math.max(0, Math.round(options.maxRetries ?? DEFAULT_MAX_RETRIES));
  const durationMs = Math.round(scenario.durationSec * 1000);

  // 2. Initialise deterministic PRNG and event priority queue.
  const prng: PRNG = createPRNG(scenario.seed);
  const queue = new EventQueue();

  // 3. Initialise runtime node and link state.
  const nodes = new Map<string, RuntimeNode>();
  const outgoingLinks = new Map<string, RuntimeLink[]>();
  const links = new Map<string, RuntimeLink>();

  for (const nodeCfg of scenario.nodes) {
    nodes.set(nodeCfg.id, {
      config: nodeCfg,
      up: true,
      queuedCount: 0,
      maxOccupancy: 0,
      occupancyTimeIntegral: 0,
      lastQueueUpdateMs: 0,
      packetsGenerated: 0,
      packetsForwarded: 0,
      packetsDelivered: 0,
      packetsDropped: 0,
      packetsFiltered: 0,
    });
    outgoingLinks.set(nodeCfg.id, []);
  }

  for (const linkCfg of scenario.links) {
    const runtimeLink: RuntimeLink = {
      config: linkCfg,
      up: linkCfg.up,
      latencyMs: linkCfg.latencyMs,
      jitterMs: linkCfg.jitterMs,
      packetLoss: linkCfg.packetLoss,
      bandwidthKbps: linkCfg.bandwidthKbps,
      nextFreeTimeMs: 0,
      transmissionsStarted: 0,
      packetsDelivered: 0,
      packetsLost: 0,
      bytesTransmitted: 0,
    };
    links.set(linkCfg.id, runtimeLink);
    outgoingLinks.get(linkCfg.source)?.push(runtimeLink);
  }

  // Ensure deterministic lexical ordering of outgoing links per node.
  for (const linkList of outgoingLinks.values()) {
    linkList.sort((a, b) => a.config.id.localeCompare(b.config.id));
  }

  // 4. Initialise tracking registries and metrics counters.
  const packetRecords = new Map<string, PacketRecord>();
  const unackedRegistry = new Map<string, UnackedEntry>();
  const deliveredUniqueIds = new Set<string>();
  const deliveryLatencies: number[] = [];
  const eventLog: EventLogEntry[] = [];

  const dropsByReason: Record<DropReason, number> = {
    packet_loss: 0,
    queue_overflow: 0,
    edge_filtered: 0,
    node_down: 0,
    link_down: 0,
    no_route: 0,
    ack_timeout_exhausted: 0,
  };

  let totalGeneratedPackets = 0;
  let totalTransmissionAttempts = 0;
  let totalPacketDrops = 0;
  let retransmissionCount = 0;
  let duplicateArrivals = 0;
  let filteredPackets = 0;
  let deliveredPayloadBytes = 0;
  let ackCounter = 0;

  const logEvent = (
    event: SimEvent,
    eventType: string,
    details: Record<string, unknown>,
    ids?: { packetId?: string; nodeId?: string; linkId?: string },
  ): void => {
    eventLog.push({
      timeMs: event.timeMs,
      seq: event.seq,
      eventType,
      packetId: ids?.packetId,
      nodeId: ids?.nodeId,
      linkId: ids?.linkId,
      details,
    });
  };

  const recordDrop = (
    packetId: string,
    reason: DropReason,
    nodeId?: string,
    isAck = false,
  ): void => {
    if (!isAck) {
      totalPacketDrops++;
      dropsByReason[reason]++;
      const rec = packetRecords.get(packetId);
      if (rec && rec.status === 'in_flight') {
        rec.status = reason === 'edge_filtered' ? 'filtered' : 'dropped';
        rec.dropReason = reason;
      }
    }
    if (nodeId) {
      const node = nodes.get(nodeId);
      if (node && !isAck) {
        if (reason === 'edge_filtered') {
          node.packetsFiltered++;
        } else {
          node.packetsDropped++;
        }
      }
    }
  };

  /**
   * Attempts to enqueue a packet (data or ACK) at `nodeId` for forwarding toward
   * `preferredDestinationId` (or nearest reachable broker/cloud server).
   */
  const enqueueForForwarding = (
    nowMs: number,
    event: SimEvent,
    params: {
      packetId: string;
      nodeId: string;
      originNodeId: string;
      preferredDestinationId?: string;
      payloadBytes: number;
      qos: Exclude<QoSLevel, 2>;
      attempt: number;
      isAck: boolean;
      ackForPacketId?: string;
      generatedAtMs: number;
    },
  ): void => {
    const node = nodes.get(params.nodeId);
    if (!node || !node.up) {
      recordDrop(params.packetId, 'node_down', params.nodeId, params.isAck);
      logEvent(
        event,
        'PACKET_DROP',
        { reason: 'node_down', isAck: params.isAck, attempt: params.attempt },
        { packetId: params.packetId, nodeId: params.nodeId },
      );
      return;
    }

    // Apply edge filtering at edge_gateway nodes for data packets.
    if (
      !params.isAck &&
      node.config.type === 'edge_gateway' &&
      node.config.edgeFilterRatio > 0
    ) {
      if (prng.chance(node.config.edgeFilterRatio)) {
        filteredPackets++;
        recordDrop(params.packetId, 'edge_filtered', params.nodeId, false);
        logEvent(
          event,
          'EDGE_FILTERED',
          { filterRatio: node.config.edgeFilterRatio, attempt: params.attempt },
          { packetId: params.packetId, nodeId: params.nodeId },
        );
        return;
      }
    }

    // Determine next hop via deterministic shortest-path routing.
    let route = findShortestRoute(
      params.nodeId,
      params.preferredDestinationId,
      nodes,
      outgoingLinks,
    );

    // For data packets, if a previously chosen destination became unreachable, fail over to another destination.
    if (!route && !params.isAck && params.preferredDestinationId !== undefined) {
      route = findShortestRoute(params.nodeId, undefined, nodes, outgoingLinks);
    }

    if (!route) {
      recordDrop(params.packetId, 'no_route', params.nodeId, params.isAck);
      logEvent(
        event,
        'PACKET_DROP',
        { reason: 'no_route', isAck: params.isAck, attempt: params.attempt },
        { packetId: params.packetId, nodeId: params.nodeId },
      );
      return;
    }

    // Enforce per-node forwarding queue capacity via tail-drop.
    if (node.queuedCount >= node.config.queueCapacity) {
      recordDrop(params.packetId, 'queue_overflow', params.nodeId, params.isAck);
      logEvent(
        event,
        'QUEUE_OVERFLOW',
        {
          queueCapacity: node.config.queueCapacity,
          occupancy: node.queuedCount,
          isAck: params.isAck,
          attempt: params.attempt,
        },
        { packetId: params.packetId, nodeId: params.nodeId },
      );
      return;
    }

    const link = links.get(route.linkId)!;
    updateQueueOccupancy(node, nowMs, +1);

    const txDelayMs = calculateTxDelayMs(params.payloadBytes, link.bandwidthKbps);
    const txStartTimeMs = Math.max(nowMs, link.nextFreeTimeMs);
    link.nextFreeTimeMs = txStartTimeMs + txDelayMs;

    if (!params.isAck) {
      const rec = packetRecords.get(params.packetId);
      if (rec && rec.destinationNodeId === undefined) {
        rec.destinationNodeId = route.destinationNodeId;
      }
    }

    queue.push({
      timeMs: txStartTimeMs,
      type: 'TRANSMIT_START',
      payload: {
        packetId: params.packetId,
        linkId: link.config.id,
        fromNodeId: params.nodeId,
        toNodeId: route.nextNodeId,
        originNodeId: params.originNodeId,
        destinationNodeId: route.destinationNodeId,
        payloadBytes: params.payloadBytes,
        qos: params.qos,
        attempt: params.attempt,
        isAck: params.isAck,
        ackForPacketId: params.ackForPacketId,
        generatedAtMs: params.generatedAtMs,
      },
    });
  };

  // 5. Schedule initial sensor publications (for t < durationMs).
  const sortedNodes = [...scenario.nodes].sort((a, b) => a.id.localeCompare(b.id));
  for (const nodeCfg of sortedNodes) {
    if (nodeCfg.type === 'iot_sensor' && nodeCfg.publishIntervalMs !== undefined) {
      const intervalMs = Math.max(1, Math.round(nodeCfg.publishIntervalMs));
      const qos = nodeCfg.qos as Exclude<QoSLevel, 2>;
      let seqIndex = 0;

      for (let t = 0; t < durationMs; t += intervalMs) {
        const packetId = `pkt-${nodeCfg.id}-${seqIndex++}`;
        queue.push({
          timeMs: t,
          type: 'PUBLISH',
          payload: {
            packetId,
            sourceNodeId: nodeCfg.id,
            payloadBytes: nodeCfg.payloadBytes,
            qos,
          },
        });
      }
    }
  }

  // 6. Schedule fault injection events.
  for (const fault of scenario.faults) {
    const faultTimeMs = Math.round(fault.atTimeMs);
    queue.push({
      timeMs: faultTimeMs,
      type: 'FAULT',
      payload: {
        faultId: fault.id,
        targetId: fault.targetId,
        action: fault.action,
        value: fault.value,
      },
    });
  }

  // 7. Helper to process a single discrete event.
  let virtualTimeMs = 0;

  const isFinished = (): boolean => {
    const next = queue.peek();
    return next === undefined || next.timeMs > durationMs;
  };

  const processEvent = (event: SimEvent): EventLogEntry[] => {
    const logStartIndex = eventLog.length;
    const nowMs = event.timeMs;
    if (nowMs > virtualTimeMs) {
      virtualTimeMs = nowMs;
    }

    switch (event.type) {
      case 'PUBLISH': {
        const payload = event.payload as PublishEventPayload;
        const sourceNode = nodes.get(payload.sourceNodeId)!;

        totalGeneratedPackets++;
        sourceNode.packetsGenerated++;

        packetRecords.set(payload.packetId, {
          packetId: payload.packetId,
          sourceNodeId: payload.sourceNodeId,
          payloadBytes: payload.payloadBytes,
          qos: payload.qos,
          generatedAtMs: nowMs,
          attempts: 1,
          status: 'in_flight',
          acknowledged: payload.qos === 0,
        });

        logEvent(
          event,
          'PUBLISH',
          {
            payloadBytes: payload.payloadBytes,
            qos: payload.qos,
          },
          { packetId: payload.packetId, nodeId: payload.sourceNodeId },
        );

        if (payload.qos === 1) {
          unackedRegistry.set(payload.packetId, {
            packetId: payload.packetId,
            sourceNodeId: payload.sourceNodeId,
            payloadBytes: payload.payloadBytes,
            generatedAtMs: nowMs,
            currentAttempt: 1,
          });
          queue.push({
            timeMs: nowMs + ackTimeoutMs,
            type: 'RETRANSMIT',
            payload: {
              packetId: payload.packetId,
              sourceNodeId: payload.sourceNodeId,
              payloadBytes: payload.payloadBytes,
              attempt: 2,
              generatedAtMs: nowMs,
            },
          });
        }

        enqueueForForwarding(nowMs, event, {
          packetId: payload.packetId,
          nodeId: payload.sourceNodeId,
          originNodeId: payload.sourceNodeId,
          payloadBytes: payload.payloadBytes,
          qos: payload.qos,
          attempt: 1,
          isAck: false,
          generatedAtMs: nowMs,
        });
        break;
      }

      case 'TRANSMIT_START': {
        const payload = event.payload as TransmitStartEventPayload;
        const fromNode = nodes.get(payload.fromNodeId)!;
        updateQueueOccupancy(fromNode, nowMs, -1);

        const link = links.get(payload.linkId)!;

        // If node went down while packet was queued, drop it.
        if (!fromNode.up) {
          recordDrop(payload.packetId, 'node_down', payload.fromNodeId, payload.isAck);
          logEvent(
            event,
            'PACKET_DROP',
            { reason: 'node_down', isAck: payload.isAck, attempt: payload.attempt },
            { packetId: payload.packetId, nodeId: payload.fromNodeId, linkId: payload.linkId },
          );
          break;
        }

        // If link went down while packet was queued, re-evaluate routing.
        if (!link.up) {
          enqueueForForwarding(nowMs, event, {
            packetId: payload.packetId,
            nodeId: payload.fromNodeId,
            originNodeId: payload.originNodeId,
            preferredDestinationId: payload.destinationNodeId,
            payloadBytes: payload.payloadBytes,
            qos: payload.qos,
            attempt: payload.attempt,
            isAck: payload.isAck,
            ackForPacketId: payload.ackForPacketId,
            generatedAtMs: payload.generatedAtMs,
          });
          break;
        }

        const txDelayMs = calculateTxDelayMs(payload.payloadBytes, link.bandwidthKbps);
        const propDelayMs = Math.round(link.latencyMs);
        const jitterMs =
          link.jitterMs > 0 ? Math.round(prng.next() * link.jitterMs) : 0;
        const totalLinkDelayMs = Math.max(1, txDelayMs + propDelayMs + jitterMs);
        const droppedInTransit = prng.chance(link.packetLoss);

        link.transmissionsStarted++;
        if (!payload.isAck) {
          totalTransmissionAttempts++;
          if (payload.fromNodeId !== payload.originNodeId) {
            fromNode.packetsForwarded++;
          }
        }

        logEvent(
          event,
          'TRANSMIT_START',
          {
            fromNodeId: payload.fromNodeId,
            toNodeId: payload.toNodeId,
            txDelayMs,
            propDelayMs,
            jitterMs,
            totalLinkDelayMs,
            attempt: payload.attempt,
            isAck: payload.isAck,
          },
          {
            packetId: payload.packetId,
            nodeId: payload.fromNodeId,
            linkId: payload.linkId,
          },
        );

        queue.push({
          timeMs: nowMs + totalLinkDelayMs,
          type: 'ARRIVE',
          payload: {
            packetId: payload.packetId,
            linkId: payload.linkId,
            fromNodeId: payload.fromNodeId,
            toNodeId: payload.toNodeId,
            originNodeId: payload.originNodeId,
            destinationNodeId: payload.destinationNodeId,
            payloadBytes: payload.payloadBytes,
            qos: payload.qos,
            attempt: payload.attempt,
            isAck: payload.isAck,
            ackForPacketId: payload.ackForPacketId,
            generatedAtMs: payload.generatedAtMs,
            droppedInTransit,
          },
        });
        break;
      }

      case 'ARRIVE': {
        const payload = event.payload as ArriveEventPayload;
        const link = links.get(payload.linkId)!;
        const targetNode = nodes.get(payload.toNodeId)!;

        if (!link.up) {
          link.packetsLost++;
          recordDrop(payload.packetId, 'link_down', payload.toNodeId, payload.isAck);
          logEvent(
            event,
            'PACKET_DROP',
            { reason: 'link_down', isAck: payload.isAck, attempt: payload.attempt },
            { packetId: payload.packetId, nodeId: payload.toNodeId, linkId: payload.linkId },
          );
          break;
        }

        if (payload.droppedInTransit) {
          link.packetsLost++;
          recordDrop(payload.packetId, 'packet_loss', payload.toNodeId, payload.isAck);
          logEvent(
            event,
            'PACKET_LOSS',
            {
              packetLoss: link.packetLoss,
              isAck: payload.isAck,
              attempt: payload.attempt,
            },
            { packetId: payload.packetId, nodeId: payload.toNodeId, linkId: payload.linkId },
          );
          break;
        }

        if (!targetNode.up) {
          recordDrop(payload.packetId, 'node_down', payload.toNodeId, payload.isAck);
          logEvent(
            event,
            'PACKET_DROP',
            { reason: 'node_down', isAck: payload.isAck, attempt: payload.attempt },
            { packetId: payload.packetId, nodeId: payload.toNodeId, linkId: payload.linkId },
          );
          break;
        }

        link.packetsDelivered++;
        link.bytesTransmitted += payload.payloadBytes;

        logEvent(
          event,
          'ARRIVE',
          {
            fromNodeId: payload.fromNodeId,
            toNodeId: payload.toNodeId,
            isAck: payload.isAck,
            attempt: payload.attempt,
          },
          { packetId: payload.packetId, nodeId: payload.toNodeId, linkId: payload.linkId },
        );

        // Handle ACK packet arrival.
        if (payload.isAck) {
          if (payload.toNodeId === payload.destinationNodeId && payload.ackForPacketId) {
            queue.push({
              timeMs: nowMs,
              type: 'ACK',
              payload: {
                packetId: payload.ackForPacketId,
                ackPacketId: payload.packetId,
                sourceNodeId: payload.destinationNodeId,
                destinationNodeId: payload.originNodeId,
                attempt: payload.attempt,
              },
            });
          } else {
            enqueueForForwarding(nowMs, event, {
              packetId: payload.packetId,
              nodeId: payload.toNodeId,
              originNodeId: payload.originNodeId,
              preferredDestinationId: payload.destinationNodeId,
              payloadBytes: payload.payloadBytes,
              qos: payload.qos,
              attempt: payload.attempt,
              isAck: true,
              ackForPacketId: payload.ackForPacketId,
              generatedAtMs: payload.generatedAtMs,
            });
          }
          break;
        }

        // Handle data packet arrival at a destination node.
        if (
          payload.toNodeId === payload.destinationNodeId ||
          DESTINATION_TYPES.has(targetNode.config.type)
        ) {
          const isDuplicate = deliveredUniqueIds.has(payload.packetId);
          if (isDuplicate) {
            duplicateArrivals++;
          } else {
            deliveredUniqueIds.add(payload.packetId);
            const latencyMs = nowMs - payload.generatedAtMs;
            deliveryLatencies.push(latencyMs);
            deliveredPayloadBytes += payload.payloadBytes;
            targetNode.packetsDelivered++;

            const rec = packetRecords.get(payload.packetId);
            if (rec) {
              rec.status = 'delivered';
              rec.deliveredAtMs = nowMs;
              rec.destinationNodeId = payload.toNodeId;
            }
          }

          logEvent(
            event,
            'DELIVERY_COMPLETE',
            {
              duplicate: isDuplicate,
              latencyMs: nowMs - payload.generatedAtMs,
              qos: payload.qos,
              attempt: payload.attempt,
            },
            { packetId: payload.packetId, nodeId: payload.toNodeId },
          );

          // For QoS 1, transmit an ACK back along the reverse directed path.
          if (payload.qos === 1) {
            const ackPacketId = `ack-${payload.packetId}-${ackCounter++}`;
            enqueueForForwarding(nowMs, event, {
              packetId: ackPacketId,
              nodeId: payload.toNodeId,
              originNodeId: payload.toNodeId,
              preferredDestinationId: payload.originNodeId,
              payloadBytes: ACK_PAYLOAD_BYTES,
              qos: 0,
              attempt: payload.attempt,
              isAck: true,
              ackForPacketId: payload.packetId,
              generatedAtMs: nowMs,
            });
          }
        } else {
          // Intermediate node: forward toward destination.
          enqueueForForwarding(nowMs, event, {
            packetId: payload.packetId,
            nodeId: payload.toNodeId,
            originNodeId: payload.originNodeId,
            preferredDestinationId: payload.destinationNodeId,
            payloadBytes: payload.payloadBytes,
            qos: payload.qos,
            attempt: payload.attempt,
            isAck: false,
            generatedAtMs: payload.generatedAtMs,
          });
        }
        break;
      }

      case 'ACK': {
        const payload = event.payload as AckEventPayload;
        const removed = unackedRegistry.delete(payload.packetId);
        const rec = packetRecords.get(payload.packetId);
        if (rec) {
          rec.acknowledged = true;
        }
        logEvent(
          event,
          'ACK_RECEIVED',
          {
            ackPacketId: payload.ackPacketId,
            attempt: payload.attempt,
            newlyAcknowledged: removed,
          },
          { packetId: payload.packetId, nodeId: payload.sourceNodeId },
        );
        break;
      }

      case 'RETRANSMIT': {
        const payload = event.payload as RetransmitEventPayload;
        const entry = unackedRegistry.get(payload.packetId);
        if (!entry) {
          // Already acknowledged or exhausted.
          break;
        }

        if (payload.attempt > maxRetries + 1) {
          unackedRegistry.delete(payload.packetId);
          const rec = packetRecords.get(payload.packetId);
          if (rec && rec.status !== 'delivered') {
            rec.status = 'failed_ack';
            rec.dropReason = 'ack_timeout_exhausted';
            totalPacketDrops++;
            dropsByReason.ack_timeout_exhausted++;
          }
          logEvent(
            event,
            'ACK_TIMEOUT_EXHAUSTED',
            { maxRetries },
            { packetId: payload.packetId, nodeId: payload.sourceNodeId },
          );
          break;
        }

        retransmissionCount++;
        entry.currentAttempt = payload.attempt;
        const rec = packetRecords.get(payload.packetId);
        if (rec) {
          rec.attempts = payload.attempt;
          if (rec.status !== 'delivered') {
            rec.status = 'in_flight';
            rec.dropReason = undefined;
          }
        }

        logEvent(
          event,
          'RETRANSMIT',
          { attempt: payload.attempt },
          { packetId: payload.packetId, nodeId: payload.sourceNodeId },
        );

        queue.push({
          timeMs: nowMs + ackTimeoutMs,
          type: 'RETRANSMIT',
          payload: {
            packetId: payload.packetId,
            sourceNodeId: payload.sourceNodeId,
            payloadBytes: payload.payloadBytes,
            attempt: payload.attempt + 1,
            generatedAtMs: payload.generatedAtMs,
          },
        });

        enqueueForForwarding(nowMs, event, {
          packetId: payload.packetId,
          nodeId: payload.sourceNodeId,
          originNodeId: payload.sourceNodeId,
          payloadBytes: payload.payloadBytes,
          qos: 1,
          attempt: payload.attempt,
          isAck: false,
          generatedAtMs: payload.generatedAtMs,
        });
        break;
      }

      case 'FAULT': {
        const payload = event.payload as FaultEventPayload;
        switch (payload.action) {
          case 'link_down': {
            const link = links.get(payload.targetId);
            if (link) {
              link.up = false;
            }
            break;
          }
          case 'link_up': {
            const link = links.get(payload.targetId);
            if (link) {
              link.up = true;
            }
            break;
          }
          case 'node_down': {
            const node = nodes.get(payload.targetId);
            if (node) {
              node.up = false;
            }
            break;
          }
          case 'node_up': {
            const node = nodes.get(payload.targetId);
            if (node) {
              node.up = true;
            }
            break;
          }
          case 'set_packet_loss': {
            const link = links.get(payload.targetId);
            if (link && payload.value !== undefined) {
              link.packetLoss = payload.value;
            }
            break;
          }
          case 'set_latency': {
            const link = links.get(payload.targetId);
            if (link && payload.value !== undefined) {
              link.latencyMs = payload.value;
            }
            break;
          }
          case 'set_bandwidth': {
            const link = links.get(payload.targetId);
            if (link && payload.value !== undefined) {
              link.bandwidthKbps = payload.value;
            }
            break;
          }
        }

        logEvent(
          event,
          'FAULT_ACTIVATED',
          {
            faultId: payload.faultId,
            action: payload.action,
            targetId: payload.targetId,
            value: payload.value,
          },
          {
            nodeId: payload.action.startsWith('node_') ? payload.targetId : undefined,
            linkId: payload.action.startsWith('node_') ? undefined : payload.targetId,
          },
        );
        break;
      }
    }
    return eventLog.slice(logStartIndex);
  };

  const buildResult = (effectiveTimeMs: number, finalise: boolean): SimulationResult => {
    const elapsedMs = finalise ? durationMs : Math.max(1, effectiveTimeMs);
    const nodeStats: Record<string, NodeStatistics> = {};
    let maxNodeUtilPercent = 0;
    let sumAverageNodeUtilPercent = 0;
    let nodeCount = 0;

    for (const [nodeId, node] of nodes.entries()) {
      if (finalise) {
        updateQueueOccupancy(node, durationMs, 0);
      }
      const extraIntegral =
        !finalise && effectiveTimeMs > node.lastQueueUpdateMs
          ? node.queuedCount * (effectiveTimeMs - node.lastQueueUpdateMs)
          : 0;
      const cap = node.config.queueCapacity;
      const avgOccupancy =
        elapsedMs > 0 ? (node.occupancyTimeIntegral + extraIntegral) / elapsedMs : 0;
      const maxUtil = (node.maxOccupancy / cap) * 100;
      const avgUtil = (avgOccupancy / cap) * 100;

      if (maxUtil > maxNodeUtilPercent) {
        maxNodeUtilPercent = maxUtil;
      }
      sumAverageNodeUtilPercent += avgUtil;
      nodeCount++;

      nodeStats[nodeId] = {
        nodeId,
        type: node.config.type,
        packetsGenerated: node.packetsGenerated,
        packetsForwarded: node.packetsForwarded,
        packetsDelivered: node.packetsDelivered,
        packetsDropped: node.packetsDropped,
        packetsFiltered: node.packetsFiltered,
        currentQueueOccupancy: node.queuedCount,
        maxQueueOccupancy: node.maxOccupancy,
        averageQueueOccupancy: avgOccupancy,
        queueCapacity: cap,
        maxQueueUtilisationPercent: maxUtil,
        averageQueueUtilisationPercent: avgUtil,
      };
    }

    const linkStats: Record<string, LinkStatistics> = {};
    for (const [linkId, link] of links.entries()) {
      linkStats[linkId] = {
        linkId,
        source: link.config.source,
        target: link.config.target,
        medium: link.config.medium,
        transmissionsStarted: link.transmissionsStarted,
        packetsDelivered: link.packetsDelivered,
        packetsLost: link.packetsLost,
        bytesTransmitted: link.bytesTransmitted,
      };
    }

    const totalDeliveredUniquePackets = deliveredUniqueIds.size;
    const pdrPercent =
      totalGeneratedPackets > 0
        ? (totalDeliveredUniquePackets / totalGeneratedPackets) * 100
        : 0;
    const averageLatencyMs =
      totalDeliveredUniquePackets > 0
        ? deliveryLatencies.reduce((acc, v) => acc + v, 0) / totalDeliveredUniquePackets
        : 0;
    const p95LatencyMs = computeP95NearestRank(deliveryLatencies);
    const throughputKbps =
      elapsedMs > 0 ? (deliveredPayloadBytes * 8) / elapsedMs : 0;

    return {
      scenarioName: scenario.name,
      seed: scenario.seed,
      durationMs,
      metrics: {
        pdrPercent,
        averageLatencyMs,
        p95LatencyMs,
        throughputKbps,
        totalGeneratedPackets,
        totalDeliveredUniquePackets,
        totalTransmissionAttempts,
        totalPacketDrops,
        dropsByReason: { ...dropsByReason },
        retransmissionCount,
        duplicateArrivals,
        filteredPackets,
        queueUtilisation: {
          maxPercent: maxNodeUtilPercent,
          averagePercent: nodeCount > 0 ? sumAverageNodeUtilPercent / nodeCount : 0,
        },
      },
      packets: [...packetRecords.values()],
      nodeStats,
      linkStats,
      eventLog: [...eventLog],
    };
  };

  return {
    scenario,
    durationMs,
    getVirtualTimeMs: () => virtualTimeMs,
    isFinished,
    peekNextTimeMs: () => {
      const next = queue.peek();
      return next && next.timeMs <= durationMs ? next.timeMs : undefined;
    },
    step: (): SimulationStepResult => {
      if (isFinished()) {
        virtualTimeMs = durationMs;
        return {
          processed: false,
          finished: true,
          virtualTimeMs,
          emittedEvents: [],
        };
      }
      const event = queue.pop()!;
      const emittedEvents = processEvent(event);
      const finished = isFinished();
      if (finished) {
        virtualTimeMs = durationMs;
      }
      return {
        processed: true,
        finished,
        virtualTimeMs,
        emittedEvents,
      };
    },
    injectLiveFault: (fault: LiveFaultInput): EventLogEntry[] => {
      const isNodeFault = fault.action === 'node_down' || fault.action === 'node_up';
      if (isNodeFault && !nodes.has(fault.targetId)) {
        throw new Error(`Cannot inject fault: unknown node "${fault.targetId}".`);
      }
      if (!isNodeFault && !links.has(fault.targetId)) {
        throw new Error(`Cannot inject fault: unknown link "${fault.targetId}".`);
      }
      const faultEvent = queue.push({
        timeMs: virtualTimeMs,
        type: 'FAULT',
        payload: {
          faultId: fault.id,
          targetId: fault.targetId,
          action: fault.action,
          value: fault.value,
        },
      });
      // Remove and process immediately if it is at the front of the queue at virtualTimeMs.
      if (queue.peek()?.seq === faultEvent.seq) {
        return processEvent(queue.pop()!);
      }
      return [];
    },
    getLiveNodeStates: () => {
      const out: Record<string, LiveNodeState> = {};
      for (const [id, node] of nodes.entries()) {
        out[id] = {
          nodeId: id,
          up: node.up,
          queuedCount: node.queuedCount,
          queueCapacity: node.config.queueCapacity,
        };
      }
      return out;
    },
    getLiveLinkStates: () => {
      const out: Record<string, LiveLinkState> = {};
      for (const [id, link] of links.entries()) {
        out[id] = {
          linkId: id,
          up: link.up,
          latencyMs: link.latencyMs,
          packetLoss: link.packetLoss,
          bandwidthKbps: link.bandwidthKbps,
        };
      }
      return out;
    },
    getSnapshot: () => buildResult(virtualTimeMs, false),
    getResult: () => buildResult(durationMs, true),
  };
}

/**
 * Executes a deterministic discrete-event simulation for the given AutoLab scenario.
 *
 * Simulation assumptions:
 * - All simulation timestamps are integer milliseconds.
 * - Links are directional; ACKs require a valid directed reverse path.
 * - In-flight packets whose target node or link goes down before arrival are dropped on arrival.
 * - QoS 2 is explicitly rejected in Phase 1.
 */
export function runSimulation(
  scenarioInput: ScenarioInput | Scenario,
  options: SimulationOptions = {},
): SimulationResult {
  const session = createSimulationSession(scenarioInput, options);
  while (!session.isFinished()) {
    session.step();
  }
  return session.getResult();
}
