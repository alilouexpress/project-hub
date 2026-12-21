import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { detectTools } from './config.js';
import { assertApprovedProjectPath, isPathInside } from './security.js';

const execFileAsync = promisify(execFile);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

export function findFreePort(preferred = 4170) {
  const tryPort = (port) =>
    new Promise((resolve) => {
      const server = net.createServer();
      server.unref();
      server.on('error', () => resolve(false));
      server.listen(port, '127.0.0.1', () => {
        server.close(() => resolve(true));
      });
    });

  return (async () => {
    for (let port = preferred; port < preferred + 60; port++) {
      if (port === 3847) continue; // Project Hub port
      if (await tryPort(port)) return port;
    }
    return new Promise((resolve, reject) => {
      const s = net.createServer();
      s.on('error', reject);
      s.listen(0, '127.0.0.1', () => {
        const addr = s.address();
        const p = typeof addr === 'object' && addr ? addr.port : preferred;
        s.close(() => resolve(p));
      });
    });
  })();
}

export function startStaticServer(rootDir, port) {
  const safeRoot = path.resolve(rootDir);
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${port}`);
      let relPath;
      try {
        relPath = decodeURIComponent(reqUrl.pathname);
      } catch {
        res.writeHead(400);
        res.end('Bad request');
        return;
      }

      if (relPath === '/' || relPath === '') {
        relPath = '/index.html';
      }

      const candidate = path.resolve(safeRoot, '.' + relPath);
      if (!isPathInside(safeRoot, candidate)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let targetFile = candidate;
      if (fs.existsSync(targetFile) && fs.statSync(targetFile).isDirectory()) {
        targetFile = path.join(targetFile, 'index.html');
      }

      // SPA fallback for client routes without file extensions
      if (!fs.existsSync(targetFile) && !path.extname(relPath)) {
        const fallback = path.join(safeRoot, 'index.html');
        if (fs.existsSync(fallback)) {
          targetFile = fallback;
        }
      }

      if (!fs.existsSync(targetFile)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
      }

      try {
        const ext = path.extname(targetFile).toLowerCase();
        const contentType = MIME_TYPES[ext] || 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': contentType });
        fs.createReadStream(targetFile).pipe(res);
      } catch (err) {
        res.writeHead(500);
        res.end(err.message);
      }
    });

    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => {
      resolve(server);
    });
  });
}

async function isUrlReady(url) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(url, { signal: controller.signal, redirect: 'manual' });
    clearTimeout(timer);
    return res.status >= 200 && res.status < 500;
  } catch {
    return false;
  }
}

async function waitForUrl(url, timeoutMs = 25000, isAliveFn = () => true) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isAliveFn()) return false;
    if (await isUrlReady(url)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

async function killProcessTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      await execFileAsync('taskkill', ['/pid', String(pid), '/T', '/F'], {
        windowsHide: true,
        timeout: 8000,
      }).catch(() => {});
    } else {
      process.kill(-pid, 'SIGTERM');
    }
  } catch {
    // Process may already have exited
  }
}

function resolveStaticRoot(project) {
  if (project.hasDistIndex) return path.join(project.path, 'dist');
  if (project.hasBuildIndex) return path.join(project.path, 'build');
  if (project.hasRootIndexHtml) return project.path;
  return null;
}

class PreviewManager {
  constructor() {
    this.active = null; // { projectId, projectName, projectPath, mode, url, port, status, startedAt, error, logs, child, httpServer, commandLabel }
  }

  getStatus() {
    if (!this.active) return { running: false, active: null };
    return {
      running: this.active.status === 'running' || this.active.status === 'starting',
      active: {
        projectId: this.active.projectId,
        projectName: this.active.projectName,
        projectPath: this.active.projectPath,
        mode: this.active.mode,
        url: this.active.url,
        port: this.active.port,
        status: this.active.status,
        startedAt: this.active.startedAt,
        error: this.active.error,
        commandLabel: this.active.commandLabel,
        logs: this.active.logs.slice(-80),
      },
    };
  }

  _appendLog(text) {
    if (!this.active || !text) return;
    const lines = String(text)
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter(Boolean);
    for (const line of lines) {
      this.active.logs.push(line);
      // Detect dynamic URL printed by Vite/Next/Express
      const match = line.match(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})/i);
      if (match && this.active.status === 'starting') {
        const detectedPort = Number(match[1]);
        if (detectedPort && detectedPort !== 3847) {
          this.active.port = detectedPort;
          this.active.url = `http://127.0.0.1:${detectedPort}`;
        }
      }
    }
    if (this.active.logs.length > 200) {
      this.active.logs = this.active.logs.slice(-200);
    }
  }

  async stop() {
    if (!this.active) return { stopped: true };
    const current = this.active;
    this.active = null;

    if (current.httpServer) {
      await new Promise((resolve) => current.httpServer.close(() => resolve()));
    }
    if (current.child && current.child.pid) {
      await killProcessTree(current.child.pid);
    }
    return { stopped: true, projectId: current.projectId };
  }

  async start(project) {
    const safePath = assertApprovedProjectPath(project.path);

    // Stop any currently running preview server first (one project at a time)
    if (this.active) {
      await this.stop();
    }

    const tools = detectTools();
    const port = await findFreePort(project.defaultPort || 4170);
    const url = `http://127.0.0.1:${port}`;

    // Determine best preview strategy without ever running npm install
    const staticRoot = resolveStaticRoot({ ...project, path: safePath });
    const useStaticFallback =
      project.previewType === 'static' ||
      (!project.hasNodeModules && ['vite', 'next', 'node-script', 'express'].includes(project.previewType) && staticRoot);

    this.active = {
      projectId: project.id,
      projectName: project.name,
      projectPath: safePath,
      mode: useStaticFallback ? 'static' : project.previewType,
      url,
      port,
      status: 'starting',
      startedAt: new Date().toISOString(),
      error: null,
      commandLabel: useStaticFallback ? `Static server (${path.relative(safePath, staticRoot) || 'root'})` : project.startCommandLabel,
      logs: [],
      child: null,
      httpServer: null,
    };

    try {
      if (useStaticFallback) {
        if (!staticRoot) {
          throw new Error('No index.html found to serve statically.');
        }
        const server = await startStaticServer(staticRoot, port);
        if (!this.active || this.active.projectId !== project.id) {
          server.close();
          return this.getStatus();
        }
        this.active.httpServer = server;
        this.active.status = 'running';
        this._appendLog(`Serving static files from ${staticRoot} at ${url}`);
        return this.getStatus();
      }

      if (project.previewType === 'php') {
        if (!tools.phpExe) {
          throw new Error('PHP executable not found. Install PHP or XAMPP at C:\\xampp\\php\\php.exe.');
        }
        const docRoot = fs.existsSync(path.join(safePath, 'public', 'index.php'))
          ? path.join(safePath, 'public')
          : safePath;
        this.active.commandLabel = `php -S 127.0.0.1:${port} -t "${path.basename(docRoot)}"`;
        const child = spawn(tools.phpExe, ['-S', `127.0.0.1:${port}`, '-t', docRoot], {
          cwd: safePath,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        this.active.child = child;
        this._wireChild(child);
      } else if (!project.hasNodeModules && ['vite', 'next', 'node-script', 'express'].includes(project.previewType)) {
        throw new Error(
          'node_modules is missing. Project Hub never runs npm install automatically—install dependencies manually or open in your editor.'
        );
      } else {
        // Node / Vite / Next / React / Express launch
        let cmd = 'npm.cmd';
        let args = [];
        const env = { ...process.env, PORT: String(port), BROWSER: 'none' };

        if (project.previewType === 'vite' && project.startScript === 'dev') {
          args = ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'];
          this.active.commandLabel = `npm run dev -- --host 127.0.0.1 --port ${port}`;
        } else if (project.previewType === 'vite' && project.startScript === 'preview') {
          args = ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port)];
          this.active.commandLabel = `npm run preview -- --host 127.0.0.1 --port ${port}`;
        } else if (project.previewType === 'next' && project.startScript === 'dev') {
          args = ['run', 'dev', '--', '-H', '127.0.0.1', '-p', String(port)];
          this.active.commandLabel = `npm run dev -- -H 127.0.0.1 -p ${port}`;
        } else if (project.startScript) {
          args = ['run', project.startScript];
          this.active.commandLabel = `npm run ${project.startScript}`;
        } else if (fs.existsSync(path.join(safePath, 'server.js'))) {
          cmd = process.execPath;
          args = ['server.js'];
          this.active.commandLabel = 'node server.js';
        } else if (fs.existsSync(path.join(safePath, 'app.js'))) {
          cmd = process.execPath;
          args = ['app.js'];
          this.active.commandLabel = 'node app.js';
        } else {
          throw new Error('Could not detect a valid start script for this project.');
        }

        const child = spawn(cmd, args, {
          cwd: safePath,
          env,
          windowsHide: true,
          shell: process.platform === 'win32' && cmd.endsWith('.cmd'),
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        this.active.child = child;
        this._wireChild(child);
      }

      const childRef = this.active.child;
      let exited = false;
      childRef.once('exit', (code) => {
        exited = true;
        if (this.active && this.active.child === childRef) {
          this.active.status = 'error';
          this.active.error = `Server exited with code ${code ?? 'unknown'}.`;
          this._appendLog(this.active.error);
        }
      });

      const ready = await waitForUrl(
        () => this.active?.url || url,
        25000,
        () => !exited && this.active?.child === childRef
      ).catch(() => false);

      // Wait using actual URL helper
      if (!ready && this.active && this.active.child === childRef && !exited) {
        const finalCheck = await isUrlReady(this.active.url);
        if (finalCheck) {
          this.active.status = 'running';
        } else {
          this.active.status = 'error';
          this.active.error = `Server did not respond on ${this.active.url} within 25s.`;
        }
      } else if (ready && this.active && this.active.child === childRef) {
        this.active.status = 'running';
      }

      return this.getStatus();
    } catch (err) {
      if (this.active && this.active.projectId === project.id) {
        this.active.status = 'error';
        this.active.error = err.message;
        this._appendLog(`ERROR: ${err.message}`);
      }
      throw err;
    }
  }

  _wireChild(child) {
    child.stdout?.on('data', (buf) => this._appendLog(buf.toString('utf8')));
    child.stderr?.on('data', (buf) => this._appendLog(buf.toString('utf8')));
    child.on('error', (err) => {
      if (this.active && this.active.child === child) {
        this.active.status = 'error';
        this.active.error = err.message;
        this._appendLog(`ERROR: ${err.message}`);
      }
    });
  }
}

// Fix waitForUrl to support either string or function
async function waitForUrlFixed(urlOrFn, timeoutMs = 25000, isAliveFn = () => true) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isAliveFn()) return false;
    const targetUrl = typeof urlOrFn === 'function' ? urlOrFn() : urlOrFn;
    if (await isUrlReady(targetUrl)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

// Replace internal helper usage cleanly
export const previewManager = new PreviewManager();
const origStart = previewManager.start.bind(previewManager);
previewManager.start = async function (project) {
  const safePath = assertApprovedProjectPath(project.path);
  if (this.active) {
    await this.stop();
  }

  const tools = detectTools();
  const port = await findFreePort(project.defaultPort || 4170);
  const url = `http://127.0.0.1:${port}`;
  const staticRoot = resolveStaticRoot({ ...project, path: safePath });
  const useStaticFallback =
    project.previewType === 'static' ||
    (!project.hasNodeModules && ['vite', 'next', 'node-script', 'express'].includes(project.previewType) && staticRoot);

  this.active = {
    projectId: project.id,
    projectName: project.name,
    projectPath: safePath,
    mode: useStaticFallback ? 'static' : project.previewType,
    url,
    port,
    status: 'starting',
    startedAt: new Date().toISOString(),
    error: null,
    commandLabel: useStaticFallback
      ? `Static server (${path.relative(safePath, staticRoot) || 'root'})`
      : project.startCommandLabel,
    logs: [],
    child: null,
    httpServer: null,
  };

  try {
    if (useStaticFallback) {
      if (!staticRoot) throw new Error('No index.html found to serve statically.');
      const server = await startStaticServer(staticRoot, port);
      if (!this.active || this.active.projectId !== project.id) {
        server.close();
        return this.getStatus();
      }
      this.active.httpServer = server;
      this.active.status = 'running';
      this._appendLog(`Serving static files from ${staticRoot} at ${url}`);
      return this.getStatus();
    }

    if (project.previewType === 'php') {
      if (!tools.phpExe) {
        throw new Error('PHP executable not found. Install PHP or XAMPP at C:\\xampp\\php\\php.exe.');
      }
      const docRoot = fs.existsSync(path.join(safePath, 'public', 'index.php'))
        ? path.join(safePath, 'public')
        : safePath;
      this.active.commandLabel = `php -S 127.0.0.1:${port} -t "${path.basename(docRoot)}"`;
      const child = spawn(tools.phpExe, ['-S', `127.0.0.1:${port}`, '-t', docRoot], {
        cwd: safePath,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      this.active.child = child;
      this._wireChild(child);
    } else if (!project.hasNodeModules && ['vite', 'next', 'node-script', 'express'].includes(project.previewType)) {
      throw new Error(
        'node_modules is missing. Project Hub never runs npm install automatically—install dependencies manually or open in your editor.'
      );
    } else {
      let cmd = 'npm.cmd';
      let args = [];
      const env = { ...process.env, PORT: String(port), BROWSER: 'none' };

      if (project.previewType === 'vite' && project.startScript === 'dev') {
        args = ['run', 'dev', '--', '--host', '127.0.0.1', '--port', String(port), '--strictPort'];
        this.active.commandLabel = `npm run dev -- --host 127.0.0.1 --port ${port}`;
      } else if (project.previewType === 'vite' && project.startScript === 'preview') {
        args = ['run', 'preview', '--', '--host', '127.0.0.1', '--port', String(port)];
        this.active.commandLabel = `npm run preview -- --host 127.0.0.1 --port ${port}`;
      } else if (project.previewType === 'next' && project.startScript === 'dev') {
        args = ['run', 'dev', '--', '-H', '127.0.0.1', '-p', String(port)];
        this.active.commandLabel = `npm run dev -- -H 127.0.0.1 -p ${port}`;
      } else if (project.startScript) {
        args = ['run', project.startScript];
        this.active.commandLabel = `npm run ${project.startScript}`;
      } else if (fs.existsSync(path.join(safePath, 'server.js'))) {
        cmd = process.execPath;
        args = ['server.js'];
        this.active.commandLabel = 'node server.js';
      } else if (fs.existsSync(path.join(safePath, 'app.js'))) {
        cmd = process.execPath;
        args = ['app.js'];
        this.active.commandLabel = 'node app.js';
      } else {
        throw new Error('Could not detect a valid start script for this project.');
      }

      const child = spawn(cmd, args, {
        cwd: safePath,
        env,
        windowsHide: true,
        shell: process.platform === 'win32' && cmd.endsWith('.cmd'),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      this.active.child = child;
      this._wireChild(child);
    }

    const childRef = this.active.child;
    let exited = false;
    childRef.once('exit', (code) => {
      exited = true;
      if (this.active && this.active.child === childRef) {
        this.active.status = 'error';
        this.active.error = `Server exited with code ${code ?? 'unknown'}.`;
        this._appendLog(this.active.error);
      }
    });

    const ready = await waitForUrlFixed(
      () => this.active?.url || url,
      25000,
      () => !exited && this.active?.child === childRef
    );

    if (ready && this.active && this.active.child === childRef) {
      this.active.status = 'running';
    } else if (!exited && this.active && this.active.child === childRef) {
      this.active.status = 'error';
      this.active.error = `Server did not respond on ${this.active.url} within 25s.`;
    }

    return this.getStatus();
  } catch (err) {
    if (this.active && this.active.projectId === project.id) {
      this.active.status = 'error';
      this.active.error = err.message;
      this._appendLog(`ERROR: ${err.message}`);
    }
    throw err;
  }
};
