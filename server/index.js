import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  DIST_DIR,
  HOST,
  PORT,
  SCAN_ROOT,
  SCREENSHOTS_DIR,
  detectTools,
} from './config.js';
import { store } from './store.js';
import { scanProjects } from './scanner.js';
import { buildDuplicateGroups } from './duplicates.js';
import { previewManager } from './preview.js';
import {
  captureStaticProjectScreenshot,
  captureUrlScreenshot,
  closeBrowser,
  hasScreenshot,
} from './screenshot.js';
import {
  openInAntigravity,
  openInBrowser,
  openInExplorer,
  openInOpenCode,
} from './actions.js';

const app = express();
app.use(express.json({ limit: '1mb' }));

// Localhost-only safety header
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// Serve real captured screenshots
app.use(
  '/screenshots',
  express.static(SCREENSHOTS_DIR, {
    maxAge: 0,
    etag: true,
    fallthrough: false,
  })
);

function enrichProjects(rawProjects) {
  const { groups, projectToGroup } = buildDuplicateGroups(rawProjects);
  const previewStatus = previewManager.getStatus();

  const projects = rawProjects.map((p) => {
    const meta = store.getMeta(p.id);
    const screenshotExists = hasScreenshot(p.id);
    const dup = projectToGroup[p.id] || null;
    const isPreviewActive =
      previewStatus.active && previewStatus.active.projectId === p.id;

    return {
      ...p,
      favorite: Boolean(meta.favorite),
      notes: meta.notes || '',
      tags: meta.tags || [],
      lastOpenedAt: meta.lastOpenedAt || null,
      openCount: meta.openCount || 0,
      hasScreenshot: screenshotExists,
      screenshotUrl: screenshotExists
        ? `/screenshots/${p.id}.png?v=${encodeURIComponent(meta.screenshotUpdatedAt || '1')}`
        : null,
      screenshotUpdatedAt: meta.screenshotUpdatedAt || null,
      screenshotError: meta.screenshotError || null,
      duplicateGroup: dup,
      previewStatus: isPreviewActive ? previewStatus.active.status : 'stopped',
      previewUrl: isPreviewActive ? previewStatus.active.url : null,
    };
  });

  // Enrich duplicate group entries too
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const enrichedGroups = groups.map((g) => ({
    ...g,
    projects: g.projects.map((gp) => ({
      ...(projectMap.get(gp.id) || gp),
      isNewestInGroup: gp.isNewestInGroup,
    })),
  }));

  return { projects, duplicateGroups: enrichedGroups, preview: previewStatus };
}

async function performScan() {
  const settings = store.getSettings();
  const result = await scanProjects({ includeRootInfra: Boolean(settings.includeRootInfra) });
  store.setProjects(result.projects, result.scannedAt);
  return result;
}

app.get('/api/health', (req, res) => {
  const tools = detectTools();
  res.json({
    ok: true,
    node: process.version,
    scanRoot: SCAN_ROOT,
    tools: {
      antigravity: Boolean(tools.antigravityExe),
      opencode: Boolean(tools.opencodeExe),
      php: Boolean(tools.phpExe),
      browser: Boolean(tools.browserExe),
      git: Boolean(tools.gitExe),
    },
  });
});

