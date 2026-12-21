# Project Hub

A local Windows 11 desktop dashboard to automatically discover, organize, compare, preview, and reopen development projects inside `C:\htdocs` (or any configured folder) without manually opening each one in an IDE.

## Features

- **Automatic Project Discovery** — Recursively scans your workspace directory while excluding `project-hub`, `node_modules`, `.git`, `dist`, `build`, `vendor`, and temporary/cache directories.
- **Stack & Metadata Detection** — Identifies frameworks, languages, launch scripts, Git branch and last commit, file counts, and accurate modification dates.
- **Duplicate Detection & Comparison** — Groups identical or similarly named projects (handling dates, version suffixes, tool tags, and UTF-8/CP1252 encoding variants), highlighting the newest version without assuming newest is best and displaying branch/commit, file count, and structure differences.
- **Visual Project Gallery** — Compact card gallery and high-density table view with real homepage PNG screenshots captured via `playwright-core` (no generated placeholders).
- **Single-Server Live Preview** — Launches one project at a time, checks server readiness, shows live logs, captures the homepage, and cleanly stops the process tree. Never runs `npm install` automatically or modifies your existing projects.
- **One-Click Actions & Local Metadata** — Open in Antigravity IDE, OpenCode, Windows Explorer, or your browser; search, filter by stack, sort, favorite, add notes, and track recently opened projects.
- **Light & Dark Themes** — Minimal, responsive desktop interface with keyboard shortcuts (`/` to search, `Esc` to close drawer).

## Screenshots

> Screenshots will be added after public release using demo/sample projects.

| Light Theme — Project Gallery | Dark Theme — Duplicate Comparison |
| :---: | :---: |
| `<!-- Add docs/screenshots/gallery-light.png -->` | `<!-- Add docs/screenshots/duplicates-dark.png -->` |

## Supported Frameworks & Project Types

| Type | Detection | Preview Strategy |
| --- | --- | --- |
| **React / Vite** | `package.json`, `vite.config.*` | `npm run dev` / `npm run preview` (or static `dist/`/`build/` fallback) |
| **Next.js** | `package.json`, `next.config.*` | `npm run dev -- -H 127.0.0.1 -p <port>` |
| **Vue / Svelte / Astro / Nuxt / Angular** | Framework config & dependencies | Detected `dev` / `start` script |
| **Node.js / Express / Fastify / Hono** | `package.json`, `server.js`, `app.js` | Detected script or `node server.js` |
| **Static HTML** | `index.html` | Built-in safe local HTTP static server |
| **PHP / Laravel** | `composer.json`, `index.php` | `php -S 127.0.0.1:<port>` (auto-detects `C:\xampp\php\php.exe`) |

## Requirements

- **Windows 11** (Windows 10 also works)
- **Node.js 22+** and **npm**
- **Git** (optional, for branch/commit metadata)
- **PHP / XAMPP** (optional, for PHP project previews)
- **Chromium / Google Chrome / Microsoft Edge** (optional, auto-detected for Playwright screenshots)

## Installation (Windows 11)

1. Clone the repository:
   ```bash
   git clone https://github.com/alilouexpress/project-hub.git
   cd project-hub
   ```
2. Install Project Hub's own dependencies:
   ```bash
   npm install
   ```
3. Build the frontend:
   ```bash
   npm run build
   ```
4. Launch Project Hub by double-clicking `launch.bat`, or run:
   ```bash
   npm start
   ```
5. Open `http://127.0.0.1:3847` in your browser.

If Playwright cannot find an existing Chromium, Chrome, or Edge binary on your system, you can install Playwright's Chromium once with:
```bash
npm run setup:browser
```

### Customizing the Scan Directory

By default, Project Hub scans `C:\htdocs`. To scan a different directory, set the `SCAN_ROOT` environment variable before starting:
```powershell
$env:SCAN_ROOT = "D:\Projects"
npm start
```

## Preview & Server Management

- Click **Preview** on any project card (or inside its detail drawer) to launch its server on a free `127.0.0.1` port.
- Only **one preview server runs at a time** — starting a new preview automatically stops the previous server cleanly (using `taskkill /T /F` on Windows so child processes do not remain orphaned).
- When the server responds, a sticky bottom bar shows the live URL, launch command, expandable **Logs**, **Recapture**, **Open in browser**, and **Stop Server**.
- Project Hub **never runs `npm install`** inside discovered projects. If a Node project has no `node_modules` folder but does have `dist/index.html`, `build/index.html`, or root `index.html`, it can be previewed statically; otherwise, Preview is disabled with a clear notice.

## Security & Privacy

- **Localhost only**: The server binds strictly to `127.0.0.1` (default port `3847`).
- **Approved directory boundary**: Every filesystem, preview, screenshot, and editor action validates the resolved real path via `server/security.js` to ensure it stays strictly inside `SCAN_ROOT` and never targets Project Hub itself.
- **Read-only toward your projects**: Project Hub never edits, deletes, or installs packages inside your discovered projects.
- **Local runtime data**: All metadata (`data/store.json`) and captured screenshots (`data/screenshots/`) are generated locally on your machine and excluded from Git via `.gitignore`.
- **No telemetry or external APIs**: Project Hub makes no outbound network requests (aside from optional Google Fonts in the browser, with system font fallbacks).

## Contributing

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

Licensed under the [MIT License](LICENSE).
