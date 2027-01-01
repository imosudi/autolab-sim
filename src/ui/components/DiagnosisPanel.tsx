import React from 'react';
import { useSimStore } from '../../store/useSimStore';

export const DiagnosisPanel: React.FC = () => {
  const diagnosis = useSimStore((s) => s.diagnosis);
  const isDiagnosing = useSimStore((s) => s.isDiagnosing);
  const activeExperiment = useSimStore((s) => s.activeExperiment);
  const activeExperimentA = useSimStore((s) => s.activeExperimentA);
  const activeExperimentB = useSimStore((s) => s.activeExperimentB);
  const liveSnapshot = useSimStore((s) => s.liveSnapshot);

  const diagnoseActiveExperiment = useSimStore((s) => s.diagnoseActiveExperiment);
  const applyCounterfactualPatch = useSimStore((s) => s.applyCounterfactualPatch);
  const selectNode = useSimStore((s) => s.selectNode);
  const selectEdge = useSimStore((s) => s.selectEdge);
  const setError = useSimStore((s) => s.setError);

  const hasResult =
    (activeExperiment === 'A' ? activeExperimentA : activeExperimentB) !== null ||
    liveSnapshot !== null;

  const handleApplyPatch = () => {
    if (!diagnosis) return;
    try {
      applyCounterfactualPatch(diagnosis.counterfactualPatch);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to apply counterfactual patch.',
      );
    }
  };

  return (
    <div className="section-card" data-testid="diagnosis-panel">
      <div className="section-title">
        <span>AI Root-Cause Analysis</span>
      </div>

      <button
        type="button"
        className="btn btn-primary"
        disabled={isDiagnosing || !hasResult}
        onClick={() => void diagnoseActiveExperiment()}
      >
        {isDiagnosing ? 'Diagnosing with Gemini...' : 'Diagnose with Gemini'}
      </button>

      {diagnosis && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {diagnosis.rootCauses.map((rc) => (
            <div
              key={rc.id}
              style={{
                background: 'var(--bg-shell)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 5,
                padding: 8,
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <strong style={{ fontSize: 12 }}>{rc.title}</strong>
                <span
                  className={`badge ${
                    rc.severity === 'critical' || rc.severity === 'high'
                      ? 'badge-err'
                      : 'badge-warn'
                  }`}
                >
                  {rc.severity}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {rc.description}
              </div>
              <div style={{ fontSize: 11 }}>
                <span style={{ color: 'var(--text-muted)' }}>Observed evidence:</span>
                <ul style={{ margin: '3px 0 0 16px', padding: 0 }}>
                  {rc.evidence.map((item, idx) => (
                    <li key={idx} className="mono" style={{ fontSize: 11 }}>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              {(rc.affectedNodes.length > 0 || rc.affectedLinks.length > 0) && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {rc.affectedNodes.map((nid) => (
                    <button
                      key={nid}
                      type="button"
                      className="btn btn-sm mono"
                      onClick={() => selectNode(nid)}
                    >
                      Node: {nid}
                    </button>
                  ))}
                  {rc.affectedLinks.map((lid) => (
                    <button
                      key={lid}
                      type="button"
                      className="btn btn-sm mono"
                      onClick={() => selectEdge(lid)}
                    >
                      Link: {lid}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          <div style={{ fontSize: 12 }}>
            <strong style={{ color: 'var(--accent-cyan)' }}>
              Recommended Remediation:
            </strong>{' '}
            {diagnosis.remediationSummary}
          </div>

          <div
            className="mono"
            style={{
              fontSize: 11,
              color: 'var(--text-secondary)',
              background: 'var(--bg-shell)',
              padding: 6,
              borderRadius: 4,
            }}
          >
            Patch summary: {diagnosis.counterfactualPatch.nodes.length} node(s),{' '}
            {diagnosis.counterfactualPatch.links.length} link(s),{' '}
            {diagnosis.counterfactualPatch.faults.length} fault(s) updated;{' '}
            {diagnosis.counterfactualPatch.removeNodeIds.length +
              diagnosis.counterfactualPatch.removeLinkIds.length +
              diagnosis.counterfactualPatch.removeFaultIds.length}{' '}
            removed.
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={handleApplyPatch}
          >
            Apply Counterfactual Fix → Spawn Experiment B
          </button>
        </div>
      )}
    </div>
  );
};