app.get('/api/projects', async (req, res) => {
  try {
    let rawProjects = store.getProjects();
    if (rawProjects.length === 0 && !store.getLastScanAt()) {
      await performScan();
      rawProjects = store.getProjects();
    }
    const enriched = enrichProjects(rawProjects);
    res.json({
      ...enriched,
      recentIds: store.getRecentIds(),
      lastScanAt: store.getLastScanAt(),
      scanRoot: SCAN_ROOT,
      settings: store.getSettings(),
      tools: detectTools(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/scan', async (req, res) => {
  try {
    if (typeof req.body?.includeRootInfra === 'boolean') {
      store.updateSettings({ includeRootInfra: req.body.includeRootInfra });
    }
    const result = await performScan();
    const enriched = enrichProjects(result.projects);
    res.json({
      ...enriched,
      scanDurationMs: result.scanDurationMs,
      recentIds: store.getRecentIds(),
      lastScanAt: result.scannedAt,
      scanRoot: SCAN_ROOT,
      settings: store.getSettings(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/projects/:id/meta', (req, res) => {
  const project = store.getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  const patch = {};
  if (typeof req.body.favorite === 'boolean') patch.favorite = req.body.favorite;
  if (typeof req.body.notes === 'string') patch.notes = req.body.notes.slice(0, 10000);
  if (Array.isArray(req.body.tags)) {
    patch.tags = req.body.tags
      .filter((t) => typeof t === 'string')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 20);
  }

  const updated = store.updateMeta(project.id, patch);
  res.json({ id: project.id, metadata: updated });
});

app.post('/api/projects/:id/action', async (req, res) => {
  const project = store.getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  const { action } = req.body || {};
  try {
    let result;
    if (action === 'explorer') {
      result = await openInExplorer(project.path);
    } else if (action === 'antigravity') {
      result = await openInAntigravity(project.path);
    } else if (action === 'opencode') {
      result = await openInOpenCode(project.path);
    } else if (action === 'browser') {
      const status = previewManager.getStatus();
      const targetUrl =
        status.active && status.active.projectId === project.id && status.active.url
          ? status.active.url
          : null;
      if (!targetUrl) {
        return res.status(400).json({ error: 'Start Preview first to open this project in your browser.' });
      }
      result = await openInBrowser(targetUrl);
    } else {
      return res.status(400).json({ error: `Unknown action: ${action}` });
    }

    store.recordOpened(project.id);
    res.json({
      ok: true,
      ...result,
      recentIds: store.getRecentIds(),
      lastOpenedAt: store.getMeta(project.id).lastOpenedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/preview/status', (req, res) => {
  res.json(previewManager.getStatus());
});

app.post('/api/projects/:id/preview/start', async (req, res) => {
  const project = store.getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  try {
    const status = await previewManager.start(project);
    store.recordOpened(project.id);

    // If server came up cleanly, automatically capture its real homepage screenshot in the background
    if (status.active && status.active.status === 'running' && status.active.url) {
      captureUrlScreenshot(project.id, status.active.url)
        .then((shot) => {
          store.updateMeta(project.id, {
            screenshotUpdatedAt: shot.capturedAt,
            screenshotError: null,
          });
        })
        .catch((err) => {
          store.updateMeta(project.id, {
            screenshotError: err.message,
          });
        });
    }

    res.json({
      ...status,
      recentIds: store.getRecentIds(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message, ...previewManager.getStatus() });
  }
});

app.post('/api/preview/stop', async (req, res) => {
  try {
    const result = await previewManager.stop();
    res.json({ ok: true, ...result, ...previewManager.getStatus() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/projects/:id/screenshot', async (req, res) => {
  const project = store.getProjectById(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found.' });

  try {
    const status = previewManager.getStatus();
    let shot;
    if (status.active && status.active.projectId === project.id && status.active.status === 'running') {
      shot = await captureUrlScreenshot(project.id, status.active.url);
    } else {
      shot = await captureStaticProjectScreenshot(project);
    }

    store.updateMeta(project.id, {
      screenshotUpdatedAt: shot.capturedAt,
      screenshotError: null,
    });

    res.json({
      ok: true,
      projectId: project.id,
      screenshotUrl: `/screenshots/${project.id}.png?v=${encodeURIComponent(shot.capturedAt)}`,
      screenshotUpdatedAt: shot.capturedAt,
    });
  } catch (err) {
    store.updateMeta(project.id, { screenshotError: err.message });
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/settings', (req, res) => {
  const patch = {};
  if (req.body.theme === 'light' || req.body.theme === 'dark') {
    patch.theme = req.body.theme;
  }
  if (typeof req.body.includeRootInfra === 'boolean') {
    patch.includeRootInfra = req.body.includeRootInfra;
  }
  if (typeof req.body.hideBackupsInAll === 'boolean') {
    patch.hideBackupsInAll = req.body.hideBackupsInAll;
  }
  const settings = store.updateSettings(patch);
  res.json({ settings });
});

// Serve production React build
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/screenshots/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Graceful shutdown stops any running preview server and Playwright browser
async function shutdown() {
  await previewManager.stop().catch(() => {});
  await closeBrowser().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

app.listen(PORT, HOST, () => {
  console.log(`Project Hub running at http://${HOST}:${PORT}`);
  console.log(`Approved scan root: ${SCAN_ROOT}`);
});
