import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Info, PlayCircle } from 'lucide-react';
import logoSymbolUrl from '../../branding/identity/logo-symbol.svg';
import { REFERENCE_PRESETS } from '../core/examples';
import { useSimStore } from '../store/useSimStore';
import { DiagnosisPanel } from './components/DiagnosisPanel';
import { ExperimentComparison } from './components/ExperimentComparison';
import { ExportControls } from './components/ExportControls';
import { MetricsPanel } from './components/MetricsPanel';
import { NetworkCanvas } from './components/NetworkCanvas';
import { ScenarioPromptBar } from './components/ScenarioPromptBar';
import { SimulationControls } from './components/SimulationControls';
import {
  WelcomeModal,
  isWelcomeDismissed,
  markWelcomeDismissed,
  type WelcomeModalTab,
} from './components/WelcomeModal';
import { applyTieredLayout } from './utils/layout';
import './styles/lab-bench.css';

export const REPO_URL = 'https://github.com/imosudi/autolab-sim';
export const DEMO_VIDEO_URL = 'https://example.com/autolab-demo';

const DEFAULT_LEFT_WIDTH = 290;
const MIN_LEFT_WIDTH = 220;
const MAX_LEFT_WIDTH = 480;

const DEFAULT_RIGHT_WIDTH = 360;
const MIN_RIGHT_WIDTH = 260;
const MAX_RIGHT_WIDTH = 560;

const MIN_CANVAS_WIDTH = 320;
const DIVIDER_WIDTH = 5;

type RightTab = 'analysis' | 'compare' | 'events' | 'export';

