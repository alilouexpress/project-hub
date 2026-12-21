import {
  Play,
  Square,
  Star,
  FolderOpen,
  ExternalLink,
  Camera,
  Loader2,
  Copy,
  Code2,
} from 'lucide-react';

function formatRelativeDate(iso) {
  if (!iso) return 'Unknown date';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown date';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ProjectCard({
  project,
  isSelected,
  isPreviewActive,
  previewStatus,
  isCapturing,
  onSelect,
  onToggleFavorite,
  onPreviewStart,
  onPreviewStop,
  onCapture,
  onAction,
}) {
  const isRunning = isPreviewActive && previewStatus === 'running';
  const isStarting = isPreviewActive && previewStatus === 'starting';

  return (
    <article
      className={`card ${isSelected ? 'selected' : ''} ${isRunning ? 'preview-running' : ''}`}
    >
      <div className="card-preview" onClick={() => onSelect(project)}>
        {project.hasScreenshot && project.screenshotUrl ? (
          <img
            src={project.screenshotUrl}
            alt={`Homepage screenshot of ${project.name}`}
            loading="lazy"
          />
        ) : (
          <div className="card-preview-empty">
            <Camera size={20} strokeWidth={1.5} />
            <span style={{ fontSize: 12, fontWeight: 500 }}>No screenshot yet</span>
            <span className="card-preview-empty-code">{project.framework}</span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={isCapturing}
              onClick={(e) => {
                e.stopPropagation();
                onCapture(project);
              }}
            >
              {isCapturing ? <Loader2 size={13} className="spin" /> : <Camera size={13} />}
              {isCapturing ? 'Capturing…' : 'Capture homepage'}
            </button>
          </div>
        )}

        <div className="card-overlay-top">
          <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
            {isRunning && (
              <span className="status-pill running">
                <span className="dot ok" />
                Live
              </span>
            )}
            {isStarting && (
              <span className="status-pill starting">
                <Loader2 size={11} className="spin" />
                Starting
              </span>
            )}
            {!isRunning && !isStarting && project.duplicateGroup && (
              <span
                className="status-pill duplicate"
                title={`Part of duplicate group "${project.duplicateGroup.label}" (${project.duplicateGroup.count} folders)`}
              >
                <Copy size={10} />
                {project.duplicateGroup.count} versions
              </span>
            )}
          </div>

          <button
            type="button"
            className={`fav-btn ${project.favorite ? 'active' : ''}`}
            aria-label={project.favorite ? 'Remove from favorites' : 'Add to favorites'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(project);
            }}
          >
            <Star size={13} fill={project.favorite ? 'currentColor' : 'none'} />
          </button>
        </div>
      </div>

      <div className="card-body">
        <div className="card-head">
          <h3 className="card-title" title={project.name} onClick={() => onSelect(project)}>
            {project.name}
          </h3>
        </div>

        <div className="card-path" title={project.path}>
          {project.relativePath || project.path}
        </div>

        <div className="stack-row">
          {(project.stack || [project.framework]).slice(0, 4).map((item) => (
            <span key={item} className="badge">
              {item}
            </span>
          ))}
          {!project.hasNodeModules &&
            ['vite', 'next', 'node-script', 'express'].includes(project.previewType) && (
              <span className="badge badge-warn" title={project.previewNote || 'node_modules missing'}>
                No deps
              </span>
            )}
        </div>

        <div className="card-meta-row">
          <span title={project.lastModified || ''}>
            Updated {formatRelativeDate(project.lastModified)}
          </span>
          <span className="mono" style={{ fontSize: 11 }}>
            {project.fileCount}
            {project.truncatedCount ? '+' : ''} files
          </span>
        </div>

        <div className="card-actions">
          {isRunning || isStarting ? (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => onPreviewStop()}
            >
              <Square size={12} fill="currentColor" />
              Stop
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={!project.canInstantPreview}
              title={project.previewNote || `Start preview (${project.startCommandLabel || 'server'})`}
              onClick={() => onPreviewStart(project)}
            >
              <Play size={12} fill="currentColor" />
              Preview
            </button>
          )}

          {isRunning && project.previewUrl && (
            <button
              type="button"
              className="btn btn-sm"
              title="Open in browser"
              onClick={() => onAction(project, 'browser')}
            >
              <ExternalLink size={12} />
            </button>
          )}

          <div className="card-actions-right">
            <button
              type="button"
              className="btn btn-sm btn-icon btn-ghost"
              title="Open in Antigravity"
              aria-label="Open in Antigravity"
              onClick={() => onAction(project, 'antigravity')}
            >
              <Code2 size={14} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-icon btn-ghost"
              title="Open folder in Explorer"
              aria-label="Open folder in Explorer"
              onClick={() => onAction(project, 'explorer')}
            >
              <FolderOpen size={14} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
