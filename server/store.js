import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR, SCREENSHOTS_DIR, STORE_FILE } from './config.js';

const DEFAULT_STORE = {
  version: 1,
  lastScanAt: null,
  projects: [],
  metadata: {}, // keyed by projectId: { favorite, notes, tags, customName, lastOpenedAt, openCount, screenshotUpdatedAt, screenshotError }
  recentIds: [],
  settings: {
    theme: 'light',
    includeRootInfra: false,
    hideBackupsInAll: false,
  },
};

function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

class Store {
  constructor() {
    ensureDirs();
    this.data = this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(STORE_FILE)) {
        return structuredClone(DEFAULT_STORE);
      }
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STORE),
        ...parsed,
        settings: {
          ...DEFAULT_STORE.settings,
          ...(parsed.settings || {}),
        },
        metadata: parsed.metadata || {},
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds : [],
      };
    } catch (err) {
      console.error('[store] Failed to load store.json, starting fresh:', err.message);
      return structuredClone(DEFAULT_STORE);
    }
  }

  save() {
    ensureDirs();
    const tmpFile = `${STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.data, null, 2), 'utf8');
    fs.renameSync(tmpFile, STORE_FILE);
  }

  getProjects() {
    return this.data.projects;
  }

  getProjectById(id) {
    return this.data.projects.find((p) => p.id === id) || null;
  }

  setProjects(projects, scanTimestamp) {
    this.data.projects = projects;
    this.data.lastScanAt = scanTimestamp || new Date().toISOString();
    // Prune orphaned recentIds only if project no longer exists
    const validIds = new Set(projects.map((p) => p.id));
    this.data.recentIds = this.data.recentIds.filter((id) => validIds.has(id));
    this.save();
  }

  getMeta(id) {
    return (
      this.data.metadata[id] || {
        favorite: false,
        notes: '',
        tags: [],
        lastOpenedAt: null,
        openCount: 0,
        screenshotUpdatedAt: null,
        screenshotError: null,
      }
    );
  }

  updateMeta(id, patch) {
    const existing = this.getMeta(id);
    this.data.metadata[id] = {
      ...existing,
      ...patch,
    };
    this.save();
    return this.data.metadata[id];
  }

  recordOpened(id) {
    const now = new Date().toISOString();
    const existing = this.getMeta(id);
    this.data.metadata[id] = {
      ...existing,
      lastOpenedAt: now,
      openCount: (existing.openCount || 0) + 1,
    };
    this.data.recentIds = [id, ...this.data.recentIds.filter((x) => x !== id)].slice(0, 20);
    this.save();
    return this.data.metadata[id];
  }

  getSettings() {
    return this.data.settings;
  }

  updateSettings(patch) {
    this.data.settings = {
      ...this.data.settings,
      ...patch,
    };
    this.save();
    return this.data.settings;
  }

  getLastScanAt() {
    return this.data.lastScanAt;
  }

  getRecentIds() {
    return this.data.recentIds;
  }
}

export const store = new Store();
