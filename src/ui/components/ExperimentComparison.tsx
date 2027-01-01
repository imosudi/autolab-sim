import React from 'react';
import { useSimStore } from '../../store/useSimStore';

export const ExperimentComparison: React.FC = () => {
  const expA = useSimStore((s) => s.activeExperimentA);
  const expB = useSimStore((s) => s.activeExperimentB);

  if (!expA || !expB) {
    return (
      <div className="section-card" data-testid="experiment-comparison">
        <h3 className="section-title">Experiment A/B Comparison</h3>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          Complete both Experiment A (baseline) and Experiment B (counterfactual) to compare results side by side.
        </div>
      </div>
    );
  }

  const pdrDelta = expB.metrics.pdrPercent - expA.metrics.pdrPercent;
  const latDelta = expB.metrics.averageLatencyMs - expA.metrics.averageLatencyMs;
  const dropsDelta = expB.metrics.totalPacketDrops - expA.metrics.totalPacketDrops;
  const queueDelta =
    expB.metrics.queueUtilisation.maxPercent - expA.metrics.queueUtilisation.maxPercent;
  const tputDelta = expB.metrics.throughputKbps - expA.metrics.throughputKbps;

  const configDiffers =
    expA.durationMs !== expB.durationMs || expA.seed !== expB.seed;

  const deltaClass = (val: number, higherIsBetter: boolean) => {
    if (Math.abs(val) < 0.005) return 'delta-neutral';
    const improved = higherIsBetter ? val > 0 : val < 0;
    return improved ? 'delta-good' : 'delta-bad';
  };

  const fmtSign = (val: number, digits = 1) =>
    `${val > 0 ? '+' : ''}${val.toFixed(digits)}`;

  return (
    <div className="section-card" data-testid="experiment-comparison">
      <h3 className="section-title">Experiment A/B Comparison</h3>

      {configDiffers && (
        <div className="badge badge-warn">
          Experiments differ in seed or duration; interpret deltas carefully.
        </div>
      )}

      <table className="table-compact mono">
        <thead>
          <tr>
            <th>Metric</th>
            <th>Exp A</th>
            <th>Exp B</th>
            <th>Delta</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>PDR</td>
            <td>{expA.metrics.pdrPercent.toFixed(1)}%</td>
            <td>{expB.metrics.pdrPercent.toFixed(1)}%</td>
            <td className={deltaClass(pdrDelta, true)}>
              {fmtSign(pdrDelta)} pp
            </td>
          </tr>
          <tr>
            <td>Avg latency</td>
            <td>{expA.metrics.averageLatencyMs.toFixed(1)} ms</td>
            <td>{expB.metrics.averageLatencyMs.toFixed(1)} ms</td>
            <td className={deltaClass(latDelta, false)}>
              {fmtSign(latDelta)} ms
            </td>
          </tr>
          <tr>
            <td>Drops</td>
            <td>{expA.metrics.totalPacketDrops}</td>
            <td>{expB.metrics.totalPacketDrops}</td>
            <td className={deltaClass(dropsDelta, false)}>
              {dropsDelta > 0 ? `+${dropsDelta}` : dropsDelta}
            </td>
          </tr>
          <tr>
            <td>Max queue</td>
            <td>{expA.metrics.queueUtilisation.maxPercent.toFixed(1)}%</td>
            <td>{expB.metrics.queueUtilisation.maxPercent.toFixed(1)}%</td>
            <td className={deltaClass(queueDelta, false)}>
              {fmtSign(queueDelta)} pp
            </td>
          </tr>
          <tr>
            <td>Throughput</td>
            <td>{expA.metrics.throughputKbps.toFixed(1)} kbps</td>
            <td>{expB.metrics.throughputKbps.toFixed(1)} kbps</td>
            <td className={deltaClass(tputDelta, true)}>
              {fmtSign(tputDelta)} kbps
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

