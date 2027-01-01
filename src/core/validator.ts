import type { NetworkLink, NetworkNode, Scenario } from './schema';

export type ValidationSeverity = 'error' | 'warning';

export interface TopologyIssue {
  severity: ValidationSeverity;
  code: string;
  message: string;
  nodeIds?: string[];
  linkIds?: string[];
  faultIds?: string[];
}

export interface TopologyValidationResult {
  valid: boolean;
  errors: TopologyIssue[];
  warnings: TopologyIssue[];
}

const DESTINATION_NODE_TYPES = new Set<NetworkNode['type']>([
  'mqtt_broker',
  'cloud_server',
]);

const LINK_FAULT_ACTIONS = new Set([
  'link_down',
  'link_up',
  'set_packet_loss',
  'set_latency',
  'set_bandwidth',
]);

const NODE_FAULT_ACTIONS = new Set(['node_down', 'node_up']);

/**
 * Performs directed breadth-first search from `startId` over the provided adjacency map
 * and returns the set of all reachable node identifiers (including `startId`).
 */
function findReachableNodes(
  startId: string,
  adjacency: ReadonlyMap<string, readonly string[]>,
): Set<string> {
  const visited = new Set<string>([startId]);
  const queue: string[] = [startId];
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++];
    const neighbours = adjacency.get(current);
    if (!neighbours) {
      continue;
    }
    for (const nextId of neighbours) {
      if (!visited.has(nextId)) {
        visited.add(nextId);
        queue.push(nextId);
      }
    }
  }

  return visited;
}

/**
 * Validates the structural and semantic integrity of a scenario's directed network topology.
 * Distinguishes fatal errors (preventing simulation execution) from non-fatal warnings.
 */
