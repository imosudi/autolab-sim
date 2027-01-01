import React from 'react';
import { useSimStore } from '../../store/useSimStore';

export const MetricsPanel: React.FC = () => {
  const activeExperiment = useSimStore((s) => s.activeExperiment);
  const activeExperimentA = useSimStore((s) => s.activeExperimentA);
  const activeExperimentB = useSimStore((s) => s.activeExperimentB);
  const liveSnapshot = useSimStore((s) => s.liveSnapshot);

  const completedResult =
    activeExperiment === 'A' ? activeExperimentA : activeExperimentB;
  const isFinal = completedResult !== null && completedResult.status === 'completed';
  const metrics = completedResult?.metrics ?? liveSnapshot?.metrics ?? null;

  if (!metrics) {
    return (
      <div className="section-card">
        <h3 className="section-title">Simulation Metrics</h3>
        <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
          Press PLAY or STEP to execute the simulation and observe authoritative metrics.
        </div>
      </div>
    );
  }

  return (
    <div className="section-card" data-testid="metrics-panel">
      <div className="section-title">
        <span>Metrics (Exp {activeExperiment})</span>
        <span className={`badge ${isFinal ? 'badge-ok' : 'badge-warn'}`}>
          {isFinal ? 'Final Measured' : 'Live Estimate'}
        </span>
      </div>

      <div className="metrics-grid">
        <div className="metric-box">
          <div className="metric-label">PDR</div>
          <div className="metric-value">{metrics.pdrPercent.toFixed(1)}%</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Avg Latency</div>
          <div className="metric-value">{metrics.averageLatencyMs.toFixed(1)} ms</div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Max Queue Util</div>
          <div className="metric-value">
            {metrics.queueUtilisation.maxPercent.toFixed(1)}%
          </div>
        </div>
        <div className="metric-box">
          <div className="metric-label">Throughput</div>
          <div className="metric-value">{metrics.throughputKbps.toFixed(1)} kbps</div>
        </div>
      </div>

      <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
        Generated: {metrics.totalGeneratedPackets} · Delivered: {metrics.totalDeliveredUniquePackets} · Drops: {metrics.totalPacketDrops}
        <br />
        P95 Latency: {metrics.p95LatencyMs} ms · Retransmits: {metrics.retransmissionCount} · Filtered: {metrics.filteredPackets}
      </div>
    </div>
  );
};

