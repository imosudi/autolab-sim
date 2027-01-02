import React, { useState } from 'react';
import logoSymbolUrl from '../../branding/identity/logo-symbol.svg';
import { useSimStore } from '../store/useSimStore';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { ExperimentComparison } from './components/ExperimentComparison';
import { ExportControls } from './components/ExportControls';
import { MetricsPanel } from './components/MetricsPanel';
import { NetworkCanvas } from './components/NetworkCanvas';
import { ScenarioPromptBar } from './components/ScenarioPromptBar';
import { SimulationControls } from './components/SimulationControls';
import './styles/lab-bench.css';

type RightTab = 'analysis' | 'compare' | 'events' | 'export';

export const App: React.FC = () => {
  const [rightTab, setRightTab] = useState<RightTab>('analysis');
  const currentScenario = useSimStore((s) => s.currentScenario);
  const activeExperiment = useSimStore((s) => s.activeExperiment);
  const errorMessage = useSimStore((s) => s.errorMessage);
  const clearError = useSimStore((s) => s.clearError);
  const liveSnapshot = useSimStore((s) => s.liveSnapshot);

  const recentEvents = liveSnapshot?.eventLog.slice(-40).reverse() ?? [];

  return (
    <div className="lab-shell">
      <header className="lab-header">
        <div className="lab-brand">
          <img src={logoSymbolUrl} alt="AutoLab" />
          <span className="lab-brand-title">AutoLab</span>
          <span className="lab-brand-subtitle">
            {currentScenario ? currentScenario.name : 'No scenario loaded'}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="badge badge-info mono">
            Experiment {activeExperiment}
          </span>
          {currentScenario && (
            <span className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              Seed: {currentScenario.seed} · Duration: {currentScenario.durationSec}s
            </span>
          )}
        </div>
      </header>

      {errorMessage && (
        <div className="error-banner" role="alert">
          <span>{errorMessage}</span>
          <button type="button" className="btn btn-sm" onClick={clearError}>
            Dismiss
          </button>
        </div>
      )}

      <main className="lab-workspace">
        <ScenarioPromptBar />
        <NetworkCanvas />

        <aside className="lab-panel lab-panel-right">
          <div className="tab-bar">
            <button
              type="button"
              className={`tab-btn ${rightTab === 'analysis' ? 'active' : ''}`}
              onClick={() => setRightTab('analysis')}
            >
              Metrics & AI
            </button>
            <button
              type="button"
              className={`tab-btn ${rightTab === 'compare' ? 'active' : ''}`}
              onClick={() => setRightTab('compare')}
            >
              A/B Compare
            </button>
            <button
              type="button"
              className={`tab-btn ${rightTab === 'events' ? 'active' : ''}`}
              onClick={() => setRightTab('events')}
            >
              Events
            </button>
            <button
              type="button"
              className={`tab-btn ${rightTab === 'export' ? 'active' : ''}`}
              onClick={() => setRightTab('export')}
            >
              Export
            </button>
          </div>

          {rightTab === 'analysis' && (
            <>
              <MetricsPanel />
              <DiagnosisPanel />
            </>
          )}

          {rightTab === 'compare' && <ExperimentComparison />}

          {rightTab === 'events' && (
            <div className="section-card">
              <div className="section-title">
                <span>Event Log (Latest 40)</span>
                <span className="mono">
                  Total: {liveSnapshot?.eventLog.length ?? 0}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {recentEvents.length === 0 ? (
                  <div style={{ color: 'var(--text-secondary)', fontSize: 12 }}>
                    No events recorded yet.
                  </div>
                ) : (
                  recentEvents.map((ev) => (
                    <div
                      key={`${ev.timeMs}-${ev.seq}`}
                      className="mono"
                      style={{
                        fontSize: 11,
                        borderBottom: '1px solid var(--border-subtle)',
                        paddingBottom: 3,
                      }}
                    >
                      [{ev.timeMs}ms #{ev.seq}] {ev.eventType}{' '}
                      {ev.packetId ?? ''} {ev.nodeId ? `@${ev.nodeId}` : ''}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {rightTab === 'export' && <ExportControls />}
        </aside>
      </main>

      <SimulationControls />
    </div>
  );
};

export default App;

