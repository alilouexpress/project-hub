import {
  LayoutGrid,
  Star,
  Clock,
  Copy,
  Layers,
  FolderGit2,
  Camera,
} from 'lucide-react';

export function Sidebar({
  view,
  onSelectView,
  stackFilter,
  onSelectStack,
  counts,
  stacks,
  tools,
  scanRoot,
}) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          <Layers size={16} strokeWidth={2} />
        </div>
        <div>
          <div className="brand-title">Project Hub</div>
          <div className="brand-sub">{scanRoot}</div>
        </div>
      </div>

      <nav className="nav-section" aria-label="Views">
        <div className="nav-section-title">Workspace</div>
        <button
          type="button"
          className={`nav-item ${view === 'all' && !stackFilter ? 'active' : ''}`}
          onClick={() => {
            onSelectView('all');
            onSelectStack(null);
          }}
        >
          <span className="nav-item-left">
            <LayoutGrid size={15} strokeWidth={1.75} />
            <span>All projects</span>
          </span>
          <span className="nav-count">{counts.all}</span>
        </button>

        <button
          type="button"
          className={`nav-item ${view === 'favorites' ? 'active' : ''}`}
          onClick={() => {
            onSelectView('favorites');
            onSelectStack(null);
          }}
        >
          <span className="nav-item-left">
            <Star size={15} strokeWidth={1.75} />
            <span>Favorites</span>
          </span>
          <span className="nav-count">{counts.favorites}</span>
        </button>

        <button
          type="button"
          className={`nav-item ${view === 'recent' ? 'active' : ''}`}
          onClick={() => {
            onSelectView('recent');
            onSelectStack(null);
          }}
        >
          <span className="nav-item-left">
            <Clock size={15} strokeWidth={1.75} />
            <span>Recently opened</span>
          </span>
          <span className="nav-count">{counts.recent}</span>
        </button>

        <button
          type="button"
          className={`nav-item ${view === 'duplicates' ? 'active' : ''}`}
          onClick={() => {
            onSelectView('duplicates');
            onSelectStack(null);
          }}
        >
          <span className="nav-item-left">
            <Copy size={15} strokeWidth={1.75} />
            <span>Duplicates</span>
          </span>
          <span className="nav-count">{counts.duplicateGroups}</span>
        </button>

        <button
          type="button"
          className={`nav-item ${view === 'screenshots' ? 'active' : ''}`}
          onClick={() => {
            onSelectView('screenshots');
            onSelectStack(null);
          }}
        >
          <span className="nav-item-left">
            <Camera size={15} strokeWidth={1.75} />
            <span>With screenshots</span>
          </span>
          <span className="nav-count">{counts.screenshots}</span>
        </button>
      </nav>

      {stacks.length > 0 && (
        <nav className="nav-section" aria-label="Stacks">
          <div className="nav-section-title">Stack</div>
          {stacks.slice(0, 8).map(([stack, count]) => (
            <button
              key={stack}
              type="button"
              className={`nav-item ${stackFilter === stack ? 'active' : ''}`}
              onClick={() => {
                onSelectView('all');
                onSelectStack(stackFilter === stack ? null : stack);
              }}
            >
              <span className="nav-item-left">
                <FolderGit2 size={14} strokeWidth={1.75} />
                <span>{stack}</span>
              </span>
              <span className="nav-count">{count}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="sidebar-footer">
        <div>Local environment</div>
        <div className="tool-status-row">
          <span className="tool-dot" title="Antigravity IDE">
            <span className={`dot ${tools?.antigravityExe ? 'ok' : 'warn'}`} />
            Antigravity
          </span>
          <span className="tool-dot" title="OpenCode">
            <span className={`dot ${tools?.opencodeExe ? 'ok' : 'warn'}`} />
            OpenCode
          </span>
          <span className="tool-dot" title="PHP CLI">
            <span className={`dot ${tools?.phpExe ? 'ok' : 'warn'}`} />
            PHP
          </span>
          <span className="tool-dot" title="Playwright / Chromium">
            <span className={`dot ${tools?.browserExe ? 'ok' : 'warn'}`} />
            Browser
          </span>
        </div>
      </div>
    </aside>
  );
}
