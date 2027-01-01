import {
  createSimulationSession,
  type EventLogEntry,
  type SimulationSession,
} from '../../core/engine';
import type { Scenario } from '../../core/schema';
import type {
  SpeedMultiplier,
  WorkerInboundMessage,
  WorkerOutboundMessage,
} from '../../store/types';

let session: SimulationSession | null = null;
let currentScenario: Scenario | null = null;
let speed: SpeedMultiplier = 1;
let running = false;
let playbackCursorMs = 0;
let timerId: ReturnType<typeof setTimeout> | null = null;

function post(msg: WorkerOutboundMessage): void {
  self.postMessage(msg);
}

function clearLoopTimer(): void {
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
}

/**
 * Computes simulated milliseconds advanced per wall-clock tick (30 ms).
 * Playback speed only governs wall-clock pacing, never simulation mathematics.
 */
function simMsPerTick(mode: SpeedMultiplier): number {
  switch (mode) {
    case 'real-time':
      return 30;
    case 1:
      return 300;
    case 2:
      return 600;
    case 5:
      return 1500;
  }
}

function emitCompletion(activeSession: SimulationSession): void {
  running = false;
  clearLoopTimer();
  const result = activeSession.getResult();
  post({
    type: 'COMPLETE',
    result,
    liveNodes: activeSession.getLiveNodeStates(),
    liveLinks: activeSession.getLiveLinkStates(),
  });
}

function scheduleNextBatch(): void {
  clearLoopTimer();
  if (!running || !session) {
    return;
  }

  const activeSession = session;
  if (activeSession.isFinished()) {
    emitCompletion(activeSession);
    return;
  }

  const budgetMs = simMsPerTick(speed);
  playbackCursorMs = Math.min(
    activeSession.durationMs,
    Math.max(playbackCursorMs, activeSession.getVirtualTimeMs()) + budgetMs,
  );
  const targetSimMs = playbackCursorMs;
  const emittedEvents: EventLogEntry[] = [];

  // Process events up to targetSimMs in bounded batches so the worker remains responsive to pause/faults.
  let stepsInBatch = 0;
  const maxStepsPerBatch = 2000;

  while (
    !activeSession.isFinished() &&
    stepsInBatch < maxStepsPerBatch
  ) {
    const nextTime = activeSession.peekNextTimeMs();
    if (nextTime === undefined || nextTime > targetSimMs) {
      break;
    }
    const stepRes = activeSession.step();
    if (stepRes.emittedEvents.length > 0) {
      emittedEvents.push(...stepRes.emittedEvents);
    }
    stepsInBatch++;
  }

  if (activeSession.isFinished()) {
    post({
      type: 'TICK',
      virtualTimeMs: activeSession.getVirtualTimeMs(),
      emittedEvents,
      liveNodes: activeSession.getLiveNodeStates(),
      liveLinks: activeSession.getLiveLinkStates(),
      snapshot: activeSession.getSnapshot(),
    });
    emitCompletion(activeSession);
    return;
  }

  post({
    type: 'TICK',
    virtualTimeMs: targetSimMs,
    emittedEvents,
    liveNodes: activeSession.getLiveNodeStates(),
    liveLinks: activeSession.getLiveLinkStates(),
    snapshot: activeSession.getSnapshot(),
  });

  timerId = setTimeout(scheduleNextBatch, 30);
}

self.onmessage = (event: MessageEvent<WorkerInboundMessage>): void => {
  const msg = event.data;

  try {
    switch (msg.type) {
      case 'INIT': {
        clearLoopTimer();
        running = false;
        playbackCursorMs = 0;
        currentScenario = msg.scenario;
        speed = msg.speed;
        session = createSimulationSession(msg.scenario);
        post({
          type: 'INITIALISED',
          virtualTimeMs: session.getVirtualTimeMs(),
          durationMs: session.durationMs,
          liveNodes: session.getLiveNodeStates(),
          liveLinks: session.getLiveLinkStates(),
          snapshot: session.getSnapshot(),
        });
        break;
      }

      case 'RUN': {
        if (!session) {
          throw new Error('Simulation session has not been initialised.');
        }
        running = true;
        scheduleNextBatch();
        break;
      }

      case 'PAUSE': {
        running = false;
        clearLoopTimer();
        break;
      }

      case 'RESUME': {
        if (!session) {
          throw new Error('Simulation session has not been initialised.');
        }
        if (!session.isFinished()) {
          running = true;
          scheduleNextBatch();
        }
        break;
      }

      case 'STEP': {
        if (!session) {
          throw new Error('Simulation session has not been initialised.');
        }
        running = false;
        clearLoopTimer();
        const stepRes = session.step();
        playbackCursorMs = stepRes.virtualTimeMs;
        post({
          type: 'STEPPED',
          virtualTimeMs: stepRes.virtualTimeMs,
          finished: stepRes.finished,
          emittedEvents: stepRes.emittedEvents,
          liveNodes: session.getLiveNodeStates(),
          liveLinks: session.getLiveLinkStates(),
          snapshot: session.getSnapshot(),
        });
        if (stepRes.finished) {
          emitCompletion(session);
        }
        break;
      }

      case 'INJECT_FAULT': {
        if (!session) {
          throw new Error('Simulation session has not been initialised.');
        }
        const emittedEvents = session.injectLiveFault(msg.fault);
        post({
          type: 'FAULT_APPLIED',
          virtualTimeMs: session.getVirtualTimeMs(),
          emittedEvents,
          liveNodes: session.getLiveNodeStates(),
          liveLinks: session.getLiveLinkStates(),
          snapshot: session.getSnapshot(),
        });
        break;
      }

      case 'SET_SPEED': {
        speed = msg.speed;
        break;
      }

      case 'RESET': {
        clearLoopTimer();
        running = false;
        playbackCursorMs = 0;
        if (currentScenario) {
          session = createSimulationSession(currentScenario);
          post({
            type: 'INITIALISED',
            virtualTimeMs: session.getVirtualTimeMs(),
            durationMs: session.durationMs,
            liveNodes: session.getLiveNodeStates(),
            liveLinks: session.getLiveLinkStates(),
            snapshot: session.getSnapshot(),
          });
        }
        break;
      }
    }
  } catch (err) {
    running = false;
    clearLoopTimer();
    post({
      type: 'ERROR',
      message: err instanceof Error ? err.message : 'Simulation worker error.',
    });
  }
};

