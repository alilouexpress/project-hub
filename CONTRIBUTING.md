# Contributing to Project Hub

Thank you for your interest in contributing to **Project Hub**! Contributions that improve discovery accuracy, framework support, security, or UI polish are welcome.

## Getting Started

1. Fork the repository and create a feature branch:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Install dependencies (for Project Hub itself):
   ```bash
   npm install
   ```
3. Run the frontend build and start the server:
   ```bash
   npm run build
   npm start
   ```
4. For frontend development with hot reload, run the backend (`npm run server`) and Vite dev server (`npm run dev`) in separate terminals.

## Guidelines

- **Never modify scanned projects.** Project Hub must remain read-only toward user directories and must never run `npm install` automatically inside discovered projects.
- **Respect path security.** All filesystem, preview, screenshot, and editor actions must go through `assertApprovedProjectPath` in `server/security.js`.
- **Keep runtime data local.** Never commit `data/`, `dist/`, `node_modules/`, `.env` files, personal project paths, or screenshots.
- **Keep changes focused.** Preserve existing functionality and match the existing code style (ESM, Node.js 22+, React 19).
- **Test before submitting.** Run `npm run build` and verify project discovery, preview start/stop, and UI rendering with zero console errors.

## Reporting Issues

When opening an issue on GitHub, please include:
- Windows version and Node.js version (`node -v`)
- Steps to reproduce
- Any relevant console or server log output (with personal paths redacted)
