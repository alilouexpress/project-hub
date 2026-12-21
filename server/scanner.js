import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  DEFAULT_IGNORED_ROOT_DIRS,
  EXCLUDED_DIRS,
  MAX_SCAN_DEPTH,
  PROJECT_MARKERS,
  SCAN_ROOT,
  detectTools,
} from './config.js';
import { isPathInside } from './security.js';

const execFileAsync = promisify(execFile);

function makeProjectId(dirPath) {
  const normalized = process.platform === 'win32' ? path.resolve(dirPath).toLowerCase() : path.resolve(dirPath);
  return crypto.createHash('sha1').update(normalized).digest('hex').slice(0, 16);
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function detectGitInfo(dirPath, gitExe) {
  const gitDir = path.join(dirPath, '.git');
  if (!fs.existsSync(gitDir)) {
    return { hasGit: false, branch: null, lastCommit: null, lastCommitDate: null, lastCommitHash: null };
  }

  return (async () => {
    try {
      const opts = { cwd: dirPath, timeout: 4000, windowsHide: true };
      const [branchRes, logRes] = await Promise.all([
        execFileAsync(gitExe, ['rev-parse', '--abbrev-ref', 'HEAD'], opts).catch(() => ({ stdout: '' })),
        execFileAsync(gitExe, ['log', '-1', '--format=%h%x1f%cI%x1f%s'], opts).catch(() => ({ stdout: '' })),
      ]);

      const branch = branchRes.stdout.trim() || null;
      const logParts = logRes.stdout.trim().split('\x1f');
      const lastCommitHash = logParts[0] || null;
      const lastCommitDate = logParts[1] || null;
      const lastCommit = logParts[2] || null;

      return { hasGit: true, branch, lastCommit, lastCommitDate, lastCommitHash };
    } catch {
      return { hasGit: true, branch: null, lastCommit: null, lastCommitDate: null, lastCommitHash: null };
    }
  })();
}

/**
 * Walks a project directory shallowly (excluding node_modules/.git/dist/build/vendor/caches)
 * to compute accurate last modification date, file count, extension mix, and top-level structure.
 */
function inspectProjectFiles(dirPath) {
  let fileCount = 0;
  let newestMtimeMs = 0;
  const extensions = new Map();
  const topLevel = [];

  try {
    const dirStat = fs.statSync(dirPath);
    newestMtimeMs = dirStat.mtimeMs;
    const rootEntries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of rootEntries) {
      if (EXCLUDED_DIRS.has(entry.name.toLowerCase())) continue;
      topLevel.push(entry.isDirectory() ? `${entry.name}/` : entry.name);
    }
    topLevel.sort((a, b) => {
      const aDir = a.endsWith('/');
      const bDir = b.endsWith('/');
      if (aDir !== bDir) return aDir ? -1 : 1;
      return a.localeCompare(b);
    });
  } catch {
    return { fileCount: 0, lastModified: null, topLevel: [], languages: [] };
  }

  const stack = [{ dir: dirPath, depth: 0 }];
  const MAX_FILES_WALK = 4000;

  while (stack.length > 0 && fileCount < MAX_FILES_WALK) {
    const { dir, depth } = stack.pop();
    if (depth > 8) continue;

    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const nameLower = entry.name.toLowerCase();
      if (EXCLUDED_DIRS.has(nameLower)) continue;

      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push({ dir: fullPath, depth: depth + 1 });
      } else if (entry.isFile()) {
        fileCount++;
        try {
          const st = fs.statSync(fullPath);
          if (st.mtimeMs > newestMtimeMs) {
            newestMtimeMs = st.mtimeMs;
          }
        } catch {
          // ignore unreadable file
        }
        const ext = path.extname(entry.name).toLowerCase();
        if (ext && ext.length <= 8) {
          extensions.set(ext, (extensions.get(ext) || 0) + 1);
        }
        if (fileCount >= MAX_FILES_WALK) break;
      }
    }
  }

  const languages = [];
  const extScore = (exts) => exts.reduce((sum, e) => sum + (extensions.get(e) || 0), 0);
  if (extScore(['.ts', '.tsx']) > 0) languages.push('TypeScript');
  if (extScore(['.js', '.jsx', '.mjs', '.cjs']) > 0) languages.push('JavaScript');
  if (extScore(['.php']) > 0) languages.push('PHP');
  if (extScore(['.html', '.htm']) > 0) languages.push('HTML');
  if (extScore(['.css', '.scss', '.sass']) > 0) languages.push('CSS');
  if (extScore(['.py']) > 0) languages.push('Python');

  return {
    fileCount,
    truncatedCount: fileCount >= MAX_FILES_WALK,
    lastModified: newestMtimeMs ? new Date(newestMtimeMs).toISOString() : null,
    topLevel: topLevel.slice(0, 24),
    languages: languages.slice(0, 4),
    extensionStats: Object.fromEntries(
      [...extensions.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
    ),
  };
}

