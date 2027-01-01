import React, { useCallback, useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  type Connection,
  type NodeChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useSimStore } from '../../store/useSimStore';
import { NetworkEdgeComponent, type AutoLabFlowEdge } from './NetworkEdge';
import { NetworkNodeComponent, type AutoLabFlowNode } from './NetworkNode';

const nodeTypes = { autolabNode: NetworkNodeComponent };
const edgeTypes = { autolabEdge: NetworkEdgeComponent };

export const NetworkCanvas: React.FC = () => {
  const currentScenario = useSimStore((s) => s.currentScenario);
  const liveNodes = useSimStore((s) => s.liveNodes);
  const liveLinks = useSimStore((s) => s.liveLinks);
  const activePackets = useSimStore((s) => s.activePackets);
  const virtualTimeMs = useSimStore((s) => s.virtualTimeMs);
  const manualMode = useSimStore((s) => s.manualMode);
  const selectedNodeId = useSimStore((s) => s.selectedNodeId);
  const selectedEdgeId = useSimStore((s) => s.selectedEdgeId);
  const selectNode = useSimStore((s) => s.selectNode);
  const selectEdge = useSimStore((s) => s.selectEdge);
  const updateScenarioManual = useSimStore((s) => s.updateScenarioManual);

  const flowNodes = useMemo<AutoLabFlowNode[]>(() => {
    if (!currentScenario) return [];
    return currentScenario.nodes.map((node) => {
      const live = liveNodes[node.id];
      return {
        id: node.id,
        type: 'autolabNode',
        position: node.position,
        selected: selectedNodeId === node.id,
        data: {
          node,
          up: live?.up ?? true,
          queuedCount: live?.queuedCount ?? 0,
          queueCapacity: live?.queueCapacity ?? node.queueCapacity,
        },
      };
    });
  }, [currentScenario, liveNodes, selectedNodeId]);

  const flowEdges = useMemo<AutoLabFlowEdge[]>(() => {
    if (!currentScenario) return [];
    return currentScenario.links.map((link) => {
      const live = liveLinks[link.id];
      const linkPackets = activePackets.filter((p) => p.linkId === link.id);
      return {
        id: link.id,
        source: link.source,
        target: link.target,
        type: 'autolabEdge',
        selected: selectedEdgeId === link.id,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: live?.up ?? link.up ? '#38BDF8' : '#EF4444',
        },
        data: {
          link,
          up: live?.up ?? link.up,
          latencyMs: live?.latencyMs ?? link.latencyMs,
          packetLoss: live?.packetLoss ?? link.packetLoss,
          bandwidthKbps: live?.bandwidthKbps ?? link.bandwidthKbps,
          packets: linkPackets,
          virtualTimeMs,
        },
      };
    });
  }, [currentScenario, liveLinks, activePackets, virtualTimeMs, selectedEdgeId]);

  const onNodesChange = useCallback(
    (changes: NodeChange<AutoLabFlowNode>[] | NodeChange<AutoLabFlowNode>) => {
      if (!currentScenario) return;
      const changeList = Array.isArray(changes) ? changes : [changes];
      let changed = false;
      const updatedNodes = currentScenario.nodes.map((n) => {
        const posChange = changeList.find(
          (c) => c.type === 'position' && c.id === n.id && c.position,
        );
        if (posChange && posChange.type === 'position' && posChange.position) {
          changed = true;
          return { ...n, position: { x: Math.round(posChange.position.x), y: Math.round(posChange.position.y) } };
        }
        return n;
      });
      if (changed) {
        updateScenarioManual({ ...currentScenario, nodes: updatedNodes });
      }
    },
    [currentScenario, updateScenarioManual],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!manualMode || !currentScenario || !connection.source || !connection.target) {
        return;
      }
      if (connection.source === connection.target) return;
      const newLinkId = `link-${connection.source}-${connection.target}-${currentScenario.links.length + 1}`;
      updateScenarioManual({
        ...currentScenario,
        links: [
          ...currentScenario.links,
          {
            id: newLinkId,
            source: connection.source,
            target: connection.target,
            medium: 'wifi',
            latencyMs: 20,
            jitterMs: 5,
            packetLoss: 0,
            bandwidthKbps: 1000,
            up: true,
          },
        ],
      });
    },
    [manualMode, currentScenario, updateScenarioManual],
  );

  return (
    <div className="lab-canvas-wrap" data-testid="network-canvas">
      <ReactFlow
        nodes={flowNodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onConnect={onConnect}
        onNodeClick={(_, node) => selectNode(node.id)}
        onEdgeClick={(_, edge) => selectEdge(edge.id)}
        onPaneClick={() => {
          selectNode(null);
          selectEdge(null);
        }}
        nodesConnectable={manualMode}
        fitView
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="#283548"
        />
        <Controls />
      </ReactFlow>
    </div>
  );
};

