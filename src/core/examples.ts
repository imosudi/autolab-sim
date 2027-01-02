import type { NetworkLink, NetworkNode, Scenario } from './schema';

/**
 * Scenario A: 6 ESP32 Nodes + Congested Wi-Fi Gateway
 *
 * Models six IoT sensor nodes publishing mixed-interval telemetry (both QoS 0 and QoS 1)
 * over Wi-Fi to a single edge gateway connected to an MQTT broker via a bandwidth-constrained,
 * lossy backhaul link. Designed to demonstrate queue congestion, tail-drops, and QoS 1
 * retransmissions under realistic bottleneck conditions.
 */
export const scenarioA_CongestedWifiGateway: Scenario = {
  name: 'Scenario A: 6 ESP32 Nodes + Congested Wi-Fi Gateway',
  description:
    'Six ESP32 sensor nodes transmitting mixed-interval telemetry through a congested Wi-Fi gateway with constrained backhaul bandwidth and elevated packet loss.',
  durationSec: 30,
  seed: 202701,
  nodes: [
    {
      id: 'esp32-01',
      label: 'ESP32 Vibration Sensor 01',
      type: 'iot_sensor',
      publishIntervalMs: 100,
      payloadBytes: 512,
      qos: 1,
      queueCapacity: 30,
      edgeFilterRatio: 0,
      position: { x: 80, y: 60 },
    },
    {
      id: 'esp32-02',
      label: 'ESP32 Vibration Sensor 02',
      type: 'iot_sensor',
      publishIntervalMs: 100,
      payloadBytes: 512,
      qos: 1,
      queueCapacity: 30,
      edgeFilterRatio: 0,
      position: { x: 80, y: 140 },
    },
    {
      id: 'esp32-03',
      label: 'ESP32 Thermal Sensor 03',
      type: 'iot_sensor',
      publishIntervalMs: 150,
      payloadBytes: 384,
      qos: 0,
      queueCapacity: 30,
      edgeFilterRatio: 0,
      position: { x: 80, y: 220 },
    },
    {
      id: 'esp32-04',
      label: 'ESP32 Thermal Sensor 04',
      type: 'iot_sensor',
      publishIntervalMs: 150,
      payloadBytes: 384,
      qos: 0,
      queueCapacity: 30,
      edgeFilterRatio: 0,
      position: { x: 80, y: 300 },
    },
    {
      id: 'esp32-05',
      label: 'ESP32 Humidity Sensor 05',
      type: 'iot_sensor',
      publishIntervalMs: 200,
      payloadBytes: 256,
      qos: 1,
      queueCapacity: 30,
      edgeFilterRatio: 0,
      position: { x: 80, y: 380 },
    },
    {
      id: 'esp32-06',
      label: 'ESP32 Power Meter 06',
      type: 'iot_sensor',
      publishIntervalMs: 120,
      payloadBytes: 512,
      qos: 0,
      queueCapacity: 30,
      edgeFilterRatio: 0,
      position: { x: 80, y: 460 },
    },
    {
      id: 'gw-wifi-01',
      label: 'Congested Wi-Fi Edge Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 18,
      edgeFilterRatio: 0,
      position: { x: 340, y: 260 },
    },
    {
      id: 'broker-01',
      label: 'Core MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 640, y: 260 },
    },
  ],
  links: [
    // Sensor -> Gateway Wi-Fi uplinks
    {
      id: 'link-esp32-01-gw',
      source: 'esp32-01',
      target: 'gw-wifi-01',
      medium: 'wifi',
      latencyMs: 12,
      jitterMs: 6,
      packetLoss: 0.04,
      bandwidthKbps: 2000,
      up: true,
    },
    {
      id: 'link-esp32-02-gw',
      source: 'esp32-02',
      target: 'gw-wifi-01',
      medium: 'wifi',
      latencyMs: 14,
      jitterMs: 7,
      packetLoss: 0.04,
      bandwidthKbps: 2000,
      up: true,
    },
    {
      id: 'link-esp32-03-gw',
      source: 'esp32-03',
      target: 'gw-wifi-01',
      medium: 'wifi',
      latencyMs: 15,
      jitterMs: 8,
      packetLoss: 0.05,
      bandwidthKbps: 1500,
      up: true,
    },
    {
      id: 'link-esp32-04-gw',
      source: 'esp32-04',
      target: 'gw-wifi-01',
      medium: 'wifi',
      latencyMs: 16,
      jitterMs: 8,
      packetLoss: 0.05,
      bandwidthKbps: 1500,
      up: true,
    },
    {
      id: 'link-esp32-05-gw',
      source: 'esp32-05',
      target: 'gw-wifi-01',
      medium: 'wifi',
      latencyMs: 18,
      jitterMs: 9,
      packetLoss: 0.06,
      bandwidthKbps: 1200,
      up: true,
    },
    {
      id: 'link-esp32-06-gw',
      source: 'esp32-06',
      target: 'gw-wifi-01',
      medium: 'wifi',
      latencyMs: 14,
      jitterMs: 6,
      packetLoss: 0.05,
      bandwidthKbps: 1800,
      up: true,
    },
    // Reverse Wi-Fi links for QoS 1 ACKs
    {
      id: 'link-gw-esp32-01',
      source: 'gw-wifi-01',
      target: 'esp32-01',
      medium: 'wifi',
      latencyMs: 12,
      jitterMs: 4,
      packetLoss: 0.03,
      bandwidthKbps: 2000,
      up: true,
    },
    {
      id: 'link-gw-esp32-02',
      source: 'gw-wifi-01',
      target: 'esp32-02',
      medium: 'wifi',
      latencyMs: 14,
      jitterMs: 4,
      packetLoss: 0.03,
      bandwidthKbps: 2000,
      up: true,
    },
    {
      id: 'link-gw-esp32-05',
      source: 'gw-wifi-01',
      target: 'esp32-05',
      medium: 'wifi',
      latencyMs: 18,
      jitterMs: 5,
      packetLoss: 0.04,
      bandwidthKbps: 1200,
      up: true,
    },
    // Congested Gateway <-> Broker backhaul
    {
      id: 'link-gw-broker',
      source: 'gw-wifi-01',
      target: 'broker-01',
      medium: 'wan',
      latencyMs: 45,
      jitterMs: 15,
      packetLoss: 0.12,
      bandwidthKbps: 90,
      up: true,
    },
    {
      id: 'link-broker-gw',
      source: 'broker-01',
      target: 'gw-wifi-01',
      medium: 'wan',
      latencyMs: 45,
      jitterMs: 10,
      packetLoss: 0.08,
      bandwidthKbps: 256,
      up: true,
    },
  ],
  faults: [],
};