function detectFrameworkAndScripts(dirPath, rootFiles, pkg, composer) {
  const fileSet = new Set(rootFiles.map((f) => f.toLowerCase()));
  const deps = {
    ...(pkg?.dependencies || {}),
    ...(pkg?.devDependencies || {}),
  };
  const scripts = pkg?.scripts || {};

  const hasNodeModules = fs.existsSync(path.join(dirPath, 'node_modules'));
  const hasDistIndex = fs.existsSync(path.join(dirPath, 'dist', 'index.html'));
  const hasBuildIndex = fs.existsSync(path.join(dirPath, 'build', 'index.html'));
  const hasRootIndexHtml = fileSet.has('index.html');
  const hasRootIndexPhp = fileSet.has('index.php');

  const stack = [];
  let framework = 'Static HTML';
  let previewType = 'static';
  let startScript = null;
  let startCommandLabel = null;
  let defaultPort = null;

  const hasViteConfig = rootFiles.some((f) => /^vite\.config\.(js|ts|mjs|mts)$/i.test(f));
  const hasNextConfig = rootFiles.some((f) => /^next\.config\.(js|ts|mjs)$/i.test(f));
  const hasNuxtConfig = rootFiles.some((f) => /^nuxt\.config\.(js|ts|mjs)$/i.test(f));
  const hasAstroConfig = rootFiles.some((f) => /^astro\.config\.(js|ts|mjs)$/i.test(f));
  const hasSvelteConfig = rootFiles.some((f) => /^svelte\.config\.(js|ts|mjs)$/i.test(f));
  const hasAngularConfig = fileSet.has('angular.json');

  if (deps.next || hasNextConfig) {
    framework = 'Next.js';
    previewType = 'next';
    stack.push('Next.js');
    if (deps.react) stack.push('React');
    defaultPort = 3000;
  } else if (deps.nuxt || hasNuxtConfig) {
    framework = 'Nuxt';
    previewType = 'node-script';
    stack.push('Nuxt', 'Vue');
    defaultPort = 3000;
  } else if (deps.astro || hasAstroConfig) {
    framework = 'Astro';
    previewType = 'vite';
    stack.push('Astro');
    defaultPort = 4321;
  } else if (deps.svelte || hasSvelteConfig) {
    framework = 'Svelte';
    previewType = 'vite';
    stack.push('Svelte');
    if (deps.vite || hasViteConfig) stack.push('Vite');
    defaultPort = 5173;
  } else if (deps['@angular/core'] || hasAngularConfig) {
    framework = 'Angular';
    previewType = 'node-script';
    stack.push('Angular');
    defaultPort = 4200;
  } else if (deps.vite || hasViteConfig) {
    if (deps.react) {
      framework = 'React + Vite';
      stack.push('React', 'Vite');
    } else if (deps.vue) {
      framework = 'Vue + Vite';
      stack.push('Vue', 'Vite');
    } else {
      framework = 'Vite';
      stack.push('Vite');
    }
    previewType = 'vite';
    defaultPort = 5173;
  } else if (deps['react-scripts']) {
    framework = 'React (CRA)';
    previewType = 'node-script';
    stack.push('React', 'CRA');
    defaultPort = 3000;
  } else if (deps.react) {
    framework = 'React';
    previewType = scripts.dev || scripts.start ? 'node-script' : 'static';
    stack.push('React');
    defaultPort = 3000;
  } else if (deps.express || deps.fastify || deps.koa || deps.hono) {
    framework = deps.express ? 'Express' : deps.fastify ? 'Fastify' : deps.hono ? 'Hono' : 'Node.js';
    previewType = 'express';
    stack.push('Node.js');
    if (deps.express) stack.push('Express');
    if (deps.fastify) stack.push('Fastify');
    if (deps.hono) stack.push('Hono');
    defaultPort = 3000;
  } else if (pkg) {
    framework = 'Node.js';
    previewType = scripts.dev || scripts.start || fileSet.has('server.js') ? 'node-script' : 'static';
    stack.push('Node.js');
  } else if (composer || hasRootIndexPhp) {
    framework = composer?.require?.['laravel/framework'] ? 'Laravel' : 'PHP';
    previewType = 'php';
    stack.push('PHP');
    if (composer?.require?.['laravel/framework']) stack.push('Laravel');
    defaultPort = 8080;
  } else if (hasRootIndexHtml) {
    framework = 'Static HTML';
    previewType = 'static';
    stack.push('HTML');
  } else if (fileSet.has('server.js') || fileSet.has('app.js')) {
    framework = 'Node.js';
    previewType = 'express';
    stack.push('Node.js');
    defaultPort = 3000;
  }

  // Secondary stack badges
  if (deps.tailwindcss || rootFiles.some((f) => /^tailwind\.config\./i.test(f))) {
    stack.push('Tailwind');
  }
  if (deps.typescript || fileSet.has('tsconfig.json')) {
    stack.push('TypeScript');
  }
  if (deps['@supabase/supabase-js']) stack.push('Supabase');
  if (deps.firebase) stack.push('Firebase');
  if (deps.prisma || deps['@prisma/client']) stack.push('Prisma');

  // Determine launch script without ever running npm install
  if (previewType === 'php') {
    startCommandLabel = 'php -S 127.0.0.1:<port>';
  } else if (previewType === 'static') {
    startCommandLabel = 'Built-in static server';
  } else if (scripts.dev) {
    startScript = 'dev';
    startCommandLabel = `npm run dev`;
  } else if (scripts.start) {
    startScript = 'start';
    startCommandLabel = `npm run start`;
  } else if (scripts.preview) {
    startScript = 'preview';
    startCommandLabel = `npm run preview`;
  } else if (fileSet.has('server.js')) {
    startCommandLabel = 'node server.js';
  } else if (fileSet.has('app.js')) {
    startCommandLabel = 'node app.js';
  }

  // If Node project lacks node_modules but has a built dist/build or root index.html, note it
  let canInstantPreview = true;
  let previewNote = null;
  if (['vite', 'next', 'node-script', 'express'].includes(previewType) && !hasNodeModules) {
    if (hasDistIndex || hasBuildIndex || hasRootIndexHtml) {
      previewNote = 'No node_modules found; can preview built/static HTML directly.';
    } else {
      canInstantPreview = false;
      previewNote = 'Dependencies not installed (node_modules missing). Project Hub never runs npm install automatically.';
    }
  }

  return {
    framework,
    stack: [...new Set(stack)],
    previewType,
    startScript,
    startCommandLabel,
    availableScripts: Object.keys(scripts),
    defaultPort,
    hasNodeModules,
    hasDistIndex,
    hasBuildIndex,
    hasRootIndexHtml,
    hasRootIndexPhp,
    canInstantPreview,
    previewNote,
    packageName: pkg?.name || null,
    description: pkg?.description || composer?.description || null,
  };
}

