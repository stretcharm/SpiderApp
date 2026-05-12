---
title: "Migration: Migrate shared contracts and types to TypeScript"
labels: migration, high-priority
---

## Summary

Convert `src/shared` to TypeScript-first: move IPC contracts, preferences schema, and interaction helpers to `.ts`, add/expand type definitions used by renderer and main.

## Tasks

- Convert `ipc-contracts.js` -> `ipc-contracts.ts` and keep type-safe payloads.
- Convert `preferences-schema.js` -> `preferences-schema.ts` and export runtime types.
- Convert `interaction.js` -> `interaction.ts` or ensure typed wrappers exist.
- Add `types.d.ts` or expand `src/engine/types.d.ts` where shared types belong.

## Acceptance criteria

- `src/shared` files compiled under TypeScript config with no runtime behavior change.
- IPC contract types consumed by `preload` and `main` handlers.