/**
 * Scenario B: Multi-Hop Failover with Edge Filtering
 *
 * Models three industrial sensors connected to a primary edge gateway and a secondary
 * failover gateway, forwarding through a core MQTT broker. Both gateways apply edge
 * filtering to suppress redundant telemetry. A scheduled fault disables the primary
 * gateway-to-broker link at 10 s and restores it at 20 s, demonstrating deterministic
 * failover and recovery.
 */
export const scenarioB_MultiHopFailover: Scenario = {
  name: 'Scenario B: Multi-Hop Failover with Edge Filtering',
  description:
    'Multi-hop industrial telemetry topology with primary and secondary edge gateways, 30% edge filtering, and scheduled primary-link failure and recovery.',
  durationSec: 30,
  seed: 202702,
  nodes: [
    {
      id: 'sensor-a1',
      label: 'Line A Pressure Sensor',
      type: 'iot_sensor',
      publishIntervalMs: 250,
      payloadBytes: 256,
      qos: 1,
      queueCapacity: 40,
      edgeFilterRatio: 0,
      position: { x: 60, y: 100 },
    },
    {
      id: 'sensor-a2',
      label: 'Line A Flow Sensor',
      type: 'iot_sensor',
      publishIntervalMs: 250,
      payloadBytes: 256,
      qos: 1,
      queueCapacity: 40,
      edgeFilterRatio: 0,
      position: { x: 60, y: 220 },
    },
    {
      id: 'sensor-a3',
      label: 'Line A Valve Actuator Monitor',
      type: 'iot_sensor',
      publishIntervalMs: 300,
      payloadBytes: 256,
      qos: 0,
      queueCapacity: 40,
      edgeFilterRatio: 0,
      position: { x: 60, y: 340 },
    },
    {
      id: 'gw-primary',
      label: 'Primary Edge Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 50,
      edgeFilterRatio: 0.3,
      position: { x: 320, y: 150 },
    },
    {
      id: 'gw-secondary',
      label: 'Secondary Failover Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 50,
      edgeFilterRatio: 0.25,
      position: { x: 320, y: 310 },
    },
    {
      id: 'broker-core',
      label: 'Regional MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 620, y: 220 },
    },
  ],
  links: [
    // Primary paths from sensors to primary gateway
    {
      id: 'link-a1-gw1',
      source: 'sensor-a1',
      target: 'gw-primary',
      medium: 'ethernet',
      latencyMs: 5,
      jitterMs: 1,
      packetLoss: 0.01,
      bandwidthKbps: 10000,
      up: true,
    },
    {
      id: 'link-a2-gw1',
      source: 'sensor-a2',
      target: 'gw-primary',
      medium: 'ethernet',
      latencyMs: 5,
      jitterMs: 1,
      packetLoss: 0.01,
      bandwidthKbps: 10000,
      up: true,
    },
    {
      id: 'link-a3-gw1',
      source: 'sensor-a3',
      target: 'gw-primary',
      medium: 'ethernet',
      latencyMs: 6,
      jitterMs: 2,
      packetLoss: 0.01,
      bandwidthKbps: 10000,
      up: true,
    },
    // Failover paths from sensors to secondary gateway
    {
      id: 'link-a1-gw2',
      source: 'sensor-a1',
      target: 'gw-secondary',
      medium: 'wifi',
      latencyMs: 18,
      jitterMs: 4,
      packetLoss: 0.02,
      bandwidthKbps: 2000,
      up: true,
    },
    {
      id: 'link-a2-gw2',
      source: 'sensor-a2',
      target: 'gw-secondary',
      medium: 'wifi',
      latencyMs: 18,
      jitterMs: 4,
      packetLoss: 0.02,
      bandwidthKbps: 2000,
      up: true,
    },
    {
      id: 'link-a3-gw2',
      source: 'sensor-a3',
      target: 'gw-secondary',
      medium: 'wifi',
      latencyMs: 20,
      jitterMs: 5,
      packetLoss: 0.02,
      bandwidthKbps: 2000,
      up: true,
    },
    // Inter-gateway failover bridge (allows primary gateway to route via secondary when its uplink fails)
    {
      id: 'link-gw1-gw2',
      source: 'gw-primary',
      target: 'gw-secondary',
      medium: 'ethernet',
      latencyMs: 8,
      jitterMs: 2,
      packetLoss: 0,
      bandwidthKbps: 5000,
      up: true,
    },
    {
      id: 'link-gw2-gw1',
      source: 'gw-secondary',
      target: 'gw-primary',
      medium: 'ethernet',
      latencyMs: 8,
      jitterMs: 2,
      packetLoss: 0,
      bandwidthKbps: 5000,
      up: true,
    },
    // Gateway uplinks to MQTT broker
    {
      id: 'link-gw1-broker',
      source: 'gw-primary',
      target: 'broker-core',
      medium: 'ethernet',
      latencyMs: 15,
      jitterMs: 3,
      packetLoss: 0.01,
      bandwidthKbps: 5000,
      up: true,
    },
    {
      id: 'link-gw2-broker',
      source: 'gw-secondary',
      target: 'broker-core',
      medium: 'cellular',
      latencyMs: 35,
      jitterMs: 8,
      packetLoss: 0.03,
      bandwidthKbps: 1500,
      up: true,
    },
    // Reverse paths for QoS 1 ACKs
    {
      id: 'link-broker-gw1',
      source: 'broker-core',
      target: 'gw-primary',
      medium: 'ethernet',
      latencyMs: 15,
      jitterMs: 3,
      packetLoss: 0.01,
      bandwidthKbps: 5000,
      up: true,
    },
    {
      id: 'link-broker-gw2',
      source: 'broker-core',
      target: 'gw-secondary',
      medium: 'cellular',
      latencyMs: 35,
      jitterMs: 8,
      packetLoss: 0.02,
      bandwidthKbps: 1500,
      up: true,
    },
    {
      id: 'link-gw1-a1',
      source: 'gw-primary',
      target: 'sensor-a1',
      medium: 'ethernet',
      latencyMs: 5,
      jitterMs: 1,
      packetLoss: 0.01,
      bandwidthKbps: 10000,
      up: true,
    },
    {
      id: 'link-gw1-a2',
      source: 'gw-primary',
      target: 'sensor-a2',
      medium: 'ethernet',
      latencyMs: 5,
      jitterMs: 1,
      packetLoss: 0.01,
      bandwidthKbps: 10000,
      up: true,
    },
    {
      id: 'link-gw2-a1',
      source: 'gw-secondary',
      target: 'sensor-a1',
      medium: 'wifi',
      latencyMs: 18,
      jitterMs: 4,
      packetLoss: 0.01,
      bandwidthKbps: 2000,
      up: true,
    },
    {
      id: 'link-gw2-a2',
      source: 'gw-secondary',
      target: 'sensor-a2',
      medium: 'wifi',
      latencyMs: 18,
      jitterMs: 4,
      packetLoss: 0.01,
      bandwidthKbps: 2000,
      up: true,
    },
  ],
  faults: [
    {
      id: 'fault-primary-uplink-down',
      atTimeMs: 10000,
      targetId: 'link-gw1-broker',
      action: 'link_down',
    },
    {
      id: 'fault-primary-uplink-up',
      atTimeMs: 20000,
      targetId: 'link-gw1-broker',
      action: 'link_up',
    },
  ],
};

