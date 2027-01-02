import React, { memo } from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import type { NetworkLink } from '../../core/schema';
import type { PacketState } from '../../store/types';

export interface NetworkEdgeData extends Record<string, unknown> {
  link: NetworkLink;
  up: boolean;
  latencyMs: number;
  packetLoss: number;
  bandwidthKbps: number;
  packets: PacketState[];
  virtualTimeMs: number;
  isReturnLink?: boolean;
}

export type AutoLabFlowEdge = Edge<NetworkEdgeData, 'autolabEdge'>;

function packetColour(status: PacketState['status']): string {
  switch (status) {
    case 'dropped':
      return '#EF4444';
    case 'queued':
      return '#F59E0B';
    case 'retransmit':
      return '#A855F7';
    case 'transmitting':
    case 'delivered':
    default:
      return '#22D3EE';
  }
}

export const NetworkEdgeComponent: React.FC<EdgeProps<AutoLabFlowEdge>> = memo(
  ({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    data,
    selected,
    markerEnd,
  }) => {
    const [edgePath, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
    });

    const up = data?.up ?? true;
    const latencyMs = data?.latencyMs ?? 20;
    const packetLoss = data?.packetLoss ?? 0;
    const bandwidthKbps = data?.bandwidthKbps ?? 1000;
    const medium = data?.link.medium ?? 'wifi';
    const packets = data?.packets ?? [];
    const virtualTimeMs = data?.virtualTimeMs ?? 0;
    const isReturnLink = data?.isReturnLink ?? false;

    const congested = up && !isReturnLink && (packetLoss >= 0.08 || bandwidthKbps <= 150);
    const stroke = !up
      ? '#EF4444'
      : selected
        ? '#22D3EE'
        : isReturnLink
          ? '#64748B'
          : congested
            ? '#F59E0B'
            : '#38BDF8';

    const strokeWidth = selected ? 2.5 : isReturnLink ? 1.2 : 1.75;
    const strokeDasharray = !up ? '5 4' : isReturnLink ? '4 5' : undefined;
    const strokeOpacity = !up ? 0.55 : selected ? 0.95 : isReturnLink ? 0.42 : 0.9;

    const isReverse = isReturnLink || targetX < sourceX - 20;
    const isForward = !isReturnLink && targetX > sourceX + 20;
    const pillOffsetY = isReverse ? 14 : isForward ? -10 : 0;

    return (
      <>
        <BaseEdge
          id={id}
          path={edgePath}
          markerEnd={markerEnd}
          style={{
            stroke,
            strokeWidth,
            strokeDasharray,
            opacity: strokeOpacity,
          }}
        />

        {/* Event-derived packet dots positioned by virtualTimeMs */}
        {packets.map((pkt) => {
          const span = Math.max(1, pkt.endTimeMs - pkt.startTimeMs);
          const t = Math.min(1, Math.max(0, (virtualTimeMs - pkt.startTimeMs) / span));
          const cx = sourceX + (targetX - sourceX) * t;
          const cy = sourceY + (targetY - sourceY) * t;
          return (
            <circle
              key={pkt.id}
              cx={cx}
              cy={cy}
              r={pkt.status === 'dropped' ? 5 : 4}
              fill={packetColour(pkt.status)}
              stroke="#0B1220"
              strokeWidth={1.2}
            />
          );
        })}

        <EdgeLabelRenderer>
          <div
            data-testid={`rf-edge-label-${id}`}
            className={`rf-edge-pill${!up ? ' rf-edge-pill--down' : selected ? ' rf-edge-pill--selected' : isReturnLink ? ' rf-edge-pill--return' : ''}`}
            title={`${isReturnLink ? 'Return ACK · ' : ''}${medium.toUpperCase()} · ${bandwidthKbps} kbps · ${latencyMs} ms · ${Math.round(packetLoss * 100)}% loss`}
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY + pillOffsetY}px)`,
              zIndex: isReturnLink && !selected ? 12 : 20,
            }}
          >
            {isReturnLink ? '↩ ' : ''}
            {bandwidthKbps}k · {latencyMs}ms
            {packetLoss > 0 ? ` · ${Math.round(packetLoss * 100)}%` : ''}
            {!up ? ' · DOWN' : ''}
          </div>
        </EdgeLabelRenderer>
      </>
    );
  },
);

NetworkEdgeComponent.displayName = 'NetworkEdgeComponent';

