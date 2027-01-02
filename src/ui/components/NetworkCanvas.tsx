import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  ReactFlow,
  type Connection,
  type OnNodesChange,
  type ReactFlowInstance,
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
  const layoutVersion = useSimStore((s) => s.layoutVersion);
  const selectNode = useSimStore((s) => s.selectNode);
  const selectEdge = useSimStore((s) => s.selectEdge);
  const updateNodePosition = useSimStore((s) => s.updateNodePosition);
  const updateScenarioManual = useSimStore((s) => s.updateScenarioManual);

  const isDraggingRef = useRef(false);
  const rfInstanceRef = useRef<ReactFlowInstance<AutoLabFlowNode, AutoLabFlowEdge> | null>(null);

  const buildFlowNodes = useCallback((): AutoLabFlowNode[] => {
    if (!currentScenario) return [];
    return currentScenario.nodes.map((node) => {
      const live = liveNodes[node.id];
      return {
        id: node.id,
        type: 'autolabNode',
        position: node.position,
        draggable: true,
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

  useEffect(() => {
    if (layoutVersion === 0) return;
    const rafId = requestAnimationFrame(() => {
      void rfInstanceRef.current?.fitView({ padding: 0.15, duration: 250 });
    });
    return () => cancelAnimationFrame(rafId);
  }, [layoutVersion]);

  const [nodes, setNodes] = React.useState<AutoLabFlowNode[]>(buildFlowNodes);

  // Sync store updates into React Flow nodes without interrupting an active mouse drag.
  useEffect(() => {
    if (isDraggingRef.current) return;
    setNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      if (!currentScenario) return [];
      return currentScenario.nodes.map((node) => {
        const live = liveNodes[node.id];
        const existing = prevById.get(node.id);
        return {
          ...existing,
          id: node.id,
          type: 'autolabNode',
          position: node.position,
          draggable: true,
          selected: selectedNodeId === node.id,
          data: {
            node,
            up: live?.up ?? true,
            queuedCount: live?.queuedCount ?? 0,
            queueCapacity: live?.queueCapacity ?? node.queueCapacity,
          },
        };
      });
    });
  }, [currentScenario, liveNodes, selectedNodeId]);

  useEffect(() => {
    if (layoutVersion === 0) return;
    const rafId = requestAnimationFrame(() => {
      void rfInstanceRef.current?.fitView({ padding: 0.15, duration: 250 });
    });
    return () => cancelAnimationFrame(rafId);
  }, [layoutVersion]);

  const flowEdges = useMemo<AutoLabFlowEdge[]>(() => {
    if (!currentScenario) return [];
    const nodePosById = new Map(
      currentScenario.nodes.map((n) => [n.id, n.position]),
    );
    const linkPairs = new Set(
      currentScenario.links.map((l) => `${l.source}->${l.target}`),
    );

    return currentScenario.links.map((link) => {
      const live = liveLinks[link.id];
      const linkPackets = activePackets.filter((p) => p.linkId === link.id);
      const srcPos = nodePosById.get(link.source);
      const tgtPos = nodePosById.get(link.target);
      const hasForwardCounterpart = linkPairs.has(`${link.target}->${link.source}`);
      const isReturnLink =
        hasForwardCounterpart &&
        srcPos !== undefined &&
        tgtPos !== undefined &&
        srcPos.x > tgtPos.x + 20;
      const isUp = live?.up ?? link.up;
      const isSelected = selectedEdgeId === link.id;

      return {
        id: link.id,
        source: link.source,
        target: link.target,
        type: 'autolabEdge',
        selected: isSelected,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: !isUp
            ? '#EF4444'
            : isSelected
              ? '#22D3EE'
              : isReturnLink
                ? '#475569'
                : '#38BDF8',
        },
        data: {
          link,
          up: isUp,
          latencyMs: live?.latencyMs ?? link.latencyMs,
          packetLoss: live?.packetLoss ?? link.packetLoss,
          bandwidthKbps: live?.bandwidthKbps ?? link.bandwidthKbps,
          packets: linkPackets,
          virtualTimeMs,
          isReturnLink,
        },
      };
    });
  }, [currentScenario, liveLinks, activePackets, virtualTimeMs, selectedEdgeId]);

  const onNodesChange: OnNodesChange<AutoLabFlowNode> = useCallback(
    (changes) => {
      setNodes((nds) => changes.applyTo(nds));
    },
    [],
  );

  const onNodeDragStart = useCallback(() => {
    isDraggingRef.current = true;
  }, []);

  const onNodeDragStop = useCallback(
    (_event: React.MouseEvent, node: AutoLabFlowNode) => {
      isDraggingRef.current = false;
      updateNodePosition(node.id, node.position);
    },
    [updateNodePosition],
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
        nodes={nodes}
        edges={flowEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={(instance) => {
          rfInstanceRef.current = instance;
        }}
        onNodesChange={onNodesChange}
        onNodeDragStart={onNodeDragStart}
        onNodeDragStop={onNodeDragStop}
        onConnect={onConnect}
        onNodeClick={(_, node) => selectNode(node.id)}
        onEdgeClick={(_, edge) => selectEdge(edge.id)}
        onPaneClick={() => {
          selectNode(null);
          selectEdge(null);
        }}
        nodesDraggable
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
      {!currentScenario && (
        <div
          data-testid="empty-canvas-hint"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
            color: 'var(--text-muted)',
            fontSize: 13,
          }}
        >
          Describe a scenario with Gemini or select a reference preset to begin.
        </div>
      )}
    </div>
  );
};
