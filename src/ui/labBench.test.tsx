import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runSimulation } from '../core/engine';
import {
  scenarioA_CongestedWifiGateway,
  scenarioB_MultiHopFailover,
} from '../core/examples';
import type { Scenario } from '../core/schema';
import type { CounterfactualPatch, DiagnosisResponse } from '../store/types';
import { buildExportBundle, useSimStore } from '../store/useSimStore';
import { App, DEMO_VIDEO_URL, REPO_URL } from './App';
import {
  AUTHOR_AFFILIATION,
  AUTHOR_LINKEDIN_URL,
  AUTHOR_NAME,
  WELCOME_DISMISSED_KEY,
} from './components/WelcomeModal';
import { applyTieredLayout } from './utils/layout';

function makeFastScenario(): Scenario {
  return {
    name: 'Fast UI Test Scenario',
    description: 'Two-node deterministic scenario for fast UI/store tests.',
    durationSec: 1,
    seed: 101,
    nodes: [
      {
        id: 'sensor-1',
        label: 'ESP32 Sensor 1',
        type: 'iot_sensor',
        publishIntervalMs: 500,
        payloadBytes: 128,
        qos: 0,
        queueCapacity: 20,
        edgeFilterRatio: 0,
        position: { x: 40, y: 80 },
      },
      {
        id: 'broker-1',
        label: 'MQTT Broker 1',
        type: 'mqtt_broker',
        payloadBytes: 128,
        qos: 0,
        queueCapacity: 50,
        edgeFilterRatio: 0,
        position: { x: 320, y: 80 },
      },
    ],
    links: [
      {
        id: 'link-1',
        source: 'sensor-1',
        target: 'broker-1',
        medium: 'wifi',
        latencyMs: 20,
        jitterMs: 0,
        packetLoss: 0,
        bandwidthKbps: 1000,
        up: true,
      },
    ],
    faults: [
      {
        id: 'sched-1',
        atTimeMs: 1500,
        targetId: 'link-1',
        action: 'set_latency',
        value: 50,
      },
    ],
  };
}

const mockDiagnosis: DiagnosisResponse = {
  rootCauses: [
    {
      id: 'RC-001',
      title: 'Wi-Fi link congestion',
      description: 'Observed elevated latency on link-1.',
      severity: 'medium',
      evidence: ['pdrPercent = 100.0', 'averageLatencyMs = 21.0'],
      affectedNodes: ['sensor-1'],
      affectedLinks: ['link-1'],
    },
  ],
  remediationSummary: 'Upgrade link-1 to ethernet with higher bandwidth.',
  counterfactualPatch: {
    nodes: [],
    links: [
      {
        id: 'link-1',
        source: 'sensor-1',
        target: 'broker-1',
        medium: 'ethernet',
        latencyMs: 5,
        jitterMs: 0,
        packetLoss: 0,
        bandwidthKbps: 5000,
        up: true,
      },
    ],
    faults: [],
    removeNodeIds: [],
    removeLinkIds: [],
    removeFaultIds: [],
  },
};

