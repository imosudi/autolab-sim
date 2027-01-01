import React from 'react';
import type { SpeedMultiplier } from '../../store/types';
import { useSimStore } from '../../store/useSimStore';
import { useSimulationPlayback } from '../hooks/useSimulationPlayback';
import { FaultTimeline } from './FaultTimeline';

const SPEEDS: SpeedMultiplier[] = [1, 2, 5, 'real-time'];

export const SimulationControls: React.FC = () => {
  const {
    simulationState,
    speedMultiplier,
    progressPercent,
    formattedClock,
    formattedDuration,
    runSim,
    pauseSim,
    resumeSim,
    stepSim,
    resetSim,
    setSpeedMultiplier,
  } = useSimulationPlayback();

  const currentScenario = useSimStore((s) => s.currentScenario);
  const activeExperiment = useSimStore((s) => s.activeExperiment);
  const scenarioB = useSimStore((s) => s.scenarioB);
  const switchExperiment = useSimStore((s) => s.switchExperiment);

  return (
    <footer className="lab-bottom-bar">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {simulationState === 'idle' && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!currentScenario}
              onClick={runSim}
            >
              PLAY
            </button>
          )}
          {simulationState === 'running' && (
            <button type="button" className="btn btn-sm" onClick={pauseSim}>
              PAUSE
            </button>
          )}
          {simulationState === 'paused' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={resumeSim}>
              RESUME
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            disabled={!currentScenario || simulationState === 'running'}
            onClick={stepSim}
          >
            STEP
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!currentScenario}
            onClick={resetSim}
          >
            RESET
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>Speed:</span>
          {SPEEDS.map((mode) => (
            <button
              key={String(mode)}
              type="button"
              className={`btn btn-sm ${speedMultiplier === mode ? 'btn-primary' : ''}`}
              onClick={() => setSpeedMultiplier(mode)}
            >
              {mode === 'real-time' ? 'REAL-TIME' : `${mode}×`}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className={`btn btn-sm ${activeExperiment === 'A' ? 'btn-primary' : ''}`}
              onClick={() => switchExperiment('A')}
            >
              Exp A
            </button>
            <button
              type="button"
              className={`btn btn-sm ${activeExperiment === 'B' ? 'btn-primary' : ''}`}
              disabled={!scenarioB}
              onClick={() => switchExperiment('B')}
            >
              Exp B
            </button>
          </div>
          <div className="mono" data-testid="virtual-clock" style={{ fontSize: 12 }}>
            CLOCK: {formattedClock} / {formattedDuration}
          </div>
        </div>
      </div>

      <div
        style={{
          height: 4,
          background: 'var(--bg-shell)',
          borderRadius: 2,
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: `${progressPercent}%`,
            height: '100%',
            background: 'var(--accent-cyan)',
            transition: 'width 0.1s linear',
          }}
        />
      </div>

      <FaultTimeline />
    </footer>
  );
};

