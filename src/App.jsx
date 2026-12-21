import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  RefreshCw,
  LayoutGrid,
  List,
  Sun,
  Moon,
  Loader2,
} from 'lucide-react';
import { api } from './api.js';
import { Sidebar } from './components/Sidebar.jsx';
import { ProjectCard } from './components/ProjectCard.jsx';
import { ProjectTable } from './components/ProjectTable.jsx';
import { ProjectDetail } from './components/ProjectDetail.jsx';
import { DuplicatesView } from './components/DuplicatesView.jsx';
import { PreviewBanner } from './components/PreviewBanner.jsx';
import { ToastList } from './components/Toast.jsx';

export default function App() {
  const [projects, setProjects] = useState([]);
  const [duplicateGroups, setDuplicateGroups] = useState([]);
  const [recentIds, setRecentIds] = useState([]);
  const [preview, setPreview] = useState({ running: false, active: null });
  const [tools, setTools] = useState({});
  const [scanRoot, setScanRoot] = useState('C:\\htdocs');
  const [lastScanAt, setLastScanAt] = useState(null);

  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [capturingId, setCapturingId] = useState(null);

  const [view, setView] = useState('all'); // all | favorites | recent | duplicates | screenshots
  const [stackFilter, setStackFilter] = useState(null);
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('modified-desc'); // modified-desc | modified-asc | name-asc | files-desc
  const [layout, setLayout] = useState('grid'); // grid | table
  const [theme, setTheme] = useState(() => localStorage.getItem('ph-theme') || 'light');
  const [selectedId, setSelectedId] = useState(null);
  const [toasts, setToasts] = useState([]);

  const searchRef = useRef(null);

  const addToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('ph-theme', theme);
  }, [theme]);

  const applyPayload = useCallback((data) => {
    setProjects(data.projects || []);
    setDuplicateGroups(data.duplicateGroups || []);
    if (data.recentIds) setRecentIds(data.recentIds);
    if (data.preview) setPreview(data.preview);
    if (data.tools) setTools(data.tools);
    if (data.scanRoot) setScanRoot(data.scanRoot);
    if (data.lastScanAt) setLastScanAt(data.lastScanAt);
    if (data.settings?.theme && !localStorage.getItem('ph-theme')) {
      setTheme(data.settings.theme);
    }
  }, []);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.getProjects();
      applyPayload(data);
    } catch (err) {
      addToast(`Failed to load projects: ${err.message}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [applyPayload, addToast]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  // Keyboard shortcuts: "/" focuses search, "Escape" closes detail drawer
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape') {
        setSelectedId(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Poll preview status when a server is active
  useEffect(() => {
    if (!preview?.active) return undefined;
    const interval = setInterval(async () => {
      try {
        const status = await api.getPreviewStatus();
        setPreview(status);
      } catch {
        // ignore transient poll error
      }
    }, 2000);
    return () => clearInterval(interval);
  }, [preview?.active?.projectId]);

  async function handleScan() {
    setScanning(true);
    try {
      const data = await api.scan();
      applyPayload(data);
      addToast(
        `Scanned ${data.projects.length} projects in ${(data.scanDurationMs / 1000).toFixed(1)}s`,
        'success'
      );
    } catch (err) {
      addToast(`Scan failed: ${err.message}`, 'error');
    } finally {
      setScanning(false);
    }
  }

  async function handleToggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      await api.updateSettings({ theme: next });
    } catch {
      // localStorage already persisted
    }
  }

  async function handleToggleFavorite(project) {
    const next = !project.favorite;
    setProjects((prev) =>
      prev.map((p) => (p.id === project.id ? { ...p, favorite: next } : p))
    );
    try {
      await api.updateMeta(project.id, { favorite: next });
    } catch (err) {
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, favorite: !next } : p))
      );
      addToast(err.message, 'error');
    }
  }

  async function handleSaveNotes(project, notes) {
    setProjects((prev) =>
      prev.map((p) => (p.id === project.id ? { ...p, notes } : p))
    );
    try {
      await api.updateMeta(project.id, { notes });
      addToast('Notes saved', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleAction(project, action) {
    try {
      const res = await api.runAction(project.id, action);
      if (res.recentIds) setRecentIds(res.recentIds);
      const labels = {
        antigravity: 'Opened in Antigravity',
        opencode: 'Opened in OpenCode',
        explorer: 'Opened in Windows Explorer',
        browser: 'Opened in browser',
      };
      addToast(labels[action] || 'Action completed', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handlePreviewStart(project) {
    setPreview({
      running: true,
      active: {
        projectId: project.id,
        projectName: project.name,
        projectPath: project.path,
        mode: project.previewType,
        url: null,
        status: 'starting',
        commandLabel: project.startCommandLabel,
        logs: [],
      },
    });
    try {
      const status = await api.startPreview(project.id);
      setPreview(status);
      if (status.recentIds) setRecentIds(status.recentIds);
      if (status.active?.status === 'running') {
        addToast(`Live preview running at ${status.active.url}`, 'success');
        // Refresh project screenshot shortly after background capture
        setTimeout(async () => {
          try {
            const refreshed = await api.getProjects();
            applyPayload(refreshed);
          } catch {
            // ignore
          }
        }, 3200);
      } else if (status.active?.error) {
        addToast(status.active.error, 'error');
      }
    } catch (err) {
      addToast(err.message, 'error');
      const status = await api.getPreviewStatus().catch(() => ({ running: false, active: null }));
      setPreview(status);
    }
  }

  async function handlePreviewStop() {
    try {
      const status = await api.stopPreview();
      setPreview(status);
      addToast('Preview server stopped', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleCapture(projectOrId) {
    const id = typeof projectOrId === 'string' ? projectOrId : projectOrId.id;
    setCapturingId(id);
    try {
      const res = await api.captureScreenshot(id);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === id
            ? {
                ...p,
                hasScreenshot: true,
                screenshotUrl: res.screenshotUrl,
                screenshotUpdatedAt: res.screenshotUpdatedAt,
              }
            : p
        )
      );
      addToast('Homepage screenshot captured', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setCapturingId(null);
    }
  }

  const stackCounts = useMemo(() => {
    const map = new Map();
    for (const p of projects) {
      for (const s of p.stack || []) {
        map.set(s, (map.get(s) || 0) + 1);
      }
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [projects]);

  const counts = useMemo(
    () => ({
      all: projects.length,
      favorites: projects.filter((p) => p.favorite).length,
      recent: recentIds.length,
      duplicateGroups: duplicateGroups.length,
      screenshots: projects.filter((p) => p.hasScreenshot).length,
    }),
    [projects, recentIds, duplicateGroups]
  );

  const filteredProjects = useMemo(() => {
    let list = [...projects];

    if (view === 'favorites') {
      list = list.filter((p) => p.favorite);
    } else if (view === 'recent') {
      const order = new Map(recentIds.map((id, idx) => [id, idx]));
      list = list
        .filter((p) => order.has(p.id))
        .sort((a, b) => order.get(a.id) - order.get(b.id));
    } else if (view === 'screenshots') {
      list = list.filter((p) => p.hasScreenshot);
    }

    if (stackFilter) {
      list = list.filter((p) => (p.stack || []).includes(stackFilter));
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.path.toLowerCase().includes(q) ||
          (p.framework || '').toLowerCase().includes(q) ||
          (p.stack || []).some((s) => s.toLowerCase().includes(q)) ||
          (p.notes || '').toLowerCase().includes(q)
      );
    }

    if (view !== 'recent') {
      list.sort((a, b) => {
        if (sortBy === 'modified-desc') {
          return (Date.parse(b.lastModified || 0) || 0) - (Date.parse(a.lastModified || 0) || 0);
        }
        if (sortBy === 'modified-asc') {
          return (Date.parse(a.lastModified || 0) || 0) - (Date.parse(b.lastModified || 0) || 0);
        }
        if (sortBy === 'name-asc') {
          return a.name.localeCompare(b.name);
        }
        if (sortBy === 'files-desc') {
          return (b.fileCount || 0) - (a.fileCount || 0);
        }
        return 0;
      });
    }

    return list;
  }, [projects, view, stackFilter, search, sortBy, recentIds]);

  const filteredDuplicateGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return duplicateGroups;
    return duplicateGroups.filter(
      (g) =>
        g.label.toLowerCase().includes(q) ||
        g.projects.some(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.framework || '').toLowerCase().includes(q)
        )
    );
  }, [duplicateGroups, search]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedId) || null,
    [projects, selectedId]
  );

  const pageTitle =
    view === 'favorites'
      ? 'Favorites'
      : view === 'recent'
        ? 'Recently opened'
        : view === 'duplicates'
          ? 'Duplicate comparison'
          : view === 'screenshots'
            ? 'Captured screenshots'
            : stackFilter
              ? stackFilter
              : 'All projects';

  const activePreviewId = preview?.active?.projectId || null;
  const activePreviewStatus = preview?.active?.status || 'stopped';

  return (
    <div className="app-shell">
      <Sidebar
        view={view}
        onSelectView={setView}
        stackFilter={stackFilter}
        onSelectStack={setStackFilter}
        counts={counts}
        stacks={stackCounts}
        tools={tools}
        scanRoot={scanRoot}
      />

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <h1 className="page-title">{pageTitle}</h1>
            <span className="page-meta">
              {view === 'duplicates'
                ? `${filteredDuplicateGroups.length} groups`
                : `${filteredProjects.length} projects`}
              {lastScanAt &&
                ` · Scanned ${new Date(lastScanAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}`}
            </span>
          </div>

          <div className="topbar-actions">
            <div className="search-wrap">
              <Search size={14} className="search-icon" />
              <input
                ref={searchRef}
                type="text"
                className="search-input"
                placeholder="Search projects, stack, path… (/)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {search && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {view !== 'duplicates' && view !== 'recent' && (
              <select
                className="select"
                aria-label="Sort projects"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="modified-desc">Newest modified</option>
                <option value="modified-asc">Oldest modified</option>
                <option value="name-asc">Name (A–Z)</option>
                <option value="files-desc">Most files</option>
              </select>
            )}

            {view !== 'duplicates' && (
              <div className="segmented" role="group" aria-label="View layout">
                <button
                  type="button"
                  className={layout === 'grid' ? 'active' : ''}
                  title="Gallery grid"
                  aria-label="Gallery grid"
                  onClick={() => setLayout('grid')}
                >
                  <LayoutGrid size={14} />
                </button>
                <button
                  type="button"
                  className={layout === 'table' ? 'active' : ''}
                  title="List table"
                  aria-label="List table"
                  onClick={() => setLayout('table')}
                >
                  <List size={14} />
                </button>
              </div>
            )}

            <button
              type="button"
              className="btn"
              disabled={scanning}
              onClick={handleScan}
              title="Rescan C:\htdocs"
            >
              {scanning ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <RefreshCw size={14} />
              )}
              {scanning ? 'Scanning…' : 'Rescan'}
            </button>

            <button
              type="button"
              className="btn btn-icon"
              onClick={handleToggleTheme}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          </div>
        </header>

        <section className="content">
          {loading ? (
            <div className="skeleton-grid">
              {Array.from({ length: 8 }).map((_, i) => (
                <div key={i} className="skeleton-card">
                  <div className="skeleton-shimmer" />
                </div>
              ))}
            </div>
          ) : view === 'duplicates' ? (
            <DuplicatesView
              groups={filteredDuplicateGroups}
              onSelectProject={(p) => setSelectedId(p.id)}
              onPreviewStart={handlePreviewStart}
              onAction={handleAction}
            />
          ) : filteredProjects.length === 0 ? (
            <div className="empty-state">
              <h3>No matching projects</h3>
              <p>
                {search || stackFilter
                  ? 'Try clearing your search query or stack filter.'
                  : view === 'favorites'
                    ? 'Star any project card to pin it here.'
                    : view === 'recent'
                      ? 'Projects you open or preview will appear here.'
                      : view === 'screenshots'
                        ? 'Click "Capture homepage" on a project card or start a Live Preview to save real screenshots.'
                        : 'No projects were discovered in C:\\htdocs.'}
              </p>
              {(search || stackFilter) && (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setSearch('');
                    setStackFilter(null);
                  }}
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : layout === 'grid' ? (
            <div className="project-grid">
              {filteredProjects.map((project) => (
                <ProjectCard
                  key={project.id}
                  project={project}
                  isSelected={selectedId === project.id}
                  isPreviewActive={activePreviewId === project.id}
                  previewStatus={activePreviewStatus}
                  isCapturing={capturingId === project.id}
                  onSelect={(p) => setSelectedId(p.id)}
                  onToggleFavorite={handleToggleFavorite}
                  onPreviewStart={handlePreviewStart}
                  onPreviewStop={handlePreviewStop}
                  onCapture={handleCapture}
                  onAction={handleAction}
                />
              ))}
            </div>
          ) : (
            <ProjectTable
              projects={filteredProjects}
              activePreviewId={activePreviewId}
              previewStatus={activePreviewStatus}
              onSelect={(p) => setSelectedId(p.id)}
              onToggleFavorite={handleToggleFavorite}
              onPreviewStart={handlePreviewStart}
              onPreviewStop={handlePreviewStop}
              onAction={handleAction}
            />
          )}
        </section>
      </main>

      {selectedProject && (
        <ProjectDetail
          project={selectedProject}
          isPreviewActive={activePreviewId === selectedProject.id}
          previewStatus={activePreviewStatus}
          isCapturing={capturingId === selectedProject.id}
          onClose={() => setSelectedId(null)}
          onToggleFavorite={handleToggleFavorite}
          onSaveNotes={handleSaveNotes}
          onPreviewStart={handlePreviewStart}
          onPreviewStop={handlePreviewStop}
          onCapture={handleCapture}
          onAction={handleAction}
          onJumpToDuplicates={() => setView('duplicates')}
        />
      )}

      <PreviewBanner
        preview={preview}
        isCapturing={capturingId === activePreviewId}
        onStop={handlePreviewStop}
        onOpenBrowser={(id) => {
          const p = projects.find((x) => x.id === id);
          if (p) handleAction(p, 'browser');
        }}
        onCapture={(id) => handleCapture(id)}
      />

      <ToastList toasts={toasts} />
    </div>
  );
}