describe('Phase 3: Zustand Store, Simulation Integration & UI', () => {
  it('starts with a blank canvas and no scenario loaded', () => {
    const initial = useSimStore.getInitialState();
    expect(initial.currentScenario).toBeNull();
    expect(initial.scenarioA).toBeNull();
    expect(initial.scheduledFaults).toHaveLength(0);
    expect(Object.keys(initial.liveNodes)).toHaveLength(0);
  });

  beforeEach(() => {
    window.localStorage.setItem(WELCOME_DISMISSED_KEY, 'true');
    useSimStore.getState()._setControllerFactory(null);
    useSimStore.getState().loadScenario(makeFastScenario(), { experiment: 'A' });
    vi.restoreAllMocks();
  });

  it('Store: loads scenario, tracks speed, steps, injects live faults separately, and preserves Exp A on reset/patch', async () => {
    const store = useSimStore.getState();
    expect(store.currentScenario?.name).toBe('Fast UI Test Scenario');
    expect(store.scheduledFaults).toHaveLength(1);
    expect(store.injectedFaults).toHaveLength(0);

    // Step single event
    act(() => {
      store.stepSim();
    });
    expect(useSimStore.getState().simulationState).toBe('paused');
    expect(useSimStore.getState().virtualTimeMs).toBe(0);

    // Speed multiplier change
    act(() => {
      store.setSpeedMultiplier(5);
    });
    expect(useSimStore.getState().speedMultiplier).toBe(5);

    // Inject live fault separately from scheduled faults
    act(() => {
      useSimStore.getState().injectFault({
        targetId: 'link-1',
        action: 'set_packet_loss',
        value: 0.5,
      });
    });
    expect(useSimStore.getState().injectedFaults).toHaveLength(1);
    expect(useSimStore.getState().scheduledFaults).toHaveLength(1);

    // Run to completion for Experiment A
    act(() => {
      useSimStore.getState().runSim();
    });
    await waitFor(() => {
      expect(useSimStore.getState().activeExperimentA).not.toBeNull();
    });

    const expA = useSimStore.getState().activeExperimentA!;
    expect(expA.status).toBe('completed');
    expect(expA.metrics.pdrPercent).toBe(100);

    // Reset must NOT delete completed Experiment A
    act(() => {
      useSimStore.getState().resetSim();
    });
    expect(useSimStore.getState().simulationState).toBe('idle');
    expect(useSimStore.getState().virtualTimeMs).toBe(0);
    expect(useSimStore.getState().activeExperimentA).toEqual(expA);

    // Apply counterfactual patch -> creates Experiment B without mutating Experiment A
    const patch: CounterfactualPatch = mockDiagnosis.counterfactualPatch;
    act(() => {
      useSimStore.getState().applyCounterfactualPatch(patch);
    });
    expect(useSimStore.getState().activeExperiment).toBe('B');
    expect(useSimStore.getState().scenarioB?.links[0].medium).toBe('ethernet');
    expect(useSimStore.getState().activeExperimentA?.scenario.links[0].medium).toBe('wifi');

    // Run Experiment B
    act(() => {
      useSimStore.getState().runSim();
    });
    await waitFor(() => {
      expect(useSimStore.getState().activeExperimentB).not.toBeNull();
    });

    // Export bundle contains both experiments and CSV datasets
    const bundle = buildExportBundle(
      useSimStore.getState().activeExperimentA,
      useSimStore.getState().activeExperimentB,
      patch,
    );
    const parsedJson = JSON.parse(bundle.json);
    expect(parsedJson.experimentA.seed).toBe(101);
    expect(parsedJson.experimentB.seed).toBe(101);
    expect(bundle.csv.metrics).toContain('Fast UI Test Scenario');
    expect(bundle.csv.comparison).toContain('PDR (%)');
  });

  it('Integration: produces identical results across playback speeds', async () => {
    const scenario = makeFastScenario();
    const expected = runSimulation(scenario);

    useSimStore.getState().loadScenario(scenario, { experiment: 'A' });
    useSimStore.getState().setSpeedMultiplier('real-time');
    act(() => {
      useSimStore.getState().runSim();
    });
    await waitFor(
      () => {
        expect(useSimStore.getState().activeExperimentA).not.toBeNull();
      },
      { timeout: 4000 },
    );

    const actual = useSimStore.getState().activeExperimentA!;
    expect(actual.metrics.pdrPercent).toBe(expected.metrics.pdrPercent);
    expect(actual.metrics.totalGeneratedPackets).toBe(expected.metrics.totalGeneratedPackets);
    expect(actual.eventLog).toEqual(expected.eventLog);
  });

  it('UI: renders canvas, API health, presets, prompt compile, playback, diagnosis, A/B comparison, and export', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/api/health')) {
        return new Response(
          JSON.stringify({ status: 'ok', aiConfigured: true, model: 'gemini-3.5-flash-lite' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/compile')) {
        return new Response(
          JSON.stringify({ success: true, scenario: scenarioB_MultiHopFailover }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/diagnose')) {
        return new Response(
          JSON.stringify({ success: true, diagnosis: mockDiagnosis }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<App />);

    // API health badge
    await waitFor(() => {
      expect(screen.getByText('Gemini Configured')).toBeInTheDocument();
    });

    // Canvas & nodes rendered
    expect(screen.getByTestId('network-canvas')).toBeInTheDocument();
    expect(screen.getByTestId('rf-node-sensor-1')).toBeInTheDocument();
    expect(screen.getByTestId('rf-node-broker-1')).toBeInTheDocument();

    // Node selection opens contextual fault panel
    fireEvent.click(screen.getByTestId('rf-node-sensor-1'));
    expect(screen.getByTestId('node-fault-panel')).toBeInTheDocument();

    // Playback: run Experiment A to completion
    fireEvent.click(screen.getByRole('button', { name: '5×' }));
    fireEvent.click(screen.getByRole('button', { name: 'PLAY' }));
    await waitFor(
      () => {
        expect(screen.getByText('Final Measured')).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    // Diagnose with Gemini
    fireEvent.click(screen.getByRole('button', { name: 'Diagnose with Gemini' }));
    await waitFor(() => {
      expect(screen.getByText('Wi-Fi link congestion')).toBeInTheDocument();
    });

    // Apply Counterfactual Fix -> Spawn Experiment B
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Apply Counterfactual Fix → Spawn Experiment B',
      }),
    );
    expect(screen.getByText('Experiment B')).toBeInTheDocument();

    // Run Experiment B
    fireEvent.click(screen.getByRole('button', { name: 'PLAY' }));
    await waitFor(
      () => {
        expect(useSimStore.getState().activeExperimentB).not.toBeNull();
      },
      { timeout: 4000 },
    );

    // Switch to A/B Compare tab
    fireEvent.click(screen.getByRole('button', { name: 'A/B Compare' }));
    expect(screen.getByTestId('experiment-comparison')).toBeInTheDocument();
    expect(screen.getByText('Avg latency')).toBeInTheDocument();

    // Switch to Export tab
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(screen.getByTestId('export-controls')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export Complete JSON' })).toBeEnabled();

    // Preset selection lists all 12 presets and loads Scenario A + new presets cleanly
    const presetSelect = screen.getByLabelText('Select preset scenario') as HTMLSelectElement;
    // 1 placeholder + 12 presets = 13 options
    expect(presetSelect.options).toHaveLength(13);

    fireEvent.change(presetSelect, { target: { value: 'preset7_warehouse_tiebreak' } });
    expect(useSimStore.getState().currentScenario?.name).toBe(
      'Automated Warehouse Dual-Path Tie-Break',
    );
    expect(useSimStore.getState().currentScenario?.seed).toBe(512);
    expect(useSimStore.getState().currentScenario?.durationSec).toBe(75);

    fireEvent.change(presetSelect, { target: { value: 'scenarioA' } });
    expect(useSimStore.getState().currentScenario?.name).toBe(
      scenarioA_CongestedWifiGateway.name,
    );

    // Prompt submission calls /api/compile
    const promptInput = screen.getByPlaceholderText('Describe an IoT network to simulate...');
    fireEvent.change(promptInput, { target: { value: 'Build a failover topology' } });
    fireEvent.click(screen.getByRole('button', { name: 'Compile with Gemini' }));
    await waitFor(() => {
      expect(useSimStore.getState().currentScenario?.name).toBe(
        scenarioB_MultiHopFailover.name,
      );
    });
  });

  it('Layout: arranges 8 sensors, gateway, broker, and cloud into non-overlapping centred tiers', () => {
    const scenario: Scenario = {
      name: '8-Sensor Soil Moisture Edge Filtering',
      description: 'Eight soil moisture sensors with edge gateway, broker, and cloud.',
      durationSec: 30,
      seed: 42,
      nodes: [
        ...Array.from({ length: 8 }, (_, i) => ({
          id: `soil-${i + 1}`,
          label: `Soil Moisture ${i + 1}`,
          type: 'iot_sensor' as const,
          publishIntervalMs: 500,
          payloadBytes: 128,
          qos: 1 as const,
          queueCapacity: 30,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        })),
        {
          id: 'gw-soil',
          label: 'Field Edge Gateway',
          type: 'edge_gateway' as const,
          payloadBytes: 128,
          qos: 0 as const,
          queueCapacity: 40,
          edgeFilterRatio: 0.35,
          position: { x: 0, y: 0 },
        },
        {
          id: 'broker-agri',
          label: 'Agri MQTT Broker',
          type: 'mqtt_broker' as const,
          payloadBytes: 128,
          qos: 0 as const,
          queueCapacity: 80,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
        {
          id: 'cloud-agri',
          label: 'Agri Cloud Server',
          type: 'cloud_server' as const,
          payloadBytes: 128,
          qos: 0 as const,
          queueCapacity: 100,
          edgeFilterRatio: 0,
          position: { x: 0, y: 0 },
        },
      ],
      links: [],
      faults: [],
    };

    const laidOut = applyTieredLayout(scenario);
    const byId = new Map(laidOut.nodes.map((n) => [n.id, n.position]));

    // Column x spacing = 360px
    expect(byId.get('soil-1')!.x).toBe(60);
    expect(byId.get('gw-soil')!.x).toBe(420);
    expect(byId.get('broker-agri')!.x).toBe(780);
    expect(byId.get('cloud-agri')!.x).toBe(1140);

    // Row y spacing = 150px
    for (let i = 1; i < 8; i++) {
      expect(byId.get(`soil-${i + 1}`)!.y - byId.get(`soil-${i}`)!.y).toBe(150);
    }

    // Single-node tiers vertically centred against 8-row height ((7 * 150) / 2 = 525 -> 60 + 525 = 585)
    expect(byId.get('gw-soil')!.y).toBe(585);
    expect(byId.get('broker-agri')!.y).toBe(585);
    expect(byId.get('cloud-agri')!.y).toBe(585);
  });

  it('WelcomeModal & Header: handles first-visit persistence, Escape, Launch Example, Compile focus, About reopen, and external links', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({ status: 'ok', aiConfigured: true, model: 'gemini-3.5-flash-lite' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );

    // 1. First visit: modal appears automatically
    window.localStorage.removeItem(WELCOME_DISMISSED_KEY);
    const { unmount } = render(<App />);
    expect(screen.getByTestId('welcome-modal')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Built from scratch during the Build the Future with the Gemini API Hackathon/i,
      ),
    ).toBeInTheDocument();

    // Header links check
    const githubLink = screen.getByRole('link', { name: /GitHub/i });
    expect(githubLink).toHaveAttribute('href', REPO_URL);
    expect(githubLink).toHaveAttribute('target', '_blank');
    expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');

    const demoLink = screen.getByRole('link', { name: /Demo Video/i });
    expect(demoLink).toHaveAttribute('href', DEMO_VIDEO_URL);
    expect(demoLink).toHaveAttribute('target', '_blank');
    expect(demoLink).toHaveAttribute('rel', 'noopener noreferrer');

    // 2. Close button dismisses and persists preference
    fireEvent.click(screen.getByLabelText('Close welcome dialog'));
    expect(screen.queryByTestId('welcome-modal')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(WELCOME_DISMISSED_KEY)).toBe('true');

    // 3. Re-mount after dismissal: modal does not open automatically
    unmount();
    const view2 = render(<App />);
    expect(screen.queryByTestId('welcome-modal')).not.toBeInTheDocument();

    // 4. About button reopens modal on About & Author tab; User Guide tab renders explainer; Escape closes and preserves dismissal
    fireEvent.click(screen.getByRole('button', { name: /About/i }));
    expect(screen.getByTestId('welcome-modal')).toBeInTheDocument();
    const authorLink = screen.getByRole('link', { name: new RegExp(AUTHOR_NAME, 'i') });
    expect(authorLink).toHaveAttribute('href', AUTHOR_LINKEDIN_URL);
    expect(authorLink).toHaveAttribute('target', '_blank');
    expect(authorLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText(AUTHOR_AFFILIATION)).toBeInTheDocument();
    expect(screen.getByText('About AutoLab')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /User Guide/i }));
    expect(screen.getByText(/Create or Load a Scenario/i)).toBeInTheDocument();
    expect(screen.getByText(/Inject Live Faults/i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('welcome-modal')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(WELCOME_DISMISSED_KEY)).toBe('true');

    // 5. Compile with Gemini closes modal and focuses prompt textarea without calling /api/compile
    fireEvent.click(screen.getByRole('button', { name: /About/i }));
    fireEvent.click(screen.getByTestId('welcome-compile-btn'));
    expect(screen.queryByTestId('welcome-modal')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByLabelText('Describe Scenario'));

    // 6. Launch with Example Scenario closes modal, loads preset, and starts playback
    fireEvent.click(screen.getByRole('button', { name: /About/i }));
    fireEvent.click(screen.getByTestId('welcome-launch-btn'));
    expect(screen.queryByTestId('welcome-modal')).not.toBeInTheDocument();
    expect(useSimStore.getState().currentScenario?.name).toBe(
      scenarioA_CongestedWifiGateway.name,
    );
    expect(useSimStore.getState().simulationState).toBe('running');

    // Pause cleanly before teardown
    act(() => {
      useSimStore.getState().pauseSim();
    });

    // 7. Draggable vertical pane dividers resize and double-click reset cleanly
    const leftDivider = screen.getByTestId('left-pane-divider');
    const rightDivider = screen.getByTestId('right-pane-divider');
    expect(leftDivider).toHaveAttribute('aria-valuenow', '290');
    expect(rightDivider).toHaveAttribute('aria-valuenow', '360');

    fireEvent.keyDown(leftDivider, { key: 'ArrowRight' });
    expect(leftDivider).toHaveAttribute('aria-valuenow', '310');
    fireEvent.doubleClick(leftDivider);
    expect(leftDivider).toHaveAttribute('aria-valuenow', '290');

    fireEvent.keyDown(rightDivider, { key: 'ArrowLeft' });
    expect(rightDivider).toHaveAttribute('aria-valuenow', '380');
    fireEvent.doubleClick(rightDivider);
    expect(rightDivider).toHaveAttribute('aria-valuenow', '360');

    view2.unmount();
  });
});

