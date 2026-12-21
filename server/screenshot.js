import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { SCREENSHOTS_DIR, detectTools } from './config.js';
import { assertApprovedProjectPath, sanitizeScreenshotFilename } from './security.js';
import { findFreePort, startStaticServer } from './preview.js';

let browserInstance = null;
let captureQueue = Promise.resolve();

async function getBrowser() {
  if (browserInstance && browserInstance.isConnected()) {
    return browserInstance;
  }

  const tools = detectTools();
  const launchOpts = {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  };
  if (tools.browserExe) {
    launchOpts.executablePath = tools.browserExe;
  }

  browserInstance = await chromium.launch(launchOpts);
  browserInstance.on('disconnected', () => {
    browserInstance = null;
  });
  return browserInstance;
}

export async function closeBrowser() {
  if (browserInstance) {
    try {
      await browserInstance.close();
    } catch {
      // ignore
    }
    browserInstance = null;
  }
}

export function getScreenshotPath(projectId) {
  return path.join(SCREENSHOTS_DIR, sanitizeScreenshotFilename(projectId));
}

export function hasScreenshot(projectId) {
  try {
    const file = getScreenshotPath(projectId);
    return fs.existsSync(file) && fs.statSync(file).size > 0;
  } catch {
    return false;
  }
}

/**
 * Captures a real homepage screenshot via Playwright from a given URL.
 */
export async function captureUrlScreenshot(projectId, url) {
  const filename = sanitizeScreenshotFilename(projectId);
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  const targetFile = path.join(SCREENSHOTS_DIR, filename);

  const runCapture = async () => {
    const browser = await getBrowser();
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
      ignoreHTTPSErrors: true,
    });
    const page = await context.newPage();

    try {
      page.setDefaultTimeout(15000);
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {});
      await page.waitForTimeout(700);
      await page.screenshot({ path: targetFile, type: 'png', fullPage: false });
      return {
        ok: true,
        path: targetFile,
        url: `/screenshots/${filename}?t=${Date.now()}`,
        capturedAt: new Date().toISOString(),
      };
    } finally {
      await page.close().catch(() => {});
      await context.close().catch(() => {});
    }
  };

  captureQueue = captureQueue.then(runCapture, runCapture);
  return captureQueue;
}

/**
 * Captures a screenshot for a project that can be served statically (dist/, build/, or root index.html)
 * without starting a long-running dev server or running npm install.
 */
export async function captureStaticProjectScreenshot(project) {
  const safePath = assertApprovedProjectPath(project.path);

  let staticRoot = null;
  if (fs.existsSync(path.join(safePath, 'dist', 'index.html'))) {
    staticRoot = path.join(safePath, 'dist');
  } else if (fs.existsSync(path.join(safePath, 'build', 'index.html'))) {
    staticRoot = path.join(safePath, 'build');
  } else if (fs.existsSync(path.join(safePath, 'index.html'))) {
    staticRoot = safePath;
  }

  if (!staticRoot) {
    throw new Error('No static index.html, dist/index.html, or build/index.html found. Start Live Preview to capture.');
  }

  const port = await findFreePort(4910);
  const server = await startStaticServer(staticRoot, port);
  try {
    return await captureUrlScreenshot(project.id, `http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(() => resolve()));
  }
}
