import { describe, expect, it } from 'vitest';
import { EventQueue, createPRNG } from './des';
import { runSimulation } from './engine';
import {
  scenarioA_CongestedWifiGateway,
  scenarioB_MultiHopFailover,
} from './examples';
import { ScenarioSchema, type Scenario } from './schema';
import { validateScenarioTopology } from './validator';

function makeMinimalScenario(overrides: Partial<Scenario> = {}): Scenario {
  return {
    name: 'Minimal Test Scenario',
    description: 'Baseline two-node sensor-to-broker scenario.',
    durationSec: 10,
    seed: 12345,
    nodes: [
      {
        id: 'sensor-1',
        label: 'Sensor 1',
        type: 'iot_sensor',
        publishIntervalMs: 1000,
        payloadBytes: 128,
        qos: 0,
        queueCapacity: 50,
        edgeFilterRatio: 0,
        position: { x: 0, y: 0 },
      },
      {
        id: 'broker-1',
        label: 'Broker 1',
        type: 'mqtt_broker',
        payloadBytes: 128,
        qos: 0,
        queueCapacity: 50,
        edgeFilterRatio: 0,
        position: { x: 200, y: 0 },
      },
    ],
    links: [
      {
        id: 'link-s1-b1',
        source: 'sensor-1',
        target: 'broker-1',
        medium: 'ethernet',
        latencyMs: 20,
        jitterMs: 0,
        packetLoss: 0,
        bandwidthKbps: 1000,
        up: true,
      },
    ],
    faults: [],
    ...overrides,
  };
}

