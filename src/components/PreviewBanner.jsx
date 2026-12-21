import { useState } from 'react';
import {
  Square,
  ExternalLink,
  Camera,
  Terminal,
  Loader2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export function PreviewBanner({ preview, isCapturing, onStop, onOpenBrowser, onCapture }) {
  const [showLogs, setShowLogs] = useState(false);

  if (!preview?.active) return null;
  const active = preview.active;
  const isRunning = active.status === 'running';
  const isStarting = active.status === 'starting';
  const isError = active.status === 'error';

  return (
    <div className="preview-banner" role="region" aria-label="Active preview server">
      <div className="preview-banner-bar">
        <div className="preview-banner-info">
          <span
            className={`dot ${isRunning ? 'ok' : isStarting ? 'warn' : 'err'}`}
            style={{ width: 8, height: 8, flexShrink: 0 }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="preview-banner-title">{active.projectName}</span>
              <span className="badge">{active.commandLabel || active.mode}</span>
              {isStarting && (
                <span className="badge badge-accent">
                  <Loader2 size={11} className="spin" />
                  Starting server…
                </span>
              )}
              {isError && (
                <span className="badge badge-warn">{active.error || 'Server error'}</span>
              )}
            </div>
            {active.url && isRunning && (
              <a
                className="preview-banner-url"
                href={active.url}
                target="_blank"
                rel="noreferrer"
              >
                {active.url}
              </a>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isRunning && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                disabled={isCapturing}
                onClick={() => onCapture(active.projectId)}
              >
                {isCapturing ? <Loader2 size={12} className="spin" /> : <Camera size={12} />}
                Recapture
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onOpenBrowser(active.projectId)}
              >
                <ExternalLink size={12} />
                Open in browser
              </button>
            </>
          )}

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowLogs((v) => !v)}
          >
            <Terminal size={12} />
            Logs
            {showLogs ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>

          <button type="button" className="btn btn-sm btn-danger" onClick={onStop}>
            <Square size={11} fill="currentColor" />
            Stop Server
          </button>
        </div>
      </div>

      {showLogs && (
        <div className="preview-logs">
          {active.logs && active.logs.length > 0
            ? active.logs.join('\n')
            : 'No log output yet.'}
        </div>
      )}
    </div>
  );
}
