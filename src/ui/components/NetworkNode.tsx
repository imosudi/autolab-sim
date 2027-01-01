import React, { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import { Cloud, Cpu, Router, Server } from 'lucide-react';
import type { NetworkNode as ScenarioNode } from '../../core/schema';

export interface NetworkNodeData extends Record<string, unknown> {
  node: ScenarioNode;
  up: boolean;
  queuedCount: number;
  queueCapacity: number;
}

export type AutoLabFlowNode = Node<NetworkNodeData, 'autolabNode'>;

const TYPE_LABELS: Record<ScenarioNode['type'], string> = {
  iot_sensor: 'IoT Sensor',
  edge_gateway: 'Edge Gateway',
  mqtt_broker: 'MQTT Broker',
  cloud_server: 'Cloud Server',
};

function renderNodeIcon(type: ScenarioNode['type']): React.ReactNode {
  const iconProps = { size: 16, strokeWidth: 2, className: 'rf-node-icon' };
  switch (type) {
    case 'iot_sensor':
      return <Cpu {...iconProps} />;
    case 'edge_gateway':
      return <Router {...iconProps} />;
    case 'mqtt_broker':
      return <Server {...iconProps} />;
    case 'cloud_server':
      return <Cloud {...iconProps} />;
  }
}

export const NetworkNodeComponent: React.FC<NodeProps<AutoLabFlowNode>> = memo(
  ({ data, selected }) => {
    const { node, up, queuedCount, queueCapacity } = data;
    const congested = up && queueCapacity > 0 && queuedCount / queueCapacity >= 0.7;

    const classes = [
      'rf-node-card',
      selected ? 'selected' : '',
      !up ? 'down' : congested ? 'congested' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div className={classes} data-testid={`rf-node-${node.id}`}>
        <Handle type="target" position={Position.Left} />
        <div className="rf-node-header">
          <span className="rf-node-title-wrap">
            {renderNodeIcon(node.type)}
            <span className="rf-node-title" title={node.label}>
              {node.label}
            </span>
          </span>
          <span className={`badge ${up ? 'badge-ok' : 'badge-err'}`}>
            {up ? 'UP' : 'DOWN'}
          </span>
        </div>

        <div className="rf-node-type">{TYPE_LABELS[node.type]}</div>

        <div className="rf-node-meta mono">
          <span>
            Queue: {queuedCount} / {queueCapacity}
          </span>
          <span>QoS {node.qos}</span>
        </div>

        {node.type === 'iot_sensor' && node.publishIntervalMs !== undefined && (
          <div className="rf-node-meta mono">
            <span>Int: {node.publishIntervalMs} ms</span>
            <span>{node.payloadBytes} B</span>
          </div>
        )}

        {node.type === 'edge_gateway' && node.edgeFilterRatio > 0 && (
          <div className="rf-node-meta mono">
            <span>Filter: {Math.round(node.edgeFilterRatio * 100)}%</span>
          </div>
        )}
        <Handle type="source" position={Position.Right} />
      </div>
    );
  },
);

NetworkNodeComponent.displayName = 'NetworkNodeComponent';

