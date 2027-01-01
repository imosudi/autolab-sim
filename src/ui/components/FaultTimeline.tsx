import React from 'react';
import { useSimStore } from '../../store/useSimStore';

export const FaultTimeline: React.FC = () => {
  const scheduledFaults = useSimStore((s) => s.scheduledFaults);
  const injectedFaults = useSimStore((s) => s.injectedFaults);
  const virtualTimeMs = useSimStore((s) => s.virtualTimeMs);

  const combined = [
    ...scheduledFaults.map((f) => ({ ...f, source: 'scheduled' as const })),
    ...injectedFaults,
  ].sort((a, b) => a.atTimeMs - b.atTimeMs);

  if (combined.length === 0) {
    return (
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
        Fault timeline: no scheduled or live faults.
      </div>
    );
  }

  return (
    <div
      data-testid="fault-timeline"
      style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto' }}
    >
      <span style={{ fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
        Faults:
      </span>
      {combined.map((fault) => {
        const activated = fault.atTimeMs <= virtualTimeMs;
        return (
          <span
            key={fault.id}
            className={`badge ${activated ? 'badge-warn' : 'badge-info'} mono`}
            title={`Target: ${fault.targetId}${fault.value !== undefined ? `, Value: ${fault.value}` : ''}`}
          >
            {fault.atTimeMs}ms · {fault.action} ({fault.targetId}) [{fault.source}]
          </span>
        );
      })}
    </div>
  );
};