describe('AutoLab Deterministic Simulation Core', () => {
  it('Test 1: produces identical results for identical scenario and seed', () => {
    const run1 = runSimulation(scenarioA_CongestedWifiGateway);
    const run2 = runSimulation(scenarioA_CongestedWifiGateway);

    expect(run1.metrics.pdrPercent).toBe(run2.metrics.pdrPercent);
    expect(run1.metrics.totalGeneratedPackets).toBe(run2.metrics.totalGeneratedPackets);
    expect(run1.metrics.dropsByReason).toEqual(run2.metrics.dropsByReason);
    expect(run1.packets).toEqual(run2.packets);
    expect(run1.eventLog).toEqual(run2.eventLog);
    expect(run1.nodeStats).toEqual(run2.nodeStats);
    expect(run1.linkStats).toEqual(run2.linkStats);
  });

  it('Test 2: varies stochastic outcomes across different seeds', () => {
    const base = makeMinimalScenario({
      durationSec: 20,
      nodes: [
        {
          id: 'sensor-1',
          label: 'Sensor 1',
          type: 'iot_sensor',
          publishIntervalMs: 200,
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 50,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
        {
          id: 'broker-1',
          label: 'Broker 1',
          type: 'mqtt_broker',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 50,
          edgeFilterRatio: 0,
          position: { x: 200, y: 0 },
        },
      ],
      links: [
        {
          id: 'link-s1-b1',
          source: 'sensor-1',
          target: 'broker-1',
          medium: 'wifi',
          latencyMs: 20,
          jitterMs: 15,
          packetLoss: 0.35,
          bandwidthKbps: 1000,
          up: true,
        },
      ],
    });

    const runSeedA = runSimulation({ ...base, seed: 101 });
    const runSeedB = runSimulation({ ...base, seed: 999 });

    expect(runSeedA.metrics.totalGeneratedPackets).toBe(
      runSeedB.metrics.totalGeneratedPackets,
    );

    const outcomeDiffers =
      runSeedA.metrics.totalDeliveredUniquePackets !==
        runSeedB.metrics.totalDeliveredUniquePackets ||
      runSeedA.metrics.averageLatencyMs !== runSeedB.metrics.averageLatencyMs;
    expect(outcomeDiffers).toBe(true);
  });

  it('Test 3: reduces packet delivery when a link failure fault is injected', () => {
    const baseline = makeMinimalScenario({ durationSec: 10 });
    const withFault = makeMinimalScenario({
      durationSec: 10,
      faults: [
        {
          id: 'fault-down',
          atTimeMs: 4000,
          targetId: 'link-s1-b1',
          action: 'link_down',
        },
      ],
    });

    const baselineRes = runSimulation(baseline);
    const faultRes = runSimulation(withFault);

    expect(baselineRes.metrics.pdrPercent).toBe(100);
    expect(faultRes.metrics.pdrPercent).toBeLessThan(baselineRes.metrics.pdrPercent);
    expect(faultRes.metrics.dropsByReason.no_route).toBeGreaterThan(0);
  });

  it('Test 4: resumes packet delivery after link recovery fault', () => {
    const scenario = makeMinimalScenario({
      durationSec: 10,
      faults: [
        {
          id: 'fault-down',
          atTimeMs: 2500,
          targetId: 'link-s1-b1',
          action: 'link_down',
        },
        {
          id: 'fault-up',
          atTimeMs: 6500,
          targetId: 'link-s1-b1',
          action: 'link_up',
        },
      ],
    });

    const res = runSimulation(scenario);

    // Packets at t=0, 1000, 2000 deliver before fault; 3000..6000 fail; 7000..9000 recover.
    const deliveredAfterRecovery = res.packets.filter(
      (p) => p.generatedAtMs >= 7000 && p.status === 'delivered',
    );
    const droppedDuringOutage = res.packets.filter(
      (p) => p.generatedAtMs >= 3000 && p.generatedAtMs <= 6000 && p.status === 'dropped',
    );

    expect(droppedDuringOutage.length).toBe(4);
    expect(deliveredAfterRecovery.length).toBe(3);
  });

  it('Test 5: enforces tail-drop queue overflow under bandwidth congestion', () => {
    // 1000 bytes at 80 kbps -> txDelay = 100 ms per packet.
    // Publishing every 10 ms fills queueCapacity = 3 rapidly and causes tail-drops.
    const congested = makeMinimalScenario({
      durationSec: 2,
      nodes: [
        {
          id: 'sensor-1',
          label: 'Fast Sensor',
          type: 'iot_sensor',
          publishIntervalMs: 10,
          payloadBytes: 1000,
          qos: 0,
          queueCapacity: 3,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
        {
          id: 'broker-1',
          label: 'Broker 1',
          type: 'mqtt_broker',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 50,
          edgeFilterRatio: 0,
          position: { x: 200, y: 0 },
        },
      ],
      links: [
        {
          id: 'link-slow',
          source: 'sensor-1',
          target: 'broker-1',
          medium: 'wan',
          latencyMs: 10,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 80,
          up: true,
        },
      ],
    });

    const res = runSimulation(congested);
    expect(res.metrics.dropsByReason.queue_overflow).toBeGreaterThan(0);
    expect(res.nodeStats['sensor-1'].maxQueueOccupancy).toBe(3);
    expect(res.nodeStats['sensor-1'].maxQueueUtilisationPercent).toBe(100);
    expect(res.metrics.totalPacketDrops).toBe(res.metrics.dropsByReason.queue_overflow);
  });

  it('Test 6: applies edge filtering on gateways and records filtered packets separately', () => {
    const buildGatewayScenario = (filterRatio: number): Scenario => ({
      name: 'Edge Filter Test',
      description: 'Sensor -> Gateway -> Broker',
      durationSec: 20,
      seed: 77,
      nodes: [
        {
          id: 'sensor-1',
          label: 'Sensor 1',
          type: 'iot_sensor',
          publishIntervalMs: 100,
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 50,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
        {
          id: 'gw-1',
          label: 'Gateway 1',
          type: 'edge_gateway',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 50,
          edgeFilterRatio: filterRatio,
          position: { x: 100, y: 0 },
        },
        {
          id: 'broker-1',
          label: 'Broker 1',
          type: 'mqtt_broker',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 50,
          edgeFilterRatio: 0,
          position: { x: 200, y: 0 },
        },
      ],
      links: [
        {
          id: 'link-s-gw',
          source: 'sensor-1',
          target: 'gw-1',
          medium: 'wifi',
          latencyMs: 10,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
        {
          id: 'link-gw-b',
          source: 'gw-1',
          target: 'broker-1',
          medium: 'ethernet',
          latencyMs: 10,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
      ],
      faults: [],
    });

    const unfiltered = runSimulation(buildGatewayScenario(0));
    const filtered = runSimulation(buildGatewayScenario(0.3));

    expect(unfiltered.metrics.filteredPackets).toBe(0);
    expect(unfiltered.metrics.totalDeliveredUniquePackets).toBe(200);

    expect(filtered.metrics.filteredPackets).toBeGreaterThan(35);
    expect(filtered.metrics.filteredPackets).toBeLessThan(85);
    expect(
      filtered.metrics.totalDeliveredUniquePackets + filtered.metrics.filteredPackets,
    ).toBe(filtered.metrics.totalGeneratedPackets);
    expect(filtered.nodeStats['gw-1'].packetsFiltered).toBe(
      filtered.metrics.filteredPackets,
    );
  });

  it('Test 7: handles QoS 1 ACK loss, timeout scheduling, retransmission, and acknowledgement', () => {
    // Reverse ACK link starts with 100% loss, then recovers at 1500 ms so the retransmitted packet is ACKed.
    const qos1Scenario: Scenario = {
      name: 'QoS 1 Retransmission Test',
      description: 'Tests QoS 1 retransmission when initial ACK is lost.',
      durationSec: 5,
      seed: 55,
      nodes: [
        {
          id: 'sensor-1',
          label: 'QoS 1 Sensor',
          type: 'iot_sensor',
          publishIntervalMs: 10000, // Single publication at t=0
          payloadBytes: 128,
          qos: 1,
          queueCapacity: 20,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
        {
          id: 'broker-1',
          label: 'Broker',
          type: 'mqtt_broker',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 20,
          edgeFilterRatio: 0,
          position: { x: 200, y: 0 },
        },
      ],
      links: [
        {
          id: 'link-up',
          source: 'sensor-1',
          target: 'broker-1',
          medium: 'wifi',
          latencyMs: 20,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
        {
          id: 'link-ack',
          source: 'broker-1',
          target: 'sensor-1',
          medium: 'wifi',
          latencyMs: 20,
          jitterMs: 0,
          packetLoss: 1,
          bandwidthKbps: 1000,
          up: true,
        },
      ],
      faults: [
        {
          id: 'fix-ack-link',
          atTimeMs: 900,
          targetId: 'link-ack',
          action: 'set_packet_loss',
          value: 0,
        },
      ],
    };

    const res = runSimulation(qos1Scenario, { ackTimeoutMs: 1000, maxRetries: 3 });

    expect(res.metrics.totalGeneratedPackets).toBe(1);
    expect(res.metrics.totalDeliveredUniquePackets).toBe(1);
    expect(res.metrics.retransmissionCount).toBe(1);
    expect(res.metrics.duplicateArrivals).toBe(1);
    expect(res.packets[0].acknowledged).toBe(true);
    expect(res.packets[0].attempts).toBe(2);
  });

  it('Test 8: detects disconnected nodes, invalid links, self-loops, and unreachable destinations', () => {
    const invalidScenario: Scenario = {
      name: 'Invalid Topology',
      description: 'Contains multiple topology errors.',
      durationSec: 10,
      seed: 1,
      nodes: [
        {
          id: 'sensor-disconnected',
          label: 'Disconnected Sensor',
          type: 'iot_sensor',
          publishIntervalMs: 1000,
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 10,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
        {
          id: 'sensor-selfloop',
          label: 'Self-loop Sensor',
          type: 'iot_sensor',
          publishIntervalMs: 1000,
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 10,
          edgeFilterRatio: 0,
          position: { x: 50, y: 0 },
        },
        {
          id: 'broker-1',
          label: 'Unreachable Broker',
          type: 'mqtt_broker',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 10,
          edgeFilterRatio: 0,
          position: { x: 200, y: 0 },
        },
      ],
      links: [
        {
          id: 'self-loop',
          source: 'sensor-selfloop',
          target: 'sensor-selfloop',
          medium: 'wifi',
          latencyMs: 10,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
        {
          id: 'broken-link',
          source: 'sensor-selfloop',
          target: 'missing-node',
          medium: 'wifi',
          latencyMs: 10,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
      ],
      faults: [],
    };

    const validation = validateScenarioTopology(invalidScenario);
    const codes = new Set(validation.errors.map((e) => e.code));

    expect(validation.valid).toBe(false);
    expect(codes.has('DISCONNECTED_NODE')).toBe(true);
    expect(codes.has('SELF_LOOP_LINK')).toBe(true);
    expect(codes.has('MISSING_LINK_TARGET')).toBe(true);
    expect(codes.has('SENSOR_UNREACHABLE_DESTINATION')).toBe(true);
    expect(() => runSimulation(invalidScenario)).toThrow(/Invalid scenario topology/);
  });

  it('Test 9: processes equal-timestamp events in deterministic sequence order', () => {
    const queue = new EventQueue();
    queue.push({
      timeMs: 500,
      type: 'FAULT',
      payload: { faultId: 'f1', targetId: 'l1', action: 'link_down' },
    });
    queue.push({
      timeMs: 500,
      type: 'FAULT',
      payload: { faultId: 'f2', targetId: 'l1', action: 'link_up' },
    });
    queue.push({
      timeMs: 100,
      type: 'FAULT',
      payload: { faultId: 'f0', targetId: 'l1', action: 'link_down' },
    });

    const e1 = queue.pop()!;
    const e2 = queue.pop()!;
    const e3 = queue.pop()!;

    expect(e1.timeMs).toBe(100);
    expect(e2.timeMs).toBe(500);
    expect(e3.timeMs).toBe(500);
    expect(e2.seq).toBeLessThan(e3.seq);
    expect((e2.payload as { faultId: string }).faultId).toBe('f1');
    expect((e3.payload as { faultId: string }).faultId).toBe('f2');

    // Also verify PRNG independence across instances.
    const prngA = createPRNG(42);
    const prngB = createPRNG(42);
    expect([prngA.next(), prngA.next()]).toEqual([prngB.next(), prngB.next()]);
  });

  it('Test 10: does not process events beyond the configured simulation duration', () => {
    const scenario = makeMinimalScenario({
      durationSec: 2, // 2000 ms
      faults: [
        {
          id: 'late-fault',
          atTimeMs: 2500,
          targetId: 'link-s1-b1',
          action: 'link_down',
        },
      ],
    });

    const res = runSimulation(scenario);
    const maxLoggedTime = res.eventLog.reduce(
      (max, entry) => Math.max(max, entry.timeMs),
      0,
    );

    expect(maxLoggedTime).toBeLessThanOrEqual(2000);
    expect(
      res.eventLog.some((e) => e.eventType === 'FAULT_ACTIVATED'),
    ).toBe(false);
  });

  it('Test 11: selects deterministic shortest multi-hop route and forwards through gateways', () => {
    const multiHop: Scenario = {
      name: 'Multi-Hop Routing Test',
      description: 'Verifies shortest-latency path selection across two gateways.',
      durationSec: 5,
      seed: 10,
      nodes: [
        {
          id: 'sensor-1',
          label: 'Sensor 1',
          type: 'iot_sensor',
          publishIntervalMs: 1000,
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 20,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
        {
          id: 'gw-fast',
          label: 'Fast Gateway',
          type: 'edge_gateway',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 20,
          edgeFilterRatio: 0,
          position: { x: 100, y: 0 },
        },
        {
          id: 'gw-slow',
          label: 'Slow Gateway',
          type: 'edge_gateway',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 20,
          edgeFilterRatio: 0,
          position: { x: 100, y: 100 },
        },
        {
          id: 'cloud-1',
          label: 'Cloud Server',
          type: 'cloud_server',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 20,
          edgeFilterRatio: 0,
          position: { x: 200, y: 0 },
        },
      ],
      links: [
        {
          id: 's-fast',
          source: 'sensor-1',
          target: 'gw-fast',
          medium: 'ethernet',
          latencyMs: 5,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
        {
          id: 'fast-cloud',
          source: 'gw-fast',
          target: 'cloud-1',
          medium: 'ethernet',
          latencyMs: 10,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
        {
          id: 's-slow',
          source: 'sensor-1',
          target: 'gw-slow',
          medium: 'wan',
          latencyMs: 50,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
        {
          id: 'slow-cloud',
          source: 'gw-slow',
          target: 'cloud-1',
          medium: 'wan',
          latencyMs: 50,
          jitterMs: 0,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
      ],
      faults: [],
    };

    const res = runSimulation(multiHop);

    expect(res.metrics.pdrPercent).toBe(100);
    expect(res.nodeStats['gw-fast'].packetsForwarded).toBe(5);
    expect(res.nodeStats['gw-slow'].packetsForwarded).toBe(0);
    expect(res.nodeStats['cloud-1'].packetsDelivered).toBe(5);
  });

  it('Test 12: explicitly rejects unsupported MQTT QoS 2 scenarios', () => {
    const qos2Scenario = makeMinimalScenario({
      nodes: [
        {
          id: 'sensor-qos2',
          label: 'QoS 2 Sensor',
          type: 'iot_sensor',
          publishIntervalMs: 1000,
          payloadBytes: 128,
          qos: 2,
          queueCapacity: 20,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
        {
          id: 'broker-1',
          label: 'Broker 1',
          type: 'mqtt_broker',
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 20,
          edgeFilterRatio: 0,
          position: { x: 200, y: 0 },
        },
      ],
    });

    // Schema accepts QoS 2, but validator and engine explicitly reject it.
    expect(() => ScenarioSchema.parse(qos2Scenario)).not.toThrow();

    const validation = validateScenarioTopology(qos2Scenario);
    expect(validation.valid).toBe(false);
    expect(validation.errors.some((e) => e.code === 'UNSUPPORTED_QOS_2')).toBe(true);
    expect(() => runSimulation(qos2Scenario)).toThrow(/QoS 2/);
  });

  it('executes both reference example scenarios with expected network behaviour', () => {
    const resA = runSimulation(scenarioA_CongestedWifiGateway);
    expect(resA.metrics.totalGeneratedPackets).toBeGreaterThan(0);
    expect(resA.metrics.totalPacketDrops).toBeGreaterThan(0);
    expect(resA.metrics.pdrPercent).toBeLessThan(100);
    expect(resA.metrics.queueUtilisation.maxPercent).toBeGreaterThan(0);
    expect(resA.metrics.retransmissionCount).toBeGreaterThan(0);

    const resB = runSimulation(scenarioB_MultiHopFailover);
    expect(resB.metrics.totalGeneratedPackets).toBeGreaterThan(0);
    expect(resB.metrics.filteredPackets).toBeGreaterThan(0);
    expect(resB.metrics.pdrPercent).toBeGreaterThan(50);
    expect(
      resB.eventLog.filter((e) => e.eventType === 'FAULT_ACTIVATED').length,
    ).toBe(2);
  });
});

