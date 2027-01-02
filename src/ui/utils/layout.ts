import type { NetworkNode, Scenario } from '../../core/schema';

const TIER_ORDER: readonly NetworkNode['type'][] = [
  'iot_sensor',
  'edge_gateway',
  'mqtt_broker',
  'cloud_server',
];

const COLUMN_GAP_PX = 360;
const ROW_GAP_PX = 150;
const ORIGIN_X_PX = 60;
const ORIGIN_Y_PX = 60;

/**
 * Deterministically arranges scenario nodes into left-to-right columns by node type:
 *   Column 0: iot_sensor
 *   Column 1: edge_gateway
 *   Column 2: mqtt_broker
 *   Column 3: cloud_server
 *
 * Uses 360px horizontal spacing and 150px vertical spacing, vertically centring
 * each column relative to the tallest column. Does not mutate the input scenario.
 */
export function applyTieredLayout(scenario: Scenario): Scenario {
  if (scenario.nodes.length === 0) {
    return scenario;
  }

  const columns: NetworkNode[][] = TIER_ORDER.map((tier) =>
    scenario.nodes
      .filter((node) => node.type === tier)
      .sort((a, b) =>
        a.id.localeCompare(b.id, undefined, { numeric: true, sensitivity: 'base' }),
      ),
  ).filter((col) => col.length > 0);

  const maxRows = columns.reduce((max, col) => Math.max(max, col.length), 0);
  const maxColumnHeight = Math.max(0, (maxRows - 1) * ROW_GAP_PX);

  const positionById = new Map<string, { x: number; y: number }>();

  columns.forEach((col, colIndex) => {
    const colHeight = Math.max(0, (col.length - 1) * ROW_GAP_PX);
    const verticalOffset = Math.round((maxColumnHeight - colHeight) / 2);
    const x = ORIGIN_X_PX + colIndex * COLUMN_GAP_PX;

    col.forEach((node, rowIndex) => {
      const y = ORIGIN_Y_PX + verticalOffset + rowIndex * ROW_GAP_PX;
      positionById.set(node.id, { x, y });
    });
  });

  return {
    ...scenario,
    nodes: scenario.nodes.map((node) => {
      const nextPos = positionById.get(node.id);
      return nextPos ? { ...node, position: nextPos } : node;
    }),
  };
}

