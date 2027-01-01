import { useSimStore } from '../../store/useSimStore';

export function formatClockMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const remMs = Math.floor(ms % 1000);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  return `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}.${pad3(remMs)}`;
}

export function useSimulationPlayback() {
  const simulationState = useSimStore((s) => s.simulationState);
  const speedMultiplier = useSimStore((s) => s.speedMultiplier);
  const virtualTimeMs = useSimStore((s) => s.virtualTimeMs);
  const durationMs = useSimStore((s) => s.durationMs);
  const runSim = useSimStore((s) => s.runSim);
  const pauseSim = useSimStore((s) => s.pauseSim);
  const resumeSim = useSimStore((s) => s.resumeSim);
  const stepSim = useSimStore((s) => s.stepSim);
  const resetSim = useSimStore((s) => s.resetSim);
  const setSpeedMultiplier = useSimStore((s) => s.setSpeedMultiplier);

  const progressPercent =
    durationMs > 0 ? Math.min(100, (virtualTimeMs / durationMs) * 100) : 0;

  return {
    simulationState,
    speedMultiplier,
    virtualTimeMs,
    durationMs,
    progressPercent,
    formattedClock: formatClockMs(virtualTimeMs),
    formattedDuration: formatClockMs(durationMs),
    runSim,
    pauseSim,
    resumeSim,
    stepSim,
    resetSim,
    setSpeedMultiplier,
  };
}

