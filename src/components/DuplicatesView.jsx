import { Info, FolderOpen, Code2, Play, GitBranch, Camera } from 'lucide-react';

function formatDate(iso) {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function DuplicatesView({
  groups,
  onSelectProject,
  onPreviewStart,
  onAction,
}) {
  if (!groups.length) {
    return (
      <div className="empty-state">
        <h3>No duplicate groups detected</h3>
        <p>All discovered projects currently have distinct names and package identifiers.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="dup-notice">
        <Info size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
        <span>
          Projects are grouped by normalized name, package metadata, and encoding-safe similarity.
          The most recently modified folder is marked <strong>Newest</strong>, but newer does not
          automatically mean better — compare Git history, file counts, and live previews before
          choosing.
        </span>
      </div>

      {groups.map((group) => (
        <section key={group.id} className="dup-group">
          <div className="dup-group-header">
            <div className="dup-group-title">
              <span>{group.label}</span>
              <span className="badge badge-warn">{group.count} versions</span>
            </div>
            <div className="dup-group-meta">
              <span>
                Files:{' '}
                <strong className="mono">
                  {group.fileCountRange.min === group.fileCountRange.max
                    ? group.fileCountRange.max
                    : `${group.fileCountRange.min}–${group.fileCountRange.max}`}
                </strong>
              </span>
              {group.hasBranchDifferences && <span className="badge">Different branches</span>}
              {group.hasGitDifferences && <span className="badge">Different commits</span>}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 64 }}>Shot</th>
                  <th>Folder &amp; Path</th>
                  <th>Modified</th>
                  <th>Files</th>
                  <th>Stack</th>
                  <th>Git branch / commit</th>
                  <th style={{ width: 165 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {group.projects.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.hasScreenshot && p.screenshotUrl ? (
                        <img
                          className="table-thumb"
                          src={p.screenshotUrl}
                          alt=""
                          style={{ cursor: 'pointer' }}
                          onClick={() => onSelectProject(p)}
                        />
                      ) : (
                        <div
                          className="table-thumb-empty"
                          style={{ cursor: 'pointer' }}
                          onClick={() => onSelectProject(p)}
                        >
                          <Camera size={12} />
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          style={{ fontWeight: 600, cursor: 'pointer' }}
                          onClick={() => onSelectProject(p)}
                        >
                          {p.name}
                        </span>
                        {p.isNewestInGroup && (
                          <span className="badge badge-accent">Newest</span>
                        )}
                        {p.isBackupHint && <span className="badge">Backup hint</span>}
                      </div>
                      <div className="mono" style={{ fontSize: 11, color: 'var(--fg-muted)' }}>
                        {p.relativePath}
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDate(p.lastModified)}</td>
                    <td className="mono">
                      {p.fileCount}
                      {p.truncatedCount ? '+' : ''}
                    </td>
                    <td>
                      <span className="badge">{p.framework}</span>
                    </td>
                    <td>
                      {p.git?.hasGit ? (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <GitBranch size={11} />
                            <span className="mono" style={{ fontSize: 11.5 }}>
                              {p.git.branch || 'detached'}
                            </span>
                            {p.git.lastCommitHash && (
                              <span className="badge mono" style={{ fontSize: 10.5 }}>
                                {p.git.lastCommitHash}
                              </span>
                            )}
                          </div>
                          {p.git.lastCommit && (
                            <div
                              style={{
                                fontSize: 11,
                                color: 'var(--fg-muted)',
                                maxWidth: 240,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {p.git.lastCommit}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: 'var(--fg-muted)' }}>No Git</span>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={!p.canInstantPreview}
                          onClick={() => onPreviewStart(p)}
                        >
                          <Play size={11} fill="currentColor" />
                          Preview
                        </button>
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
                ))}
              </tbody>
            </table>
          </div>

          {group.structureDifferences && group.structureDifferences.length > 0 && (
            <div className="dup-structure-diffs">
              <strong style={{ marginRight: 4 }}>Structure differs on:</strong>
              {group.structureDifferences.slice(0, 12).map((diff) => (
                <span key={diff.entry} className="badge mono" style={{ fontSize: 11 }}>
                  {diff.entry} ({diff.presentIn.length}/{group.count})
                </span>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
