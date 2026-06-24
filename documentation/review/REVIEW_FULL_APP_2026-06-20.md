# Full App Review (June 20, 2026)

## Scope
- Reviewed current runtime code in `src/engine`, `src/main`, `src/preload`, `src/renderer`, and `src/shared`.
- Reviewed build pipeline (`tsconfig.build.json`, `rollup.config.js`, `package.json`), tests under `tests/`, and CI (`.github/workflows/ci.yml`).
- Compared current behavior against the May 31, 2026 review so already-fixed items were not re-reported as active findings.

## Validation Run
- `npm run lint` — clean, no warnings.
- `npm run type-check` — passed.
- `npm test` — 13 files, 50 tests passed.
- `npm run build` — passed, with one known Node `MODULE_TYPELESS_PACKAGE_JSON` warning for `rollup.config.js`.
- `npm run test:e2e` — not run this pass (E2E is currently disabled in CI; see Finding 4).

## Progress Since May 31 Review
- Debug logging in the renderer is now gated behind `RENDERER_DEBUG` (`?debug=1` / `localStorage SPIDER_DEBUG=1`). Only one ungated `console.*` call remains, and `window.__spiderDebug` is only attached when `RENDERER_DEBUG` is true. The earlier "production debug surface" finding is effectively resolved.
- Main-process verbose logging is gated behind `SPIDER_DEBUG=1`; the previous lint warning in `main.js` is gone (`npm run lint` is clean).
- A shutdown flush path now exists: `flushPendingSave()` is called from `visibilitychange`, `pagehide`, and `beforeunload` (the May finding asked for this).
- The winnability worker now rejects all pending requests on `error` and on non-zero `exit`, and resets the worker handle (the May "no exit resolution path" gap is partially closed).
- All dynamic values injected via `innerHTML` (including high-score `seed` strings) are routed through `escapeHtml(...)`; the earlier escaping concern is resolved.
- Statistics UI, leaderboards, and progression persistence batching (closed issues #35/#37) are in place.
- Dependency/toolchain upgrades landed (Electron 42, electron-builder 26, vitest 4, Rollup plugins).

## Executive Summary
The engine remains the healthiest part of the app and is well covered by tests. The headline issue this pass is **not gameplay correctness** — it is a build/test integrity problem introduced by the in-flight JS→TS migration: every migrated module exists as **both a `.js` and a `.ts` file**, and the two paths have already diverged. The production build compiles the `.ts` files; the test suite imports the `.js` files. The result is that `npm test` is green while exercising code the app does not ship. That undermines the value of the whole suite for those modules and should be treated as the top priority.

The remaining findings are smaller hardening/hygiene items. This is a cleanup-and-integrity backlog, not a rewrite.

## Findings Ordered by Severity

### 1. High: Duplicate `.js`/`.ts` sources — tests validate stale code the app does not ship
- Files (every pair is git-tracked):
  - `src/main/ipc.js` + `src/main/ipc.ts`
  - `src/main/persistence.js` + `src/main/persistence.ts`
  - `src/main/winnability-service.js` + `src/main/winnability-service.ts`
  - `src/main/winnability-worker.js` + `src/main/winnability-worker.ts`
  - `src/preload/preload.js` + `src/preload/preload.ts`
  - `src/shared/index.js` + `.ts`, `interaction.js` + `.ts`, `progression.js` + `.ts`, `ipc-contracts.js` + `.ts`, `persist-key.js` + `.ts`, `preferences-schema.js` + `.ts`
- Evidence:
  - When a `.ts` and `.js` share a basename, `tsc -p tsconfig.build.json` compiles the **`.ts`** and ignores the `.js`. Confirmed: `dist/main/ipc.js` carries the TypeScript `__importStar`/`"use strict"` preamble, i.e. it was emitted from `ipc.ts`.
  - Vitest (Vite resolution) resolves an extensionless `require("../src/shared/progression")` to the **`.js`** first. Confirmed with a throwaway probe: `require("../src/shared/progression").createDefaultModeStats` is `undefined`, but `createDefaultModeStats` is a named export that exists **only** in `progression.ts`. So the test loaded `progression.js`.
  - The two paths have already drifted. `SAVE_PROGRESSION` (channel, IPC handler, and preload wrapper) still exists in `ipc-contracts.js` / `ipc.js` / `preload.js`, but was removed from the `.ts` versions during the #37 batching work. The app (running the `.ts`) no longer has that handler; the tests still load the `.js` that does.
- Why this matters:
  - `npm test` is green for `progression`, `interaction`, `preferences-schema`, `persist-key`, `ipc-contracts`, `persistence`, and `winnability-service`, but it is testing the **dead `.js` copies**, not the shipped `.ts`. Behavioral regressions in the real source can pass CI undetected.
  - It is a latent footgun: a developer editing `src/main/ipc.js` to fix a bug will see no effect at runtime, because `ipc.ts` is what compiles.
- Recommended fix:
  - Delete the superseded `.js` duplicates now that the `.ts` versions are authoritative. After deletion, the existing `*.spec.js` files (extensionless requires) will resolve the `.ts` source through Vitest's transform, so the suite finally covers shipped code.
  - Verify the suite still passes after deletion and add a guard (lint rule or a tiny test) that fails if a `.js` and `.ts` ever share a basename under `src/`.

### 2. Medium: Winnability worker IPC has no timeout/watchdog
- File: `src/main/winnability-service.ts`
- Evidence:
  - Pending requests reject on `worker.on('error')` and on `exit` with a non-zero code. There is no rejection path for a worker that **exits cleanly (code 0) without posting a message**, and no timeout for a worker that simply hangs.
  - `sendRequest()` stores the promise in `pending` and resolves only on a matching `message`.
- Why this matters:
  - A stuck or silently-exiting analysis leaves the renderer's `ANALYZE_WINNABILITY_ASYNC` / `FIND_WINNABLE_SEED_ASYNC` invocation pending indefinitely, with no fallback.
- Recommended fix:
  - Add a per-request timeout in `sendRequest()` that rejects (or resolves to a defined `null` fallback) and terminates/recreates the worker. Reject pending entries on **any** exit, not only non-zero codes.

### 3. Medium: Renderer remains untyped (`@ts-nocheck`) and monolithic
- File: `src/renderer/app.ts` (4,863 lines, single `@ts-nocheck` at the top)
- Evidence:
  - The largest and most behavior-rich module is excluded from type checking, even though `renderer-globals.d.ts` now declares the real preload/API/save-snapshot shapes.
  - It still owns bootstrap, restore, history, timer, card art, DOM reconciliation, input, dialogs, statistics, completion recording, and victory animation.
- Why this matters:
  - API drift between preload, renderer globals, and the persisted snapshot can survive CI because nothing type-checks the consumer.
  - This is partially tracked by #11 (split renderer monolith), but the **type-safety** angle (removing `@ts-nocheck`) is a distinct, independently shippable improvement.
- Recommended fix:
  - Remove `@ts-nocheck` incrementally by extracting typed leaf modules (start with save/restore + history, then timer/completion, then the victory-animation state machine), checking each under `tsconfig.json` as it lands.

### 4. Medium: CI gate does not exercise shipped code paths
- File: `.github/workflows/ci.yml`
- Evidence:
  - CI runs `lint`, `npm test`, and `package:dir`. It does **not** run `npm run type-check` (the `test-ci` script that does exists but is unused), and the Electron E2E step is commented out.
  - Combined with Finding 1, `npm test` validates the `.js` duplicates rather than the compiled `.ts` the package step ships.
- Why this matters:
  - The green checkmark overstates confidence: the renderer is `@ts-nocheck`, the unit tests hit dead `.js`, and no end-to-end flow runs.
- Recommended fix:
  - Switch CI to `npm run test-ci` (type-check + tests) once Finding 1 is fixed, and re-enable a minimal E2E smoke (the suite passed in the May review). Keep `package:dir` as the packaging smoke.

### 5. Low: Save-on-exit is still best-effort
- File: `src/renderer/app.ts`
- Evidence:
  - `flushPendingSave()` clears the debounce and calls `saveGame(buildSnapshot())`, but the IPC call is fire-and-forget; on `beforeunload` the renderer cannot await it.
- Why this matters:
  - The latest state can still be lost if the process exits before the async write completes — most likely right after a win, undo/redo, or a rapid close.
- Recommended fix:
  - Move authoritative shutdown persistence into the main process window-close handler (write the last snapshot synchronously there), or have the renderer hand the final snapshot to main before close.

### 6. Low: Housekeeping
- `test-results/.last-run.json` is committed even though `.gitignore` lists `test-results/*`. Run `git rm --cached test-results/.last-run.json`.
- `rollup.config.js` still triggers `MODULE_TYPELESS_PACKAGE_JSON` on every build. Resolve it without breaking the CommonJS Electron runtime (e.g. rename to `rollup.config.mjs`, since the renderer build is independent of the CJS `dist` output).

## Test Coverage Gaps
1. After Finding 1 is fixed, the existing specs will finally cover the shipped `.ts`; re-confirm pass and add coverage for any `.ts`-only behavior the `.js` specs never reached (e.g. the batched progression-save path).
2. Winnability worker failure modes: timeout, clean-exit-without-message, error, and worker-recreation after reset.
3. Renderer save/restore: focused tests for malformed snapshots, duplicate/missing cards, unsupported versions (currently only exercised indirectly).
4. A persistence-flush E2E: make a move, close fast, reopen with `SPIDER_USER_DATA_DIR`, assert latest state restored.

## Prioritized Backlog
### Short Term
1. Delete superseded `.js` duplicates; make the suite run against `.ts`; add a same-basename guard. (Finding 1)
2. Untrack `test-results/.last-run.json`; fix the Rollup module-type warning. (Finding 6)

### Near Term
1. Add timeout/watchdog + reject-on-any-exit to the winnability worker. (Finding 2)
2. Move CI to `test-ci` and re-enable an E2E smoke. (Finding 4)

### Mid Term
1. Remove `@ts-nocheck` from the renderer incrementally via typed module extraction. (Finding 3, complements #11)
2. Make shutdown persistence authoritative in the main process. (Finding 5)

## Positive Notes
- Engine determinism, command flow, stock-deal rules, same-suit run handling, and hint ranking remain well-tested and unaffected by the duplication issue (the engine has no `.js`/`.ts` shadowing).
- Renderer debug surface and verbose logging are now properly flag-gated.
- Persistence uses async atomic writes; restore validation is thorough; `innerHTML` injection is consistently escaped.
- Lint, type-check, unit tests, and build all pass on this review pass.
