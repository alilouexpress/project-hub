import { spawn } from 'node:child_process';
import { detectTools } from './config.js';
import { assertApprovedProjectPath } from './security.js';

function launchDetached(command, args, cwd) {
  return new Promise((resolve, reject) => {
    try {
      const child = spawn(command, args, {
        cwd,
        detached: true,
        stdio: 'ignore',
        windowsHide: false,
      });
      child.once('error', reject);
      child.unref();
      resolve({ ok: true });
    } catch (err) {
      reject(err);
    }
  });
}

export async function openInExplorer(projectPath) {
  const safePath = assertApprovedProjectPath(projectPath);
  await launchDetached('explorer.exe', [safePath], safePath);
  return { action: 'explorer', path: safePath };
}

export async function openInAntigravity(projectPath) {
  const safePath = assertApprovedProjectPath(projectPath);
  const tools = detectTools();
  if (!tools.antigravityExe) {
    throw new Error('Antigravity IDE executable was not found on this machine.');
  }
  await launchDetached(tools.antigravityExe, [safePath], safePath);
  return { action: 'antigravity', path: safePath, executable: tools.antigravityExe };
}

export async function openInOpenCode(projectPath) {
  const safePath = assertApprovedProjectPath(projectPath);
  const tools = detectTools();
  if (!tools.opencodeExe) {
    throw new Error('OpenCode executable was not found on this machine.');
  }
  if (tools.opencodeExe.toLowerCase().endsWith('.cmd')) {
    await launchDetached('cmd.exe', ['/c', 'start', '', 'cmd.exe', '/k', `"${tools.opencodeExe}"`], safePath);
  } else {
    await launchDetached(tools.opencodeExe, [safePath], safePath);
  }
  return { action: 'opencode', path: safePath, executable: tools.opencodeExe };
}

export async function openInBrowser(url) {
  if (!url || typeof url !== 'string' || !/^https?:\/\/127\.0\.0\.1(:\d+)?(\/|$)/i.test(url)) {
    throw new Error('Only local preview URLs (http://127.0.0.1:...) can be opened here.');
  }
  await launchDetached('cmd.exe', ['/c', 'start', '', url], process.cwd());
  return { action: 'browser', url };
}
