import { describe, expect, it } from 'vitest';
import { runSimulation } from './engine';
import {
  REFERENCE_PRESETS,
  allPresets,
  newReferencePresets,
  preset10_MarineFleetTelemetry,
  preset1_CongestedSmartFactory,
  preset2_MultiHopEdgeFailover,
  preset3_ColdChainWarehouse,
  preset4_PrecisionAgriculture,
  preset5_HospitalTelemetry,
  preset6_UrbanSmartTraffic,
  preset7_WarehouseDualPathTieBreak,
  preset8_SmartGridSubstation,
  preset9_RetailPosEdgeBurst,
  scenarioA_CongestedWifiGateway,
  scenarioB_MultiHopFailover,
} from './examples';
import { ScenarioSchema } from './schema';
import { validateScenarioTopology } from './validator';

const NODE_WIDTH_PX = 224;
const NODE_HEIGHT_PX = 112;

describe('Reference preset validation', () => {
  it('exports both existing presets and all ten new presets', () => {
    expect(newReferencePresets).toHaveLength(10);
    expect(allPresets).toHaveLength(12);
    expect(REFERENCE_PRESETS).toHaveLength(12);
    expect(allPresets).toContain(scenarioA_CongestedWifiGateway);
    expect(allPresets).toContain(scenarioB_MultiHopFailover);
  });

  it('preserves expected seeds and durations for all ten new presets', () => {
    const expected: Array<[string, number, number]> = [
      [preset1_CongestedSmartFactory.name, 42, 60],
      [preset2_MultiHopEdgeFailover.name, 108, 90],
      [preset3_ColdChainWarehouse.name, 7, 60],
      [preset4_PrecisionAgriculture.name, 19, 90],
      [preset5_HospitalTelemetry.name, 88, 60],
      [preset6_UrbanSmartTraffic.name, 303, 60],
      [preset7_WarehouseDualPathTieBreak.name, 512, 75],
      [preset8_SmartGridSubstation.name, 77, 60],
      [preset9_RetailPosEdgeBurst.name, 204, 60],
      [preset10_MarineFleetTelemetry.name, 909, 90],
    ];

    newReferencePresets.forEach((preset, idx) => {
      const [name, seed, durationSec] = expected[idx];
      expect(preset.name).toBe(name);
      expect(preset.seed).toBe(seed);
      expect(preset.durationSec).toBe(durationSec);
    });
  });

  it('uses globally unique node, link, and fault IDs across all ten new presets', () => {
    const allNodeIds = new Set<string>();
    const allLinkIds = new Set<string>();
    const allFaultIds = new Set<string>();

    for (const preset of newReferencePresets) {
      for (const node of preset.nodes) {
        expect(allNodeIds.has(node.id)).toBe(false);
        allNodeIds.add(node.id);
      }
      for (const link of preset.links) {
        expect(allLinkIds.has(link.id)).toBe(false);
        allLinkIds.add(link.id);
      }
      for (const fault of preset.faults) {
        expect(allFaultIds.has(fault.id)).toBe(false);
        allFaultIds.add(fault.id);
      }
    }
  });

  it('gives Preset 7 equivalent gateway paths and exercises deterministic tie-breaking and failover', () => {
    const preset = preset7_WarehouseDualPathTieBreak;
    const nodeIds = new Set(preset.nodes.map((n) => n.id));
    expect(nodeIds.has('gateway-alpha')).toBe(true);
    expect(nodeIds.has('gateway-beta')).toBe(true);

    const sensors = preset.nodes.filter((n) => n.type === 'iot_sensor');
    expect(sensors).toHaveLength(3);

    for (const sensor of sensors) {
      const toAlpha = preset.links.find(
        (l) => l.source === sensor.id && l.target === 'gateway-alpha',
      );
      const toBeta = preset.links.find(
        (l) => l.source === sensor.id && l.target === 'gateway-beta',
      );
      expect(toAlpha).toBeDefined();
      expect(toBeta).toBeDefined();
      expect(toAlpha!.latencyMs).toBe(toBeta!.latencyMs);
      expect(toAlpha!.jitterMs).toBe(toBeta!.jitterMs);
      expect(toAlpha!.packetLoss).toBe(toBeta!.packetLoss);
      expect(toAlpha!.bandwidthKbps).toBe(toBeta!.bandwidthKbps);
    }

    const alphaToBroker = preset.links.find(
      (l) => l.source === 'gateway-alpha' && l.target === 'warehouse-broker',
    );
    const betaToBroker = preset.links.find(
      (l) => l.source === 'gateway-beta' && l.target === 'warehouse-broker',
    );
    expect(alphaToBroker).toBeDefined();
    expect(betaToBroker).toBeDefined();
    expect(alphaToBroker!.latencyMs).toBe(betaToBroker!.latencyMs);
    expect(alphaToBroker!.bandwidthKbps).toBe(betaToBroker!.bandwidthKbps);

    // Deterministic execution: gateway-alpha handles traffic before 25s and after 50s,
    // while gateway-beta carries failover traffic during the 25s-50s outage.
    const result = runSimulation(preset);
    expect(result.nodeStats['gateway-alpha'].packetsForwarded).toBeGreaterThan(0);
    expect(result.nodeStats['gateway-beta'].packetsForwarded).toBeGreaterThan(0);
  });

  it('gives all ten new presets non-overlapping tiered node positions', () => {
    for (const preset of newReferencePresets) {
      for (let i = 0; i < preset.nodes.length; i++) {
        for (let j = i + 1; j < preset.nodes.length; j++) {
          const a = preset.nodes[i].position;
          const b = preset.nodes[j].position;
          const overlapsX = Math.abs(a.x - b.x) < NODE_WIDTH_PX;
          const overlapsY = Math.abs(a.y - b.y) < NODE_HEIGHT_PX;
          expect(overlapsX && overlapsY).toBe(false);
        }
      }
    }
  });

  for (const preset of allPresets) {
    describe(preset.name, () => {
      it('passes schema validation', () => {
        expect(() => ScenarioSchema.parse(preset)).not.toThrow();
      });

      it('passes topology validation with zero errors and valid references', () => {
        const result = validateScenarioTopology(preset);
        expect(result.errors).toHaveLength(0);
        expect(result.valid).toBe(true);

        const nodeIds = new Set(preset.nodes.map((n) => n.id));
        const linkIds = new Set(preset.links.map((l) => l.id));

        for (const link of preset.links) {
          expect(nodeIds.has(link.source)).toBe(true);
          expect(nodeIds.has(link.target)).toBe(true);
        }
        for (const fault of preset.faults) {
          const isNodeFault =
            fault.action === 'node_down' || fault.action === 'node_up';
          expect(
            isNodeFault ? nodeIds.has(fault.targetId) : linkIds.has(fault.targetId),
          ).toBe(true);
        }
      });

      it('runs successfully and deterministically', () => {
        const first = runSimulation(preset);
        const second = runSimulation(preset);

        expect(first.metrics).toEqual(second.metrics);
        expect(first.packets).toEqual(second.packets);
        expect(first.nodeStats).toEqual(second.nodeStats);
        expect(first.linkStats).toEqual(second.linkStats);
        expect(first.eventLog).toEqual(second.eventLog);
      });
    });
  }
});

