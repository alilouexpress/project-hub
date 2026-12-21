import { useEffect, useState } from 'react';
import {
  X,
  Play,
  Square,
  ExternalLink,
  FolderOpen,
  Code2,
  Terminal,
  Camera,
  Star,
  Loader2,
  GitBranch,
  Copy,
} from 'lucide-react';

function formatFullDate(iso) {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function ProjectDetail({
  project,
  isPreviewActive,
  previewStatus,
  isCapturing,
  onClose,
  onToggleFavorite,
  onSaveNotes,
  onPreviewStart,
  onPreviewStop,
  onCapture,
  onAction,
  onJumpToDuplicates,
}) {
  const [notes, setNotes] = useState(project.notes || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNotes(project.notes || '');
  }, [project.id, project.notes]);

  const isRunning = isPreviewActive && previewStatus === 'running';
  const isStarting = isPreviewActive && previewStatus === 'starting';

  async function handleSaveNotes() {
    if (notes === (project.notes || '')) return;
    setSaving(true);
    try {
      await onSaveNotes(project, notes);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={project.name}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-header">
          <div style={{ minWidth: 0 }}>
            <h2 className="drawer-title">{project.name}</h2>
            <div className="mono" style={{ fontSize: 11.5, color: 'var(--fg-muted)', marginTop: 4 }}>
              {project.path}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-icon btn-sm"
              aria-label="Toggle favorite"
              style={{ color: project.favorite ? 'var(--warning)' : undefined }}
              onClick={() => onToggleFavorite(project)}
            >
              <Star size={14} fill={project.favorite ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className="btn btn-icon btn-sm"
              aria-label="Close details"
              onClick={onClose}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <div className="drawer-shot">
            {project.hasScreenshot && project.screenshotUrl ? (
              <img src={project.screenshotUrl} alt={`Homepage of ${project.name}`} />
            ) : (
              <div style={{ textAlign: 'center', color: 'var(--fg-muted)', padding: 16 }}>
                <Camera size={24} strokeWidth={1.5} style={{ marginBottom: 6 }} />
                <div style={{ fontSize: 12.5 }}>No homepage screenshot captured yet.</div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {isRunning || isStarting ? (
              <button type="button" className="btn btn-danger" onClick={onPreviewStop}>
                <Square size={13} fill="currentColor" />
                Stop Server
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!project.canInstantPreview}
                onClick={() => onPreviewStart(project)}
              >
                <Play size={13} fill="currentColor" />
                Start Preview
              </button>
            )}

            <button
              type="button"
              className="btn"
              disabled={isCapturing}
              onClick={() => onCapture(project)}
            >
              {isCapturing ? <Loader2 size={13} className="spin" /> : <Camera size={13} />}
              {project.hasScreenshot ? 'Recapture' : 'Capture screenshot'}
            </button>

            {isRunning && (
              <button
                type="button"
                className="btn"
                onClick={() => onAction(project, 'browser')}
              >
                <ExternalLink size={13} />
                Open in browser
              </button>
            )}
          </div>

          {project.previewNote && (
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--warning-soft)',
                color: 'var(--warning)',
                fontSize: 12,
              }}
            >
              {project.previewNote}
            </div>
          )}

          {project.duplicateGroup && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 12.5,
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Copy size={14} color="var(--warning)" />
                <span>
                  Related to <strong>{project.duplicateGroup.count - 1}</strong> other{' '}
                  {project.duplicateGroup.label} folder(s)
                </span>
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onClose();
                  onJumpToDuplicates();
                }}
              >
                Compare
              </button>
            </div>
          )}

          <div>
            <div className="drawer-section-label">Open with</div>
            <div className="drawer-actions-grid">
              <button
                type="button"
                className="btn"
                onClick={() => onAction(project, 'antigravity')}
              >
                <Code2 size={14} />
                Antigravity
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => onAction(project, 'opencode')}
              >
                <Terminal size={14} />
                OpenCode
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => onAction(project, 'explorer')}
              >
                <FolderOpen size={14} />
                Windows Explorer
              </button>
              <button
                type="button"
                className="btn"
                disabled={!isRunning}
                title={isRunning ? 'Open live preview in browser' : 'Start preview first'}
                onClick={() => onAction(project, 'browser')}
              >
                <ExternalLink size={14} />
                Browser
              </button>
            </div>
          </div>

          <div>
            <div className="drawer-section-label">Project details</div>
            <div className="kv-grid">
              <span className="kv-label">Framework</span>
              <span className="kv-val">{project.framework}</span>

              <span className="kv-label">Stack</span>
              <span className="kv-val">
                <div className="stack-row">
                  {(project.stack || []).map((s) => (
                    <span key={s} className="badge">
                      {s}
                    </span>
                  ))}
                </div>
              </span>

              <span className="kv-label">Start command</span>
              <span className="kv-val mono" style={{ fontSize: 12 }}>
                {project.startCommandLabel || 'None detected'}
              </span>

              <span className="kv-label">Last modified</span>
              <span className="kv-val">{formatFullDate(project.lastModified)}</span>

              <span className="kv-label">Files</span>
              <span className="kv-val mono">
                {project.fileCount}
                {project.truncatedCount ? '+' : ''}
              </span>

              <span className="kv-label">Git</span>
              <span className="kv-val">
                {project.git?.hasGit ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <GitBranch size={12} />
                      <span className="mono">{project.git.branch || 'detached'}</span>
                      {project.git.lastCommitHash && (
                        <span className="badge mono">{project.git.lastCommitHash}</span>
                      )}
                    </span>
                    {project.git.lastCommit && (
                      <span style={{ fontSize: 12, color: 'var(--fg-secondary)' }}>
                        {project.git.lastCommit}
                      </span>
                    )}
                  </div>
                ) : (
                  <span style={{ color: 'var(--fg-muted)' }}>No Git repository</span>
                )}
              </span>

              {project.screenshotUpdatedAt && (
                <>
                  <span className="kv-label">Screenshot</span>
                  <span className="kv-val">{formatFullDate(project.screenshotUpdatedAt)}</span>
                </>
              )}
            </div>
          </div>

          {project.topLevel && project.topLevel.length > 0 && (
            <div>
              <div className="drawer-section-label">Top-level structure</div>
              <div className="file-list">
                {project.topLevel.map((entry) => (
                  <span key={entry} className="badge mono" style={{ fontSize: 11 }}>
                    {entry}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <div
              className="drawer-section-label"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
            >
              <span>Notes</span>
              {saving && <span style={{ fontWeight: 400 }}>Saving…</span>}
            </div>
            <textarea
              className="notes-textarea"
              placeholder="Write local notes about this version, credentials location, status, or why it matters…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={handleSaveNotes}
            />
          </div>
        </div>
      </aside>
    </div>
  );
}