// ------------------------------------------------------------------------------
// Pure tiered position helper (360px column pitch, 150px row pitch, centred)
// ------------------------------------------------------------------------------

const PRESET_TIER_ORDER: readonly NetworkNode['type'][] = [
  'iot_sensor',
  'edge_gateway',
  'mqtt_broker',
  'cloud_server',
];

function withTieredPositions(scenario: Scenario): Scenario {
  const columns = PRESET_TIER_ORDER.map((tier) =>
    scenario.nodes
      .filter((n) => n.type === tier)
      .sort((a, b) =>
        a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' }),
      ),
  ).filter((col) => col.length > 0);

  const maxRows = columns.reduce((max, col) => Math.max(max, col.length), 0);
  const maxHeight = Math.max(0, (maxRows - 1) * 150);
  const posById = new Map<string, { x: number; y: number }>();

  columns.forEach((col, colIndex) => {
    const colHeight = Math.max(0, (col.length - 1) * 150);
    const offsetY = Math.round((maxHeight - colHeight) / 2);
    const x = 60 + colIndex * 360;
    col.forEach((node, rowIndex) => {
      posById.set(node.id, { x, y: 60 + offsetY + rowIndex * 150 });
    });
  });

  return {
    ...scenario,
    nodes: scenario.nodes.map((node) => ({
      ...node,
      position: posById.get(node.id) ?? node.position,
    })),
  };
}

function makeBidirectionalPair(
  forwardId: string,
  reverseId: string,
  source: string,
  target: string,
  params: Omit<NetworkLink, 'id' | 'source' | 'target'>,
): [NetworkLink, NetworkLink] {
  return [
    { id: forwardId, source, target, ...params },
    { id: reverseId, source: target, target: source, ...params },
  ];
}

// ------------------------------------------------------------------------------
// Preset 1: Congested Smart-Factory Floor
// ------------------------------------------------------------------------------

