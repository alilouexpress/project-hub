import fs from 'node:fs';
import path from 'node:path';
import { APP_ROOT, SCAN_ROOT } from './config.js';

function normalizeForCompare(targetPath) {
  const resolved = path.resolve(targetPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

/**
 * Ensures a target directory exists, resolves symlinks safely, is strictly inside
 * SCAN_ROOT (C:\htdocs), and is never APP_ROOT (C:\htdocs\project-hub) itself.
 */
export function assertApprovedProjectPath(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') {
    throw new Error('Invalid project path.');
  }

  const resolvedRoot = path.resolve(SCAN_ROOT);
  const resolvedApp = path.resolve(APP_ROOT);
  const resolvedTarget = path.resolve(targetPath);

  if (!fs.existsSync(resolvedTarget)) {
    throw new Error(`Project directory does not exist: ${resolvedTarget}`);
  }

  const realRoot = normalizeForCompare(fs.realpathSync(resolvedRoot));
  const realApp = normalizeForCompare(fs.realpathSync(resolvedApp));
  const realTarget = normalizeForCompare(fs.realpathSync(resolvedTarget));

  const rootWithSep = realRoot.endsWith(path.sep) ? realRoot : realRoot + path.sep;
  if (!realTarget.startsWith(rootWithSep)) {
    throw new Error('Access denied: path is outside the approved scan directory.');
  }

  if (realTarget === realApp || realTarget.startsWith(realApp + path.sep)) {
    throw new Error('Access denied: Project Hub cannot target its own directory.');
  }

  const stat = fs.statSync(resolvedTarget);
  if (!stat.isDirectory()) {
    throw new Error('Project path must be a directory.');
  }

  return path.resolve(fs.realpathSync(resolvedTarget));
}

export function isPathInside(parent, child) {
  const p = normalizeForCompare(parent);
  const c = normalizeForCompare(child);
  const pWithSep = p.endsWith(path.sep) ? p : p + path.sep;
  return c === p || c.startsWith(pWithSep);
}

export function sanitizeScreenshotFilename(projectId) {
  if (!/^[a-f0-9]{12,32}$/i.test(projectId)) {
    throw new Error('Invalid project ID.');
  }
  return `${projectId}.png`;
}
