**Migration Plan: Incremental JS → TypeScript**

Overview
- Goal: improve type-safety across the codebase while preserving deterministic engine behavior and Electron runtime correctness.
- Strategy: incremental, area-by-area migration with tests and CI verification.

Priority order (recommendation)
1. `src/shared` — IPC contracts, preferences, interaction (high impact, central types).
2. `src/engine` — deterministic core (state, commands, deck, rng, rules, hint) — medium priority.
3. `src/main` + `src/preload` — Electron main process and preload bridge (high priority for typed IPC).
4. Build and CI changes — enable mixed JS/TS, ensure compilation and test steps.
5. Renderer `src/renderer` — migrate UI modules once shared and engine types are stable.

Notes
- Keep migrations small: one area per PR.
- Maintain existing runtime outputs; add tests where gaps exist.
- Add or reuse `src/engine/types.d.ts` for common domain types.

Suggested first action: run the inventory issue (see .github/ISSUES/001-inventory-and-analysis.md) and attach its results.

---

## Current Status (updated 2026-06-20)

Migrated to TypeScript: `src/shared` (index, interaction, progression, ipc-contracts,
persist-key, preferences-schema), `src/main` (ipc, persistence, winnability-service,
winnability-worker), `src/preload`. Still JavaScript: `src/engine/*` and `src/main/main.js`.
Renderer (`src/renderer/app.ts`) is TypeScript but carries `// @ts-nocheck` (see #50).

### Critical migration-hygiene gap (see #48)
Each migrated module was converted to `.ts` **without removing the original `.js`**, and
both copies are still git-tracked. This creates a dual-source hazard:

- `tsc -p tsconfig.build.json` compiles the **`.ts`** (same-basename `.js` is ignored), so
  the **app ships the `.ts`**.
- Vitest resolves extensionless `require()` to the **`.js`** first, so the **tests load the
  `.js`**.

The two have already drifted (e.g. the `SAVE_PROGRESSION` channel/handler/preload wrapper
removed from the `.ts` during #37 still lives in the `.js`). Net effect: `npm test` is green
while exercising code the app does not run.

### Required cleanup step (do this before further migration)
1. Delete the superseded `.js` duplicates for every migrated module. Once removed, the
   existing `*.spec.js` files resolve the `.ts` through Vitest's transform and finally cover
   shipped code.
2. Confirm `npm test` passes against the `.ts` source.
3. Add a guard (lint rule or meta-test) that fails if any `.js` and `.ts` share a basename
   under `src/`, so future migrations cannot re-introduce the shadow.
4. Move CI to `npm run test-ci` (type-check + tests) so the gate covers the compiled source
   (see #51).

### Tracking
- #48 — remove duplicate `.js`/`.ts` sources; make tests run against shipped TS (high).
- #50 — remove `@ts-nocheck` from the renderer incrementally.
- #51 — CI: add type-check + E2E smoke.
- See `documentation/review/REVIEW_FULL_APP_2026-06-20.md` for full context.
