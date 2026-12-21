import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const APP_ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(APP_ROOT, 'data');
export const SCREENSHOTS_DIR = path.join(DATA_DIR, 'screenshots');
export const STORE_FILE = path.join(DATA_DIR, 'store.json');
export const DIST_DIR = path.join(APP_ROOT, 'dist');

export const HOST = '127.0.0.1';
export const PORT = Number(process.env.PORT) || 3847;

export const SCAN_ROOT = path.resolve(process.env.SCAN_ROOT || 'C:\\htdocs');

export const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.nuxt',
  '.output',
  '.svelte-kit',
  'vendor',
  '.cache',
  '.turbo',
  '.vite',
  '.parcel-cache',
  '__pycache__',
  '.venv',
  'venv',
  'coverage',
  '.idea',
  '.vscode',
  'tmp',
  'temp',
  '.temp',
  'logs',
  'bower_components',
  '.angular',
  '.expo',
  '.gradle',
  'target',
  'out',
]);

// Known XAMPP / infrastructure directories at C:\htdocs root that aren't user dev projects
export const DEFAULT_IGNORED_ROOT_DIRS = new Set([
  'project-hub',
  'dashboard',
  'img',
  'webalizer',
  'xampp',
]);

export const MAX_SCAN_DEPTH = 4;

export const PROJECT_MARKERS = [
  'package.json',
  'vite.config.js',
  'vite.config.ts',
  'vite.config.mjs',
  'vite.config.mts',
  'next.config.js',
  'next.config.mjs',
  'next.config.ts',
  'nuxt.config.ts',
  'nuxt.config.js',
  'angular.json',
  'svelte.config.js',
  'astro.config.mjs',
  'astro.config.js',
  'remix.config.js',
  'composer.json',
  'server.js',
  'server.ts',
  'server.mjs',
  'app.js',
  'index.html',
  'index.php',
];

function firstExisting(candidates) {
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function detectTools() {
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');

  const antigravityExe = firstExisting([
    path.join(localAppData, 'Programs', 'Antigravity IDE', 'Antigravity IDE.exe'),
    path.join(localAppData, 'Programs', 'Antigravity', 'Antigravity.exe'),
    path.join(localAppData, 'Antigravity', 'Antigravity.exe'),
    'C:\\Program Files\\Antigravity IDE\\Antigravity IDE.exe',
    'C:\\Program Files\\Antigravity\\Antigravity.exe',
  ]);

  const opencodeExe = firstExisting([
    path.join(localAppData, 'Programs', '@opencode-aidesktop', 'OpenCode.exe'),
    path.join(localAppData, 'Programs', 'OpenCode', 'OpenCode.exe'),
    path.join(appData, 'npm', 'opencode.cmd'),
    path.join(os.homedir(), '.opencode', 'bin', 'opencode.exe'),
  ]);

  const phpExe = firstExisting([
    'C:\\xampp\\php\\php.exe',
    'C:\\php\\php.exe',
    'C:\\laragon\\bin\\php\\php.exe',
  ]);

  const gitExe = firstExisting([
    'C:\\Program Files\\Git\\cmd\\git.exe',
    'C:\\Program Files (x86)\\Git\\cmd\\git.exe',
  ]) || 'git';

  // Find cached Playwright Chromium or system Chrome/Edge
  const msPlaywrightDir = path.join(localAppData, 'ms-playwright');
  let browserExe = null;
  if (fs.existsSync(msPlaywrightDir)) {
    try {
      const entries = fs
        .readdirSync(msPlaywrightDir)
        .filter((name) => name.startsWith('chromium-'))
        .sort()
        .reverse();
      for (const entry of entries) {
        const candidate = firstExisting([
          path.join(msPlaywrightDir, entry, 'chrome-win64', 'chrome.exe'),
          path.join(msPlaywrightDir, entry, 'chrome-win', 'chrome.exe'),
        ]);
        if (candidate) {
          browserExe = candidate;
          break;
        }
      }
    } catch {
      // Ignore read errors and fall through to system browser
    }
  }

  if (!browserExe) {
    browserExe = firstExisting([
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    ]);
  }

  return {
    antigravityExe,
    opencodeExe,
    phpExe,
    gitExe,
    browserExe,
  };
}
