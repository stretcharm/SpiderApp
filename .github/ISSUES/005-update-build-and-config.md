---
title: "Migration: Update build, rollup and tsconfig for incremental TS migration"
labels: migration, infra, high-priority
---

## Summary

Adjust build tooling and TypeScript config to support mixed JS/TS code during incremental migration and ensure outputs for Electron renderer and main.

## Tasks

- Update `tsconfig.json` / `tsconfig.build.json` to include `src/**/*.ts` and allow JS interop (`allowJs`, `checkJs` optionally).
- Update `rollup.config.js` or build scripts to compile TypeScript for renderer and main, keeping dev fast.
- Add Node/Electron type packages to `devDependencies` (`@types/node`, `@types/electron`) and update lint rules.

## Acceptance criteria

- Local dev run (`npm run dev`) still works; build produces expected outputs.
- CI adjusted to compile TypeScript and run tests.
