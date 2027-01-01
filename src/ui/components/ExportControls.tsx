import React from 'react';
import { useSimStore } from '../../store/useSimStore';

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const ExportControls: React.FC = () => {
  const activeExperimentA = useSimStore((s) => s.activeExperimentA);
  const activeExperimentB = useSimStore((s) => s.activeExperimentB);
  const exportExperimentResults = useSimStore((s) => s.exportExperimentResults);

  const hasData = activeExperimentA !== null || activeExperimentB !== null;

  const handleExportJson = () => {
    const bundle = exportExperimentResults('json');
    triggerDownload('autolab-experiment-results.json', bundle.json, 'application/json');
  };

  const handleExportCsv = (
    dataset: 'metrics' | 'packets' | 'events' | 'faults' | 'comparison',
  ) => {
    const bundle = exportExperimentResults('csv');
    triggerDownload(
      `autolab-${dataset}.csv`,
      bundle.csv[dataset],
      'text/csv;charset=utf-8',
    );
  };

  return (
    <div className="section-card" data-testid="export-controls">
      <h3 className="section-title">Export Results</h3>
      <button
        type="button"
        className="btn btn-primary"
        disabled={!hasData}
        onClick={handleExportJson}
      >
        Export Complete JSON
      </button>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!hasData}
          onClick={() => handleExportCsv('metrics')}
        >
          Metrics CSV
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!hasData}
          onClick={() => handleExportCsv('packets')}
        >
          Packets CSV
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!hasData}
          onClick={() => handleExportCsv('events')}
        >
          Events CSV
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!hasData}
          onClick={() => handleExportCsv('faults')}
        >
          Faults CSV
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={!activeExperimentA || !activeExperimentB}
          onClick={() => handleExportCsv('comparison')}
        >
          A/B Delta CSV
        </button>
      </div>
    </div>
  );
};

