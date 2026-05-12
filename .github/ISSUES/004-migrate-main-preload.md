---
title: "Migration: Migrate main process and preload to TypeScript"
labels: migration, area-main, high-priority
---

## Summary

Convert `src/main` and `src/preload` files to TypeScript, ensuring IPC handlers and preload exposures are strongly typed.

## Tasks

- Convert `src/main/ipc.js`, `src/main/main.js`, `src/main/persistence.js`, `src/main/winnability-worker.js` to `.ts`.
- Ensure `preload.js` (or `preload.ts`) fully types `contextBridge` exposures used by renderer.
- Update Electron build/tsconfig to include main/preload compilation outputs.

## Acceptance criteria

- Main process builds without runtime regressions.
- IPC handler types align with `src/shared` contract types.
