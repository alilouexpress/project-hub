import { Play, Square, Star, FolderOpen, Camera, Copy, Code2 } from 'lucide-react';

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function ProjectTable({
  projects,
  activePreviewId,
  previewStatus,
  onSelect,
  onToggleFavorite,
  onPreviewStart,
  onPreviewStop,
  onAction,
}) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th style={{ width: 68 }}>Preview</th>
            <th>Project</th>
            <th>Stack</th>
            <th>Modified</th>
            <th>Files</th>
            <th>Git</th>
            <th>Status</th>
            <th style={{ width: 170 }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => {
            const isActive = activePreviewId === p.id;
            const isRunning = isActive && previewStatus === 'running';
            const isStarting = isActive && previewStatus === 'starting';

            return (
              <tr key={p.id}>
                <td>
                  {p.hasScreenshot && p.screenshotUrl ? (
                    <img
                      className="table-thumb"
                      src={p.screenshotUrl}
                      alt=""
                      onClick={() => onSelect(p)}
                      style={{ cursor: 'pointer' }}
                    />
                  ) : (
                    <div
                      className="table-thumb-empty"
                      onClick={() => onSelect(p)}
                      style={{ cursor: 'pointer' }}
                    >
                      <Camera size={13} />
                    </div>
                  )}
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        color: p.favorite ? 'var(--warning)' : 'var(--fg-muted)',
                      }}
                      onClick={() => onToggleFavorite(p)}
                      aria-label="Toggle favorite"
                    >
                      <Star size={13} fill={p.favorite ? 'currentColor' : 'none'} />
                    </button>
                    <div>
                      <div
                        style={{ fontWeight: 600, cursor: 'pointer' }}
                        onClick={() => onSelect(p)}
                      >
                        {p.name}
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>
                        {p.relativePath}
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  <div className="stack-row">
                    {(p.stack || [p.framework]).slice(0, 3).map((s) => (
                      <span key={s} className="badge">
                        {s}
                      </span>
                    ))}
                  </div>
                </td>
                <td style={{ whiteSpace: 'nowrap', color: 'var(--fg-secondary)' }}>
                  {formatDate(p.lastModified)}
                </td>
                <td className="mono" style={{ color: 'var(--fg-secondary)' }}>
                  {p.fileCount}
                  {p.truncatedCount ? '+' : ''}
                </td>
                <td>
                  {p.git?.hasGit ? (
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--fg-secondary)' }}>
                      {p.git.branch || 'detached'}
                    </span>
                  ) : (
                    <span style={{ color: 'var(--fg-muted)' }}>—</span>
                  )}
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {isRunning && <span className="badge badge-success">Live</span>}
                    {isStarting && <span className="badge badge-accent">Starting</span>}
                    {p.duplicateGroup && (
                      <span className="badge badge-warn">
                        <Copy size={10} /> {p.duplicateGroup.count}
                      </span>
                    )}
                    {!isRunning && !isStarting && !p.duplicateGroup && (
                      <span style={{ color: 'var(--fg-muted)', fontSize: 12 }}>Idle</span>
                    )}
                  </div>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    {isRunning || isStarting ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={onPreviewStop}
                      >
                        <Square size={11} fill="currentColor" />
                        Stop
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!p.canInstantPreview}
                        onClick={() => onPreviewStart(p)}
                      >
                        <Play size={11} fill="currentColor" />
                        Preview
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      title="Open in Antigravity"
                      onClick={() => onAction(p, 'antigravity')}
                    >
                      <Code2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      title="Open in Explorer"
                      onClick={() => onAction(p, 'explorer')}
                    >
                      <FolderOpen size={13} />
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