export function validateScenarioTopology(
  scenario: Scenario,
): TopologyValidationResult {
  const errors: TopologyIssue[] = [];
  const warnings: TopologyIssue[] = [];

  const pushIssue = (issue: TopologyIssue): void => {
    if (issue.severity === 'error') {
      errors.push(issue);
    } else {
      warnings.push(issue);
    }
  };

  if (scenario.nodes.length === 0) {
    pushIssue({
      severity: 'error',
      code: 'EMPTY_TOPOLOGY',
      message: 'Scenario must contain at least one network node.',
    });
    return { valid: false, errors, warnings };
  }

  // 1. Unique node identifiers and node-type behavioural consistency.
  const nodeMap = new Map<string, NetworkNode>();
  for (const node of scenario.nodes) {
    if (nodeMap.has(node.id)) {
      pushIssue({
        severity: 'error',
        code: 'DUPLICATE_NODE_ID',
        message: `Duplicate node identifier "${node.id}".`,
        nodeIds: [node.id],
      });
    } else {
      nodeMap.set(node.id, node);
    }

    if (node.type !== 'iot_sensor' && node.publishIntervalMs !== undefined) {
      pushIssue({
        severity: 'error',
        code: 'INVALID_PUBLISHER_NODE',
        message: `Node "${node.id}" (${node.type}) cannot configure publishIntervalMs; only iot_sensor nodes may publish.`,
        nodeIds: [node.id],
      });
    }

    if (node.type !== 'edge_gateway' && node.edgeFilterRatio > 0) {
      pushIssue({
        severity: 'error',
        code: 'INVALID_FILTER_NODE',
        message: `Node "${node.id}" (${node.type}) cannot configure edgeFilterRatio; only edge_gateway nodes may filter traffic.`,
        nodeIds: [node.id],
      });
    }

    if (node.qos === 2) {
      pushIssue({
        severity: 'error',
        code: 'UNSUPPORTED_QOS_2',
        message: `Node "${node.id}" requests MQTT QoS 2, which is not supported in Phase 1. Use QoS 0 or QoS 1.`,
        nodeIds: [node.id],
      });
    }

    if (node.type === 'iot_sensor' && node.publishIntervalMs === undefined) {
      pushIssue({
        severity: 'warning',
        code: 'SENSOR_WITHOUT_PUBLISH_INTERVAL',
        message: `Sensor node "${node.id}" has no publishIntervalMs configured and will not generate periodic publications.`,
        nodeIds: [node.id],
      });
    }
  }

  // 2. Unique link identifiers, valid endpoints, and self-loop checks.
  const linkMap = new Map<string, NetworkLink>();
  const structuralAdj = new Map<string, string[]>();
  const activeAdj = new Map<string, string[]>();
  const incomingCount = new Map<string, number>();
  const outgoingCount = new Map<string, number>();

  for (const node of scenario.nodes) {
    structuralAdj.set(node.id, []);
    activeAdj.set(node.id, []);
    incomingCount.set(node.id, 0);
    outgoingCount.set(node.id, 0);
  }

  for (const link of scenario.links) {
    if (linkMap.has(link.id)) {
      pushIssue({
        severity: 'error',
        code: 'DUPLICATE_LINK_ID',
        message: `Duplicate link identifier "${link.id}".`,
        linkIds: [link.id],
      });
    } else {
      linkMap.set(link.id, link);
    }

    const hasSource = nodeMap.has(link.source);
    const hasTarget = nodeMap.has(link.target);

    if (!hasSource) {
      pushIssue({
        severity: 'error',
        code: 'MISSING_LINK_SOURCE',
        message: `Link "${link.id}" references unknown source node "${link.source}".`,
        linkIds: [link.id],
        nodeIds: [link.source],
      });
    }

    if (!hasTarget) {
      pushIssue({
        severity: 'error',
        code: 'MISSING_LINK_TARGET',
        message: `Link "${link.id}" references unknown target node "${link.target}".`,
        linkIds: [link.id],
        nodeIds: [link.target],
      });
    }

    if (link.source === link.target) {
      pushIssue({
        severity: 'error',
        code: 'SELF_LOOP_LINK',
        message: `Link "${link.id}" forms a self-loop on node "${link.source}".`,
        linkIds: [link.id],
        nodeIds: [link.source],
      });
    }

    if (hasSource && hasTarget && link.source !== link.target) {
      structuralAdj.get(link.source)?.push(link.target);
      if (link.up) {
        activeAdj.get(link.source)?.push(link.target);
      }
      outgoingCount.set(link.source, (outgoingCount.get(link.source) ?? 0) + 1);
      incomingCount.set(link.target, (incomingCount.get(link.target) ?? 0) + 1);
    }
  }

  // 3. Identify destination nodes (MQTT brokers / cloud servers).
  const destinationIds = scenario.nodes
    .filter((n) => DESTINATION_NODE_TYPES.has(n.type))
    .map((n) => n.id);

  if (destinationIds.length === 0) {
    pushIssue({
      severity: 'error',
      code: 'NO_DESTINATION_NODE',
      message: 'Scenario must include at least one mqtt_broker or cloud_server destination node.',
    });
  }

  // 4. Disconnected nodes, sensor reachability, and gateway forwarding connectivity.
  const sensors = scenario.nodes.filter((n) => n.type === 'iot_sensor');
  if (sensors.length === 0) {
    pushIssue({
      severity: 'warning',
      code: 'NO_SENSOR_NODES',
      message: 'Scenario contains no iot_sensor nodes; no periodic traffic will be generated.',
    });
  }

  for (const node of scenario.nodes) {
    const inDeg = incomingCount.get(node.id) ?? 0;
    const outDeg = outgoingCount.get(node.id) ?? 0;

    if (inDeg === 0 && outDeg === 0) {
      pushIssue({
        severity: node.type === 'iot_sensor' ? 'error' : 'warning',
        code: 'DISCONNECTED_NODE',
        message: `Node "${node.id}" (${node.type}) has no connected links.`,
        nodeIds: [node.id],
      });
    }

    if (node.type === 'iot_sensor' && destinationIds.length > 0) {
      const reachableStructural = findReachableNodes(node.id, structuralAdj);
      const reachesAnyDestination = destinationIds.some((destId) =>
        reachableStructural.has(destId),
      );

      if (!reachesAnyDestination) {
        pushIssue({
          severity: 'error',
          code: 'SENSOR_UNREACHABLE_DESTINATION',
          message: `Sensor "${node.id}" has no directed path to any mqtt_broker or cloud_server.`,
          nodeIds: [node.id],
        });
      } else {
        const reachableActive = findReachableNodes(node.id, activeAdj);
        const reachesActiveDestination = destinationIds.some((destId) =>
          reachableActive.has(destId),
        );
        if (!reachesActiveDestination) {
          pushIssue({
            severity: 'warning',
            code: 'SENSOR_INITIALLY_UNREACHABLE',
            message: `Sensor "${node.id}" has no initially active path to a destination (all paths contain links starting down).`,
            nodeIds: [node.id],
          });
        }
      }
    }

    if (node.type === 'edge_gateway') {
      if (inDeg === 0) {
        pushIssue({
          severity: 'warning',
          code: 'GATEWAY_NO_INCOMING_LINKS',
          message: `Edge gateway "${node.id}" has no incoming links.`,
          nodeIds: [node.id],
        });
      }
      if (destinationIds.length > 0) {
        const reachableFromGw = findReachableNodes(node.id, structuralAdj);
        const reachesDest = destinationIds.some((destId) =>
          reachableFromGw.has(destId),
        );
        if (!reachesDest) {
          pushIssue({
            severity: 'warning',
            code: 'GATEWAY_NO_DOWNSTREAM_PATH',
            message: `Edge gateway "${node.id}" has no directed forwarding path to any mqtt_broker or cloud_server.`,
            nodeIds: [node.id],
          });
        }
      }
    }
  }

  // 5. Fault target and timing validation.
  const faultIds = new Set<string>();
  const durationMs = Math.round(scenario.durationSec * 1000);

  for (const fault of scenario.faults) {
    if (faultIds.has(fault.id)) {
      pushIssue({
        severity: 'error',
        code: 'DUPLICATE_FAULT_ID',
        message: `Duplicate fault identifier "${fault.id}".`,
        faultIds: [fault.id],
      });
    } else {
      faultIds.add(fault.id);
    }

    if (LINK_FAULT_ACTIONS.has(fault.action)) {
      if (!linkMap.has(fault.targetId)) {
        pushIssue({
          severity: 'error',
          code: 'INVALID_FAULT_TARGET',
          message: `Fault "${fault.id}" (${fault.action}) references unknown link "${fault.targetId}".`,
          faultIds: [fault.id],
          linkIds: [fault.targetId],
        });
      }
    } else if (NODE_FAULT_ACTIONS.has(fault.action)) {
      if (!nodeMap.has(fault.targetId)) {
        pushIssue({
          severity: 'error',
          code: 'INVALID_FAULT_TARGET',
          message: `Fault "${fault.id}" (${fault.action}) references unknown node "${fault.targetId}".`,
          faultIds: [fault.id],
          nodeIds: [fault.targetId],
        });
      }
    }

    if (fault.atTimeMs > durationMs) {
      pushIssue({
        severity: 'warning',
        code: 'FAULT_AFTER_SIMULATION_END',
        message: `Fault "${fault.id}" is scheduled at ${fault.atTimeMs} ms, after simulation duration (${durationMs} ms), and will not execute.`,
        faultIds: [fault.id],
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

