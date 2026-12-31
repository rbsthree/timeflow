# TimeFlow — Work Time Tracker

A clean, keyboard-friendly time tracking application built as a modular TypeScript + React project and compiled into a single self-contained `TimeFlow.html` file for zero-setup use on Windows and macOS.

## Quick Start (Windows / macOS)

- **Zero install:** Open `TimeFlow.html` directly in Microsoft Edge, Chrome, or Safari.
- **Install as a Windows app (recommended):** After cloning, double-click `Install-TimeFlow-Windows.bat` once. TimeFlow then appears in Start / app search; right-click it there and choose **Pin to taskbar**. Each time you open it from that shortcut it first gets the latest version from GitHub (skipped after 6 seconds or when offline), then opens the `TimeFlow.html` in this folder. Re-run the installer if you move the folder, or if the pinned icon and the open window show as two icons (then unpin and pin again). To remove it, delete the TimeFlow shortcut from the Start menu. To open TimeFlow at sign-in, copy that shortcut into the folder opened by `Win+R` → `shell:startup`; delete the copy to stop.
- **Windows App Window:** Double-click `Open-TimeFlow-Windows.bat` (or in Edge go to **Menu → Apps → Install this site as an app**) to run TimeFlow in its own standalone desktop window.

## Key Features

- **1-Click Project Switching:** Pinned favorite project pills and `Ctrl/Cmd + K` quick switch automatically close the previous running timer and start the new one.
- **Project → Task Code (CCN) Structure:** Each project manages its own task codes (with inline `+ Add code` directly inside the log).
- **Consolidated Totals:** Automatically collapses repeated blocks (`P1 → P2 → P1 → P2`) into unified per-project and per-task-code totals for Today, Week, or any Day, summing exact timestamps before rounding to `0.1 hr` (3-minute round-up).
- **Forgiving Time Input:** Type `604`, `604p`, `18:04`, or `now` with smart AM/PM inference.
- **Persistent Undo/Redo & Backups:** Up to 80 undo/redo steps (`Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z`) plus JSON backup/restore and CSV export.

## Development

```bash
npm install
npm test
npm run build
```