function isProjectDirectory(entries) {
  const names = new Set(entries.filter((e) => e.isFile()).map((e) => e.name.toLowerCase()));
  return PROJECT_MARKERS.some((marker) => names.has(marker.toLowerCase()));
}

/**
 * Discovers all projects under SCAN_ROOT recursively while respecting exclusions
 * and avoiding treating nested sub-packages inside monorepos/apps unnecessarily
 * (stops descending into a project unless it has clear sub-project folders).
 */
export async function scanProjects({ includeRootInfra = false } = {}) {
  const startedAt = Date.now();
  const tools = detectTools();
  const discoveredDirs = [];

  if (!fs.existsSync(SCAN_ROOT)) {
    throw new Error(`Scan root does not exist: ${SCAN_ROOT}`);
  }

  function walk(dirPath, depth) {
    if (depth > MAX_SCAN_DEPTH) return;

    let entries;
    try {
      entries = fs.readdirSync(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    const dirs = [];
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const lower = entry.name.toLowerCase();
      if (EXCLUDED_DIRS.has(lower)) continue;
      if (depth === 0) {
        if (lower === 'project-hub') continue;
        if (!includeRootInfra && DEFAULT_IGNORED_ROOT_DIRS.has(lower)) continue;
      }
      dirs.push(entry);
    }

    if (depth > 0 && isProjectDirectory(entries)) {
      discoveredDirs.push({ dirPath, entries, depth });
      // Do not recurse into sub-folders of a detected project unless it's a container
      // without package.json/index.php that only happened to match a loose marker.
      const fileNames = new Set(entries.filter((e) => e.isFile()).map((e) => e.name.toLowerCase()));
      const isStrongProject =
        fileNames.has('package.json') ||
        fileNames.has('composer.json') ||
        fileNames.has('index.html') ||
        fileNames.has('index.php');
      if (isStrongProject) {
        return;
      }
    }

    for (const d of dirs) {
      const childPath = path.join(dirPath, d.name);
      if (isPathInside(SCAN_ROOT, childPath)) {
        walk(childPath, depth + 1);
      }
    }
  }

  walk(SCAN_ROOT, 0);

  // Build project records in controlled parallel batches
  const projects = [];
  const BATCH_SIZE = 10;

  for (let i = 0; i < discoveredDirs.length; i += BATCH_SIZE) {
    const batch = discoveredDirs.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async ({ dirPath, entries, depth }) => {
        const rootFiles = entries.filter((e) => e.isFile()).map((e) => e.name);
        const pkg = rootFiles.some((f) => f.toLowerCase() === 'package.json')
          ? readJsonSafe(path.join(dirPath, 'package.json'))
          : null;
        const composer = rootFiles.some((f) => f.toLowerCase() === 'composer.json')
          ? readJsonSafe(path.join(dirPath, 'composer.json'))
          : null;

        const [gitInfo, fileInfo] = await Promise.all([
          detectGitInfo(dirPath, tools.gitExe),
          Promise.resolve(inspectProjectFiles(dirPath)),
        ]);

        const tech = detectFrameworkAndScripts(dirPath, rootFiles, pkg, composer);
        const folderName = path.basename(dirPath);
        const relativePath = path.relative(SCAN_ROOT, dirPath);

        return {
          id: makeProjectId(dirPath),
          name: folderName,
          displayName: folderName,
          path: dirPath,
          relativePath,
          depth,
          ...tech,
          git: gitInfo,
          fileCount: fileInfo.fileCount,
          truncatedCount: fileInfo.truncatedCount,
          lastModified: fileInfo.lastModified,
          topLevel: fileInfo.topLevel,
          languages: fileInfo.languages,
          extensionStats: fileInfo.extensionStats,
          isBackupHint: /\b(backup|bak|old|copy|archive)\b/i.test(folderName),
        };
      })
    );
    projects.push(...results);
  }

  projects.sort((a, b) => {
    const ta = a.lastModified ? Date.parse(a.lastModified) : 0;
    const tb = b.lastModified ? Date.parse(b.lastModified) : 0;
    return tb - ta;
  });

  return {
    projects,
    scanDurationMs: Date.now() - startedAt,
    scannedRoot: SCAN_ROOT,
    scannedAt: new Date().toISOString(),
  };
}