export const App: React.FC = () => {
  const [rightTab, setRightTab] = useState<RightTab>('analysis');
  const [welcomeOpen, setWelcomeOpen] = useState<boolean>(() => !isWelcomeDismissed());
  const [welcomeTab, setWelcomeTab] = useState<WelcomeModalTab>('overview');
  const [leftPaneWidth, setLeftPaneWidth] = useState<number>(DEFAULT_LEFT_WIDTH);
  const [rightPaneWidth, setRightPaneWidth] = useState<number>(DEFAULT_RIGHT_WIDTH);
  const [activeDivider, setActiveDivider] = useState<'left' | 'right' | null>(null);
  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!activeDivider) return;

    const handlePointerMove = (event: PointerEvent): void => {
      const workspace = workspaceRef.current;
      if (!workspace) return;
      const rect = workspace.getBoundingClientRect();

      if (activeDivider === 'left') {
        const maxAllowed = Math.min(
          MAX_LEFT_WIDTH,
          rect.width - rightPaneWidth - MIN_CANVAS_WIDTH - DIVIDER_WIDTH * 2,
        );
        const clamped = Math.max(
          MIN_LEFT_WIDTH,
          Math.min(Math.max(MIN_LEFT_WIDTH, maxAllowed), Math.round(event.clientX - rect.left)),
        );
        setLeftPaneWidth(clamped);
      } else {
        const maxAllowed = Math.min(
          MAX_RIGHT_WIDTH,
          rect.width - leftPaneWidth - MIN_CANVAS_WIDTH - DIVIDER_WIDTH * 2,
        );
        const clamped = Math.max(
          MIN_RIGHT_WIDTH,
          Math.min(Math.max(MIN_RIGHT_WIDTH, maxAllowed), Math.round(rect.right - event.clientX)),
        );
        setRightPaneWidth(clamped);
      }
    };

    const handlePointerUp = (): void => {
      setActiveDivider(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [activeDivider, leftPaneWidth, rightPaneWidth]);

  const currentScenario = useSimStore((s) => s.currentScenario);
  const activeExperiment = useSimStore((s) => s.activeExperiment);
  const errorMessage = useSimStore((s) => s.errorMessage);
  const clearError = useSimStore((s) => s.clearError);
  const setError = useSimStore((s) => s.setError);
  const loadScenario = useSimStore((s) => s.loadScenario);
  const runSim = useSimStore((s) => s.runSim);
  const liveSnapshot = useSimStore((s) => s.liveSnapshot);

  const handleDismissWelcome = useCallback(() => {
    markWelcomeDismissed();
    setWelcomeOpen(false);
  }, []);

  const handleLaunchExample = useCallback(() => {
    markWelcomeDismissed();
    setWelcomeOpen(false);
    try {
      const defaultPreset = REFERENCE_PRESETS[0];
      if (!defaultPreset) {
        setError('No reference preset is available to launch.');
        return;
      }
      loadScenario(applyTieredLayout(structuredClone(defaultPreset.scenario)), {
        experiment: 'A',
      });
      runSim();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to initialise the example simulation.',
      );
    }
  }, [loadScenario, runSim, setError]);

  const handleCompileWithGemini = useCallback(() => {
    markWelcomeDismissed();
    setWelcomeOpen(false);
    promptTextareaRef.current?.focus();
  }, []);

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
        <div className="lab-header-right">
          <span className="badge badge-info mono">
            Experiment {activeExperiment}
          </span>
          {currentScenario && (
            <span className="mono lab-header-meta">
              Seed: {currentScenario.seed} · Duration: {currentScenario.durationSec}s
            </span>
          )}
          <nav className="lab-header-links" aria-label="Application utilities">
            <button
              type="button"
              className="header-util-btn"
              onClick={() => {
                setWelcomeTab('about');
                setWelcomeOpen(true);
              }}
            >
              <Info size={13} />
              <span className="header-util-label">About</span>
            </button>
            <a
              className="header-util-btn"
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={13} />
              <span className="header-util-label">GitHub</span>
            </a>
            <a
              className="header-util-btn"
              href={DEMO_VIDEO_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <PlayCircle size={13} />
              <span className="header-util-label">Demo Video</span>
            </a>
          </nav>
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

      <main
        ref={workspaceRef}
        className={`lab-workspace${activeDivider ? ' resizing' : ''}`}
        style={{
          gridTemplateColumns: `${leftPaneWidth}px ${DIVIDER_WIDTH}px 1fr ${DIVIDER_WIDTH}px ${rightPaneWidth}px`,
        }}
      >
        <ScenarioPromptBar promptInputRef={promptTextareaRef} />

        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize left scenario panel"
          aria-valuenow={leftPaneWidth}
          aria-valuemin={MIN_LEFT_WIDTH}
          aria-valuemax={MAX_LEFT_WIDTH}
          tabIndex={0}
          title="Drag to resize left panel (double-click to reset)"
          data-testid="left-pane-divider"
          className={`pane-divider${activeDivider === 'left' ? ' dragging' : ''}`}
          onPointerDown={(e) => {
            e.preventDefault();
            setActiveDivider('left');
          }}
          onDoubleClick={() => setLeftPaneWidth(DEFAULT_LEFT_WIDTH)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              setLeftPaneWidth((w) => Math.min(MAX_LEFT_WIDTH, w + 20));
            } else if (e.key === 'ArrowLeft') {
              setLeftPaneWidth((w) => Math.max(MIN_LEFT_WIDTH, w - 20));
            }
          }}
        />

        <NetworkCanvas />

        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize right analysis panel"
          aria-valuenow={rightPaneWidth}
          aria-valuemin={MIN_RIGHT_WIDTH}
          aria-valuemax={MAX_RIGHT_WIDTH}
          tabIndex={0}
          title="Drag to resize right panel (double-click to reset)"
          data-testid="right-pane-divider"
          className={`pane-divider${activeDivider === 'right' ? ' dragging' : ''}`}
          onPointerDown={(e) => {
            e.preventDefault();
            setActiveDivider('right');
          }}
          onDoubleClick={() => setRightPaneWidth(DEFAULT_RIGHT_WIDTH)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              setRightPaneWidth((w) => Math.min(MAX_RIGHT_WIDTH, w + 20));
            } else if (e.key === 'ArrowRight') {
              setRightPaneWidth((w) => Math.max(MIN_RIGHT_WIDTH, w - 20));
            }
          }}
        />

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

      <WelcomeModal
        isOpen={welcomeOpen}
        initialTab={welcomeTab}
        onDismiss={handleDismissWelcome}
        onLaunchExample={handleLaunchExample}
        onCompileWithGemini={handleCompileWithGemini}
      />
    </div>
  );
};

export default App;

