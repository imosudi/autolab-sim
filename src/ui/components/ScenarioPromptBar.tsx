import React, { useMemo, useState } from 'react';
import {
  REFERENCE_PRESETS,
  type PresetCategory,
  type PresetEntry,
} from '../../core/examples';
import type { NetworkNode } from '../../core/schema';
import { useSimStore } from '../../store/useSimStore';
import { useApiHealth } from '../hooks/useApiHealth';
import { applyTieredLayout } from '../utils/layout';

export interface ScenarioPromptBarProps {
  promptInputRef?: React.RefObject<HTMLTextAreaElement | null>;
}

export const ScenarioPromptBar: React.FC<ScenarioPromptBarProps> = ({
  promptInputRef,
}) => {
  const [prompt, setPrompt] = useState('');
  const [selectedPreset, setSelectedPreset] = useState('');
  const [newNodeType, setNewNodeType] = useState<NetworkNode['type']>('iot_sensor');
  const [lossInput, setLossInput] = useState('0.25');
  const [bandwidthInput, setBandwidthInput] = useState('150');
  const [latencyInput, setLatencyInput] = useState('80');

  const { apiStatus, apiModel } = useApiHealth();
  const isCompiling = useSimStore((s) => s.isCompiling);
  const manualMode = useSimStore((s) => s.manualMode);
  const currentScenario = useSimStore((s) => s.currentScenario);
  const selectedNodeId = useSimStore((s) => s.selectedNodeId);
  const selectedEdgeId = useSimStore((s) => s.selectedEdgeId);
  const liveNodes = useSimStore((s) => s.liveNodes);
  const liveLinks = useSimStore((s) => s.liveLinks);
  const liveSnapshot = useSimStore((s) => s.liveSnapshot);

  const compileScenarioFromPrompt = useSimStore((s) => s.compileScenarioFromPrompt);
  const loadScenario = useSimStore((s) => s.loadScenario);
  const applyNodeLayout = useSimStore((s) => s.applyNodeLayout);
  const setManualMode = useSimStore((s) => s.setManualMode);
  const updateScenarioManual = useSimStore((s) => s.updateScenarioManual);
  const injectFault = useSimStore((s) => s.injectFault);

  const handleCompile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || isCompiling) return;
    const compiled = await compileScenarioFromPrompt(prompt);
    if (compiled) {
      setSelectedPreset('');
      applyNodeLayout(applyTieredLayout(compiled));
    }
  };

  const handleResetLayout = () => {
    if (!currentScenario) return;
    applyNodeLayout(applyTieredLayout(currentScenario));
  };

  const groupedPresets = useMemo(() => {
    const groups = new Map<PresetCategory, PresetEntry[]>();
    for (const entry of REFERENCE_PRESETS) {
      const list = groups.get(entry.category) ?? [];
      list.push(entry);
      groups.set(entry.category, list);
    }
    return [...groups.entries()];
  }, []);

  const handlePresetChange = (presetKey: string) => {
    setSelectedPreset(presetKey);
    const match = REFERENCE_PRESETS.find((entry) => entry.key === presetKey);
    if (match) {
      loadScenario(applyTieredLayout(structuredClone(match.scenario)), {
        experiment: 'A',
      });
    }
  };

  const handleAddNode = () => {
    if (!currentScenario) return;
    const idx = currentScenario.nodes.length + 1;
    const id = `${newNodeType.replace('_', '-')}-${idx}`;
    updateScenarioManual({
      ...currentScenario,
      nodes: [
        ...currentScenario.nodes,
        {
          id,
          label: `${newNodeType} ${idx}`,
          type: newNodeType,
          publishIntervalMs: newNodeType === 'iot_sensor' ? 500 : undefined,
          payloadBytes: 128,
          qos: 0,
          queueCapacity: 50,
          edgeFilterRatio: newNodeType === 'edge_gateway' ? 0.2 : 0,
          position: { x: 120 + (idx % 4) * 140, y: 120 + Math.floor(idx / 4) * 110 },
        },
      ],
    });
  };

  const handleDeleteSelectedNode = () => {
    if (!currentScenario || !selectedNodeId) return;
    updateScenarioManual({
      ...currentScenario,
      nodes: currentScenario.nodes.filter((n) => n.id !== selectedNodeId),
      links: currentScenario.links.filter(
        (l) => l.source !== selectedNodeId && l.target !== selectedNodeId,
      ),
      faults: currentScenario.faults.filter((f) => f.targetId !== selectedNodeId),
    });
  };

  const handleDeleteSelectedEdge = () => {
    if (!currentScenario || !selectedEdgeId) return;
    updateScenarioManual({
      ...currentScenario,
      links: currentScenario.links.filter((l) => l.id !== selectedEdgeId),
      faults: currentScenario.faults.filter((f) => f.targetId !== selectedEdgeId),
    });
  };

  const selectedNode = currentScenario?.nodes.find((n) => n.id === selectedNodeId) ?? null;
  const selectedLiveNode = selectedNodeId ? liveNodes[selectedNodeId] : undefined;
  const selectedNodeStats = selectedNodeId ? liveSnapshot?.nodeStats[selectedNodeId] : undefined;

  const selectedLink = currentScenario?.links.find((l) => l.id === selectedEdgeId) ?? null;
  const selectedLiveLink = selectedEdgeId ? liveLinks[selectedEdgeId] : undefined;

  const healthBadge = (() => {
    switch (apiStatus) {
      case 'configured':
        return <span className="badge badge-ok">Gemini Configured</span>;
      case 'not_configured':
        return <span className="badge badge-warn">Gemini Not Configured</span>;
      case 'unavailable':
        return <span className="badge badge-err">API Unavailable</span>;
      default:
        return <span className="badge badge-info">Checking API...</span>;
    }
  })();

  return (
    <aside className="lab-panel lab-panel-left">
      <div className="section-card">
        <div className="section-title">
          <span>Gemini API</span>
          {healthBadge}
        </div>
        {apiModel && (
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            Model: {apiModel}
          </div>
        )}
      </div>

      <form className="section-card" onSubmit={handleCompile}>
        <h3 className="section-title">Describe Scenario</h3>
        <textarea
          ref={promptInputRef}
          className="textarea"
          rows={3}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe an IoT network to simulate..."
          aria-label="Describe Scenario"
        />
        <button
          type="submit"
          className="btn btn-primary"
          disabled={isCompiling || !prompt.trim()}
        >
          {isCompiling ? 'Compiling Scenario...' : 'Compile with Gemini'}
        </button>
      </form>

      <div className="section-card">
        <h3 className="section-title">Reference Presets</h3>
        <select
          className="select"
          aria-label="Select preset scenario"
          value={selectedPreset}
          onChange={(e) => handlePresetChange(e.target.value)}
        >
          <option value="">Select a preset scenario...</option>
          {groupedPresets.map(([category, entries]) => (
            <optgroup key={category} label={category}>
              {entries.map((entry) => (
                <option key={entry.key} value={entry.key}>
                  {entry.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!currentScenario}
          onClick={handleResetLayout}
        >
          Reset Layout
        </button>
      </div>

      <div className="section-card">
        <div className="section-title">
          <span>Manual Topology Mode</span>
          <input
            type="checkbox"
            aria-label="Toggle Manual Mode"
            checked={manualMode}
            onChange={(e) => setManualMode(e.target.checked)}
          />
        </div>
        {manualMode && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <select
                className="select"
                aria-label="New node type"
                value={newNodeType}
                onChange={(e) => setNewNodeType(e.target.value as NetworkNode['type'])}
              >
                <option value="iot_sensor">iot_sensor</option>
                <option value="edge_gateway">edge_gateway</option>
                <option value="mqtt_broker">mqtt_broker</option>
                <option value="cloud_server">cloud_server</option>
              </select>
              <button type="button" className="btn btn-sm" onClick={handleAddNode}>
                Add Node
              </button>
            </div>
            {selectedNode && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleDeleteSelectedNode}
              >
                Delete Selected Node ({selectedNode.id})
              </button>
            )}
            {selectedLink && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={handleDeleteSelectedEdge}
              >
                Delete Selected Link ({selectedLink.id})
              </button>
            )}
          </div>
        )}
      </div>

      {selectedNode && (
        <div className="section-card" data-testid="node-fault-panel">
          <h3 className="section-title">
            <span>Node: {selectedNode.id}</span>
            <span className={`badge ${selectedLiveNode?.up ?? true ? 'badge-ok' : 'badge-err'}`}>
              {selectedLiveNode?.up ?? true ? 'UP' : 'DOWN'}
            </span>
          </h3>
          <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            Queue: {selectedLiveNode?.queuedCount ?? 0} / {selectedNode.queueCapacity}
            {selectedNodeStats && (
              <>
                <br />
                Gen: {selectedNodeStats.packetsGenerated} · Fwd: {selectedNodeStats.packetsForwarded} · Drop: {selectedNodeStats.packetsDropped}
              </>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={!(selectedLiveNode?.up ?? true)}
              onClick={() =>
                injectFault({ targetId: selectedNode.id, action: 'node_down' })
              }
            >
              Set Node Down
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={selectedLiveNode?.up ?? true}
              onClick={() =>
                injectFault({ targetId: selectedNode.id, action: 'node_up' })
              }
            >
              Restore Node
            </button>
          </div>
        </div>
      )}

      {selectedLink && (
        <div className="section-card" data-testid="link-fault-panel">
          <h3 className="section-title">
            <span>Link: {selectedLink.id}</span>
            <span className={`badge ${selectedLiveLink?.up ?? selectedLink.up ? 'badge-ok' : 'badge-err'}`}>
              {selectedLiveLink?.up ?? selectedLink.up ? 'UP' : 'DOWN'}
            </span>
          </h3>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={!(selectedLiveLink?.up ?? selectedLink.up)}
              onClick={() =>
                injectFault({ targetId: selectedLink.id, action: 'link_down' })
              }
            >
              Set Link Down
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={selectedLiveLink?.up ?? selectedLink.up}
              onClick={() =>
                injectFault({ targetId: selectedLink.id, action: 'link_up' })
              }
            >
              Restore Link
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 4 }}>
            <input
              className="input mono"
              aria-label="Packet loss value"
              value={lossInput}
              onChange={(e) => setLossInput(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const v = Number(lossInput);
                if (Number.isFinite(v) && v >= 0 && v <= 1) {
                  injectFault({
                    targetId: selectedLink.id,
                    action: 'set_packet_loss',
                    value: v,
                  });
                }
              }}
            >
              Set Loss
            </button>
            <input
              className="input mono"
              aria-label="Bandwidth kbps value"
              value={bandwidthInput}
              onChange={(e) => setBandwidthInput(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const v = Number(bandwidthInput);
                if (Number.isFinite(v) && v > 0) {
                  injectFault({
                    targetId: selectedLink.id,
                    action: 'set_bandwidth',
                    value: v,
                  });
                }
              }}
            >
              Set Kbps
            </button>
            <input
              className="input mono"
              aria-label="Latency ms value"
              value={latencyInput}
              onChange={(e) => setLatencyInput(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const v = Number(latencyInput);
                if (Number.isFinite(v) && v >= 0) {
                  injectFault({
                    targetId: selectedLink.id,
                    action: 'set_latency',
                    value: v,
                  });
                }
              }}
            >
              Set Latency
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};