export const preset1_CongestedSmartFactory: Scenario = withTieredPositions({
  name: 'Congested Smart-Factory Floor',
  description:
    'Six ESP32 vibration and temperature sensors publishing QoS 1 telemetry over Wi-Fi through an edge gateway and a bandwidth-throttled cellular backhaul to an MQTT broker and cloud server.',
  durationSec: 60,
  seed: 42,
  nodes: [
    ...Array.from({ length: 6 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `factory-sensor-${n}`,
        label: `ESP32 Vib/Temp ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 1000,
        payloadBytes: 256,
        qos: 1,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'factory-gateway',
      label: 'Factory Floor Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 20,
      edgeFilterRatio: 0,
      position: { x: 420, y: 435 },
    },
    {
      id: 'factory-broker',
      label: 'Factory MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 435 },
    },
    {
      id: 'factory-cloud',
      label: 'Factory Cloud Platform',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 435 },
    },
  ],
  links: [
    ...Array.from({ length: 6 }, (_, idx) => {
      const n = String(idx + 1).padStart(2, '0');
      return makeBidirectionalPair(
        `factory-link-sensor-${n}-gw`,
        `factory-link-gw-sensor-${n}`,
        `factory-sensor-${n}`,
        'factory-gateway',
        {
          medium: 'wifi',
          latencyMs: 25,
          jitterMs: 10,
          packetLoss: 0.05,
          bandwidthKbps: 500,
          up: true,
        },
      );
    }).flat(),
    ...makeBidirectionalPair(
      'factory-link-gw-broker',
      'factory-link-broker-gw',
      'factory-gateway',
      'factory-broker',
      {
        medium: 'cellular',
        latencyMs: 120,
        jitterMs: 30,
        packetLoss: 0.12,
        bandwidthKbps: 64,
        up: true,
      },
    ),
    {
      id: 'factory-link-broker-cloud',
      source: 'factory-broker',
      target: 'factory-cloud',
      medium: 'wan',
      latencyMs: 40,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 1000,
      up: true,
    },
  ],
  faults: [
    {
      id: 'factory-fault-bw-drop',
      atTimeMs: 20000,
      targetId: 'factory-link-gw-broker',
      action: 'set_bandwidth',
      value: 16,
    },
    {
      id: 'factory-fault-bw-recover',
      atTimeMs: 40000,
      targetId: 'factory-link-gw-broker',
      action: 'set_bandwidth',
      value: 64,
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 2: Multi-Hop Edge Failover
// ------------------------------------------------------------------------------

export const preset2_MultiHopEdgeFailover: Scenario = withTieredPositions({
  name: 'Multi-Hop Edge Failover',
  description:
    'Four QoS 1 sensors distributed across primary and secondary edge gateways with edge filtering, bidirectional Ethernet cross-link failover, and scheduled primary WAN outage and recovery.',
  durationSec: 90,
  seed: 108,
  nodes: [
    ...Array.from({ length: 4 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `failover-sensor-${n}`,
        label: `Field Sensor ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 1500,
        payloadBytes: 128,
        qos: 1,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'failover-gateway-primary',
      label: 'Primary Edge Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 40,
      edgeFilterRatio: 0.35,
      position: { x: 420, y: 210 },
    },
    {
      id: 'failover-gateway-secondary',
      label: 'Secondary Edge Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 40,
      edgeFilterRatio: 0.2,
      position: { x: 420, y: 360 },
    },
    {
      id: 'failover-broker',
      label: 'Regional MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 285 },
    },
    {
      id: 'failover-cloud',
      label: 'Enterprise Cloud Server',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 285 },
    },
  ],
  links: [
    ...makeBidirectionalPair(
      'failover-link-s01-primary',
      'failover-link-primary-s01',
      'failover-sensor-01',
      'failover-gateway-primary',
      {
        medium: 'wifi',
        latencyMs: 12,
        jitterMs: 3,
        packetLoss: 0.01,
        bandwidthKbps: 500,
        up: true,
      },
    ),
    ...makeBidirectionalPair(
      'failover-link-s02-primary',
      'failover-link-primary-s02',
      'failover-sensor-02',
      'failover-gateway-primary',
      {
        medium: 'wifi',
        latencyMs: 12,
        jitterMs: 3,
        packetLoss: 0.01,
        bandwidthKbps: 500,
        up: true,
      },
    ),
    ...makeBidirectionalPair(
      'failover-link-s03-secondary',
      'failover-link-secondary-s03',
      'failover-sensor-03',
      'failover-gateway-secondary',
      {
        medium: 'wifi',
        latencyMs: 14,
        jitterMs: 4,
        packetLoss: 0.01,
        bandwidthKbps: 500,
        up: true,
      },
    ),
    ...makeBidirectionalPair(
      'failover-link-s04-secondary',
      'failover-link-secondary-s04',
      'failover-sensor-04',
      'failover-gateway-secondary',
      {
        medium: 'wifi',
        latencyMs: 14,
        jitterMs: 4,
        packetLoss: 0.01,
        bandwidthKbps: 500,
        up: true,
      },
    ),
    ...makeBidirectionalPair(
      'failover-link-primary-secondary',
      'failover-link-secondary-primary',
      'failover-gateway-primary',
      'failover-gateway-secondary',
      {
        medium: 'ethernet',
        latencyMs: 5,
        jitterMs: 0,
        packetLoss: 0,
        bandwidthKbps: 1000,
        up: true,
      },
    ),
    ...makeBidirectionalPair(
      'failover-link-primary-broker',
      'failover-link-broker-primary',
      'failover-gateway-primary',
      'failover-broker',
      {
        medium: 'wan',
        latencyMs: 35,
        jitterMs: 0,
        packetLoss: 0,
        bandwidthKbps: 250,
        up: true,
      },
    ),
    ...makeBidirectionalPair(
      'failover-link-secondary-broker',
      'failover-link-broker-secondary',
      'failover-gateway-secondary',
      'failover-broker',
      {
        medium: 'wan',
        latencyMs: 35,
        jitterMs: 0,
        packetLoss: 0,
        bandwidthKbps: 250,
        up: true,
      },
    ),
    {
      id: 'failover-link-broker-cloud',
      source: 'failover-broker',
      target: 'failover-cloud',
      medium: 'wan',
      latencyMs: 25,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 1000,
      up: true,
    },
  ],
  faults: [
    {
      id: 'failover-fault-primary-down',
      atTimeMs: 30000,
      targetId: 'failover-link-primary-broker',
      action: 'link_down',
    },
    {
      id: 'failover-fault-primary-up',
      atTimeMs: 60000,
      targetId: 'failover-link-primary-broker',
      action: 'link_up',
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 3: Cold-Chain Warehouse Stress Test
// ------------------------------------------------------------------------------

export const preset3_ColdChainWarehouse: Scenario = withTieredPositions({
  name: 'Cold-Chain Warehouse Stress Test',
  description:
    'Five high-frequency QoS 0 temperature sensors transmitting through a constrained edge gateway over a degrading cellular link experiencing severe packet loss and latency spikes.',
  durationSec: 60,
  seed: 7,
  nodes: [
    ...Array.from({ length: 5 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `coldchain-sensor-${n}`,
        label: `Cold-Chain Temp ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 500,
        payloadBytes: 64,
        qos: 0,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'coldchain-gateway',
      label: 'Cold-Chain Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 15,
      edgeFilterRatio: 0,
      position: { x: 420, y: 360 },
    },
    {
      id: 'coldchain-broker',
      label: 'Cold-Chain MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 360 },
    },
  ],
  links: [
    ...Array.from({ length: 5 }, (_, idx): NetworkLink => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `coldchain-link-sensor-${n}-gw`,
        source: `coldchain-sensor-${n}`,
        target: 'coldchain-gateway',
        medium: 'wifi',
        latencyMs: 10,
        jitterMs: 3,
        packetLoss: 0.01,
        bandwidthKbps: 1000,
        up: true,
      };
    }),
    {
      id: 'coldchain-link-gw-broker',
      source: 'coldchain-gateway',
      target: 'coldchain-broker',
      medium: 'cellular',
      latencyMs: 180,
      jitterMs: 40,
      packetLoss: 0.1,
      bandwidthKbps: 128,
      up: true,
    },
  ],
  faults: [
    {
      id: 'coldchain-fault-loss-spike',
      atTimeMs: 15000,
      targetId: 'coldchain-link-gw-broker',
      action: 'set_packet_loss',
      value: 0.4,
    },
    {
      id: 'coldchain-fault-latency-spike',
      atTimeMs: 35000,
      targetId: 'coldchain-link-gw-broker',
      action: 'set_latency',
      value: 400,
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 4: Precision Agriculture Backhaul
// ------------------------------------------------------------------------------

export const preset4_PrecisionAgriculture: Scenario = withTieredPositions({
  name: 'Precision Agriculture Backhaul',
  description:
    'Eight soil-moisture sensors publishing QoS 0 readings through a 40%-filtering edge gateway over a narrowband 32 kbps cellular backhaul with transient interference.',
  durationSec: 90,
  seed: 19,
  nodes: [
    ...Array.from({ length: 8 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `agri-sensor-${n}`,
        label: `Soil Moisture ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 2000,
        payloadBytes: 48,
        qos: 0,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'agri-gateway',
      label: 'Field Edge Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 25,
      edgeFilterRatio: 0.4,
      position: { x: 420, y: 585 },
    },
    {
      id: 'agri-broker',
      label: 'Agri MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 585 },
    },
    {
      id: 'agri-cloud',
      label: 'Agronomy Cloud Server',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 585 },
    },
  ],
  links: [
    ...Array.from({ length: 8 }, (_, idx): NetworkLink => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `agri-link-sensor-${n}-gw`,
        source: `agri-sensor-${n}`,
        target: 'agri-gateway',
        medium: 'wifi',
        latencyMs: 30,
        jitterMs: 10,
        packetLoss: 0.03,
        bandwidthKbps: 250,
        up: true,
      };
    }),
    {
      id: 'agri-link-gw-broker',
      source: 'agri-gateway',
      target: 'agri-broker',
      medium: 'cellular',
      latencyMs: 250,
      jitterMs: 60,
      packetLoss: 0.08,
      bandwidthKbps: 32,
      up: true,
    },
    {
      id: 'agri-link-broker-cloud',
      source: 'agri-broker',
      target: 'agri-cloud',
      medium: 'wan',
      latencyMs: 30,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 500,
      up: true,
    },
  ],
  faults: [
    {
      id: 'agri-fault-loss-elevated',
      atTimeMs: 30000,
      targetId: 'agri-link-gw-broker',
      action: 'set_packet_loss',
      value: 0.25,
    },
    {
      id: 'agri-fault-loss-recover',
      atTimeMs: 60000,
      targetId: 'agri-link-gw-broker',
      action: 'set_packet_loss',
      value: 0.08,
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 5: Hospital Telemetry Burst Traffic
// ------------------------------------------------------------------------------

export const preset5_HospitalTelemetry: Scenario = withTieredPositions({
  name: 'Hospital Telemetry Burst Traffic',
  description:
    'Five patient-monitor sensors generating dense 512 B QoS 1 bursts over Ethernet into a small-buffer gateway backed by a congested Wi-Fi link with temporary bandwidth throttling.',
  durationSec: 60,
  seed: 88,
  nodes: [
    ...Array.from({ length: 5 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `hospital-sensor-${n}`,
        label: `Patient Monitor ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 400,
        payloadBytes: 512,
        qos: 1,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'hospital-gateway',
      label: 'Ward Edge Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 10,
      edgeFilterRatio: 0,
      position: { x: 420, y: 360 },
    },
    {
      id: 'hospital-broker',
      label: 'Clinical MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 360 },
    },
    {
      id: 'hospital-cloud',
      label: 'Hospital Cloud Server',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 360 },
    },
  ],
  links: [
    ...Array.from({ length: 5 }, (_, idx) => {
      const n = String(idx + 1).padStart(2, '0');
      return makeBidirectionalPair(
        `hospital-link-sensor-${n}-gw`,
        `hospital-link-gw-sensor-${n}`,
        `hospital-sensor-${n}`,
        'hospital-gateway',
        {
          medium: 'ethernet',
          latencyMs: 5,
          jitterMs: 1,
          packetLoss: 0,
          bandwidthKbps: 1000,
          up: true,
        },
      );
    }).flat(),
    ...makeBidirectionalPair(
      'hospital-link-gw-broker',
      'hospital-link-broker-gw',
      'hospital-gateway',
      'hospital-broker',
      {
        medium: 'wifi',
        latencyMs: 45,
        jitterMs: 15,
        packetLoss: 0.1,
        bandwidthKbps: 128,
        up: true,
      },
    ),
    {
      id: 'hospital-link-broker-cloud',
      source: 'hospital-broker',
      target: 'hospital-cloud',
      medium: 'wan',
      latencyMs: 20,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 2000,
      up: true,
    },
  ],
  faults: [
    {
      id: 'hospital-fault-bw-drop',
      atTimeMs: 15000,
      targetId: 'hospital-link-gw-broker',
      action: 'set_bandwidth',
      value: 48,
    },
    {
      id: 'hospital-fault-bw-recover',
      atTimeMs: 45000,
      targetId: 'hospital-link-gw-broker',
      action: 'set_bandwidth',
      value: 128,
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 6: Urban Smart-Traffic Intersection
// ------------------------------------------------------------------------------

export const preset6_UrbanSmartTraffic: Scenario = withTieredPositions({
  name: 'Urban Smart-Traffic Intersection',
  description:
    'Four smart-traffic sensors publishing QoS 1 updates through an edge gateway that undergoes a 20-second node outage and recovery.',
  durationSec: 60,
  seed: 303,
  nodes: [
    ...Array.from({ length: 4 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `traffic-sensor-${n}`,
        label: `Traffic Sensor ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 800,
        payloadBytes: 192,
        qos: 1,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'traffic-gateway',
      label: 'Intersection Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 30,
      edgeFilterRatio: 0.15,
      position: { x: 420, y: 285 },
    },
    {
      id: 'traffic-broker',
      label: 'Municipal MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 285 },
    },
    {
      id: 'traffic-cloud',
      label: 'Traffic Control Cloud',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 285 },
    },
  ],
  links: [
    ...Array.from({ length: 4 }, (_, idx) => {
      const n = String(idx + 1).padStart(2, '0');
      return makeBidirectionalPair(
        `traffic-link-sensor-${n}-gw`,
        `traffic-link-gw-sensor-${n}`,
        `traffic-sensor-${n}`,
        'traffic-gateway',
        {
          medium: 'wifi',
          latencyMs: 15,
          jitterMs: 5,
          packetLoss: 0.04,
          bandwidthKbps: 500,
          up: true,
        },
      );
    }).flat(),
    ...makeBidirectionalPair(
      'traffic-link-gw-broker',
      'traffic-link-broker-gw',
      'traffic-gateway',
      'traffic-broker',
      {
        medium: 'cellular',
        latencyMs: 90,
        jitterMs: 25,
        packetLoss: 0.06,
        bandwidthKbps: 256,
        up: true,
      },
    ),
    {
      id: 'traffic-link-broker-cloud',
      source: 'traffic-broker',
      target: 'traffic-cloud',
      medium: 'wan',
      latencyMs: 25,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 1000,
      up: true,
    },
  ],
  faults: [
    {
      id: 'traffic-fault-gw-down',
      atTimeMs: 20000,
      targetId: 'traffic-gateway',
      action: 'node_down',
    },
    {
      id: 'traffic-fault-gw-up',
      atTimeMs: 40000,
      targetId: 'traffic-gateway',
      action: 'node_up',
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 7: Automated Warehouse Dual-Path Tie-Break
// ------------------------------------------------------------------------------

export const preset7_WarehouseDualPathTieBreak: Scenario = withTieredPositions({
  name: 'Automated Warehouse Dual-Path Tie-Break',
  description:
    'Three barcode sensors with equal-cost Wi-Fi paths to parallel gateways (gateway-alpha and gateway-beta), exercising deterministic shortest-path tie-breaking and failover.',
  durationSec: 75,
  seed: 512,
  nodes: [
    ...Array.from({ length: 3 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `warehouse-sensor-${n}`,
        label: `Barcode Scanner ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 600,
        payloadBytes: 160,
        qos: 1,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'gateway-alpha',
      label: 'Gateway Alpha',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 20,
      edgeFilterRatio: 0,
      position: { x: 420, y: 135 },
    },
    {
      id: 'gateway-beta',
      label: 'Gateway Beta',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 20,
      edgeFilterRatio: 0,
      position: { x: 420, y: 285 },
    },
    {
      id: 'warehouse-broker',
      label: 'Warehouse MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 210 },
    },
    {
      id: 'warehouse-cloud',
      label: 'WMS Cloud Server',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 210 },
    },
  ],
  links: [
    ...Array.from({ length: 3 }, (_, idx) => {
      const n = String(idx + 1).padStart(2, '0');
      const wifiParams: Omit<NetworkLink, 'id' | 'source' | 'target'> = {
        medium: 'wifi',
        latencyMs: 10,
        jitterMs: 2,
        packetLoss: 0.01,
        bandwidthKbps: 1000,
        up: true,
      };
      return [
        ...makeBidirectionalPair(
          `warehouse-link-s${n}-alpha`,
          `warehouse-link-alpha-s${n}`,
          `warehouse-sensor-${n}`,
          'gateway-alpha',
          wifiParams,
        ),
        ...makeBidirectionalPair(
          `warehouse-link-s${n}-beta`,
          `warehouse-link-beta-s${n}`,
          `warehouse-sensor-${n}`,
          'gateway-beta',
          wifiParams,
        ),
      ];
    }).flat(),
    ...makeBidirectionalPair(
      'warehouse-link-alpha-broker',
      'warehouse-link-broker-alpha',
      'gateway-alpha',
      'warehouse-broker',
      {
        medium: 'ethernet',
        latencyMs: 20,
        jitterMs: 0,
        packetLoss: 0,
        bandwidthKbps: 250,
        up: true,
      },
    ),
    ...makeBidirectionalPair(
      'warehouse-link-beta-broker',
      'warehouse-link-broker-beta',
      'gateway-beta',
      'warehouse-broker',
      {
        medium: 'ethernet',
        latencyMs: 20,
        jitterMs: 0,
        packetLoss: 0,
        bandwidthKbps: 250,
        up: true,
      },
    ),
    {
      id: 'warehouse-link-broker-cloud',
      source: 'warehouse-broker',
      target: 'warehouse-cloud',
      medium: 'wan',
      latencyMs: 15,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 1000,
      up: true,
    },
  ],
  faults: [
    {
      id: 'warehouse-fault-alpha-down',
      atTimeMs: 25000,
      targetId: 'warehouse-link-alpha-broker',
      action: 'link_down',
    },
    {
      id: 'warehouse-fault-alpha-up',
      atTimeMs: 50000,
      targetId: 'warehouse-link-alpha-broker',
      action: 'link_up',
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 8: Smart-Grid Substation Filtering Baseline
// ------------------------------------------------------------------------------

export const preset8_SmartGridSubstation: Scenario = withTieredPositions({
  name: 'Smart-Grid Substation Filtering Baseline',
  description:
    'Six voltage sensors publishing unfiltered QoS 0 measurements over Ethernet into an edge gateway with a constrained 64 kbps WAN backhaul that experiences a 300 ms latency shift.',
  durationSec: 60,
  seed: 77,
  nodes: [
    ...Array.from({ length: 6 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `grid-sensor-${n}`,
        label: `Voltage Sensor ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 500,
        payloadBytes: 256,
        qos: 0,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'grid-gateway',
      label: 'Substation Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 40,
      edgeFilterRatio: 0,
      position: { x: 420, y: 435 },
    },
    {
      id: 'grid-broker',
      label: 'SCADA MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 435 },
    },
    {
      id: 'grid-cloud',
      label: 'Grid Analytics Cloud',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 435 },
    },
  ],
  links: [
    ...Array.from({ length: 6 }, (_, idx): NetworkLink => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `grid-link-sensor-${n}-gw`,
        source: `grid-sensor-${n}`,
        target: 'grid-gateway',
        medium: 'ethernet',
        latencyMs: 4,
        jitterMs: 1,
        packetLoss: 0,
        bandwidthKbps: 1000,
        up: true,
      };
    }),
    {
      id: 'grid-link-gw-broker',
      source: 'grid-gateway',
      target: 'grid-broker',
      medium: 'wan',
      latencyMs: 60,
      jitterMs: 20,
      packetLoss: 0.05,
      bandwidthKbps: 64,
      up: true,
    },
    {
      id: 'grid-link-broker-cloud',
      source: 'grid-broker',
      target: 'grid-cloud',
      medium: 'wan',
      latencyMs: 20,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 1000,
      up: true,
    },
  ],
  faults: [
    {
      id: 'grid-fault-latency-shift',
      atTimeMs: 10000,
      targetId: 'grid-link-gw-broker',
      action: 'set_latency',
      value: 300,
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 9: Retail POS Edge Burst (High Jitter)
// ------------------------------------------------------------------------------

export const preset9_RetailPosEdgeBurst: Scenario = withTieredPositions({
  name: 'Retail POS Edge Burst (High Jitter)',
  description:
    'Six retail point-of-sale terminals transmitting QoS 1 transactions over high-jitter Wi-Fi and cellular links with a 20-second packet-loss burst.',
  durationSec: 60,
  seed: 204,
  nodes: [
    ...Array.from({ length: 6 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `retail-sensor-${n}`,
        label: `POS Terminal ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 700,
        payloadBytes: 320,
        qos: 1,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'retail-gateway',
      label: 'Store Edge Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 18,
      edgeFilterRatio: 0.1,
      position: { x: 420, y: 435 },
    },
    {
      id: 'retail-broker',
      label: 'Retail MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 435 },
    },
    {
      id: 'retail-cloud',
      label: 'Payment Cloud Server',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 435 },
    },
  ],
  links: [
    ...Array.from({ length: 6 }, (_, idx) => {
      const n = String(idx + 1).padStart(2, '0');
      return makeBidirectionalPair(
        `retail-link-sensor-${n}-gw`,
        `retail-link-gw-sensor-${n}`,
        `retail-sensor-${n}`,
        'retail-gateway',
        {
          medium: 'wifi',
          latencyMs: 20,
          jitterMs: 25,
          packetLoss: 0.06,
          bandwidthKbps: 256,
          up: true,
        },
      );
    }).flat(),
    ...makeBidirectionalPair(
      'retail-link-gw-broker',
      'retail-link-broker-gw',
      'retail-gateway',
      'retail-broker',
      {
        medium: 'cellular',
        latencyMs: 70,
        jitterMs: 35,
        packetLoss: 0.07,
        bandwidthKbps: 128,
        up: true,
      },
    ),
    {
      id: 'retail-link-broker-cloud',
      source: 'retail-broker',
      target: 'retail-cloud',
      medium: 'wan',
      latencyMs: 20,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 1000,
      up: true,
    },
  ],
  faults: [
    {
      id: 'retail-fault-loss-burst',
      atTimeMs: 20000,
      targetId: 'retail-link-gw-broker',
      action: 'set_packet_loss',
      value: 0.25,
    },
    {
      id: 'retail-fault-loss-recover',
      atTimeMs: 40000,
      targetId: 'retail-link-gw-broker',
      action: 'set_packet_loss',
      value: 0.07,
    },
  ],
});

// ------------------------------------------------------------------------------
// Preset 10: Marine Fleet Telemetry Handover
// ------------------------------------------------------------------------------

export const preset10_MarineFleetTelemetry: Scenario = withTieredPositions({
  name: 'Marine Fleet Telemetry Handover',
  description:
    'Three vessel sensors forwarding QoS 1 telemetry through a 20%-filtering maritime gateway over a high-latency, narrowband cellular link with a 30-second handover blackout.',
  durationSec: 90,
  seed: 909,
  nodes: [
    ...Array.from({ length: 3 }, (_, idx): NetworkNode => {
      const n = String(idx + 1).padStart(2, '0');
      return {
        id: `marine-sensor-${n}`,
        label: `Vessel Sensor ${n}`,
        type: 'iot_sensor',
        publishIntervalMs: 1200,
        payloadBytes: 128,
        qos: 1,
        queueCapacity: 30,
        edgeFilterRatio: 0,
        position: { x: 60, y: 60 + idx * 150 },
      };
    }),
    {
      id: 'marine-gateway',
      label: 'Vessel Edge Gateway',
      type: 'edge_gateway',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 25,
      edgeFilterRatio: 0.2,
      position: { x: 420, y: 210 },
    },
    {
      id: 'marine-broker',
      label: 'Fleet MQTT Broker',
      type: 'mqtt_broker',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 780, y: 210 },
    },
    {
      id: 'marine-cloud',
      label: 'Shore Cloud Server',
      type: 'cloud_server',
      payloadBytes: 128,
      qos: 0,
      queueCapacity: 100,
      edgeFilterRatio: 0,
      position: { x: 1140, y: 210 },
    },
  ],
  links: [
    ...Array.from({ length: 3 }, (_, idx) => {
      const n = String(idx + 1).padStart(2, '0');
      return makeBidirectionalPair(
        `marine-link-sensor-${n}-gw`,
        `marine-link-gw-sensor-${n}`,
        `marine-sensor-${n}`,
        'marine-gateway',
        {
          medium: 'wifi',
          latencyMs: 10,
          jitterMs: 2,
          packetLoss: 0.01,
          bandwidthKbps: 500,
          up: true,
        },
      );
    }).flat(),
    ...makeBidirectionalPair(
      'marine-link-gw-broker',
      'marine-link-broker-gw',
      'marine-gateway',
      'marine-broker',
      {
        medium: 'cellular',
        latencyMs: 300,
        jitterMs: 80,
        packetLoss: 0.15,
        bandwidthKbps: 48,
        up: true,
      },
    ),
    {
      id: 'marine-link-broker-cloud',
      source: 'marine-broker',
      target: 'marine-cloud',
      medium: 'wan',
      latencyMs: 30,
      jitterMs: 0,
      packetLoss: 0,
      bandwidthKbps: 500,
      up: true,
    },
  ],
  faults: [
    {
      id: 'marine-fault-handover-down',
      atTimeMs: 25000,
      targetId: 'marine-link-gw-broker',
      action: 'link_down',
    },
    {
      id: 'marine-fault-handover-up',
      atTimeMs: 55000,
      targetId: 'marine-link-gw-broker',
      action: 'link_up',
    },
  ],
});

// ------------------------------------------------------------------------------
// Unified Preset Registry
// ------------------------------------------------------------------------------

export type PresetCategory =
  | 'Core Reference'
  | 'Industrial and Infrastructure'
  | 'Environment and Agriculture'
  | 'Urban and Commercial'
  | 'Healthcare';

export interface PresetEntry {
  key: string;
  category: PresetCategory;
  label: string;
  scenario: Scenario;
}

export const REFERENCE_PRESETS: readonly PresetEntry[] = [
  {
    key: 'scenarioA',
    category: 'Core Reference',
    label: '6 ESP32 Nodes + Congested Wi-Fi Gateway',
    scenario: scenarioA_CongestedWifiGateway,
  },
  {
    key: 'scenarioB',
    category: 'Core Reference',
    label: 'Multi-Hop Failover with Edge Filtering',
    scenario: scenarioB_MultiHopFailover,
  },
  {
    key: 'preset1_smart_factory',
    category: 'Industrial and Infrastructure',
    label: 'Congested Smart-Factory Floor',
    scenario: preset1_CongestedSmartFactory,
  },
  {
    key: 'preset2_edge_failover',
    category: 'Industrial and Infrastructure',
    label: 'Multi-Hop Edge Failover',
    scenario: preset2_MultiHopEdgeFailover,
  },
  {
    key: 'preset8_smart_grid',
    category: 'Industrial and Infrastructure',
    label: 'Smart-Grid Substation Filtering Baseline',
    scenario: preset8_SmartGridSubstation,
  },
  {
    key: 'preset3_cold_chain',
    category: 'Environment and Agriculture',
    label: 'Cold-Chain Warehouse Stress Test',
    scenario: preset3_ColdChainWarehouse,
  },
  {
    key: 'preset4_precision_agri',
    category: 'Environment and Agriculture',
    label: 'Precision Agriculture Backhaul',
    scenario: preset4_PrecisionAgriculture,
  },
  {
    key: 'preset10_marine_fleet',
    category: 'Environment and Agriculture',
    label: 'Marine Fleet Telemetry Handover',
    scenario: preset10_MarineFleetTelemetry,
  },
  {
    key: 'preset6_smart_traffic',
    category: 'Urban and Commercial',
    label: 'Urban Smart-Traffic Intersection',
    scenario: preset6_UrbanSmartTraffic,
  },
  {
    key: 'preset7_warehouse_tiebreak',
    category: 'Urban and Commercial',
    label: 'Automated Warehouse Dual-Path Tie-Break',
    scenario: preset7_WarehouseDualPathTieBreak,
  },
  {
    key: 'preset9_retail_pos',
    category: 'Urban and Commercial',
    label: 'Retail POS Edge Burst (High Jitter)',
    scenario: preset9_RetailPosEdgeBurst,
  },
  {
    key: 'preset5_hospital_telemetry',
    category: 'Healthcare',
    label: 'Hospital Telemetry Burst Traffic',
    scenario: preset5_HospitalTelemetry,
  },
];

export const newReferencePresets: readonly Scenario[] = [
  preset1_CongestedSmartFactory,
  preset2_MultiHopEdgeFailover,
  preset3_ColdChainWarehouse,
  preset4_PrecisionAgriculture,
  preset5_HospitalTelemetry,
  preset6_UrbanSmartTraffic,
  preset7_WarehouseDualPathTieBreak,
  preset8_SmartGridSubstation,
  preset9_RetailPosEdgeBurst,
  preset10_MarineFleetTelemetry,
];

export const allPresets: readonly Scenario[] = REFERENCE_PRESETS.map(
  (entry) => entry.scenario,
);

