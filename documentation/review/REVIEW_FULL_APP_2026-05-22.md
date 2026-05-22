# Full App Code Review (May 22, 2026)

## Scope
- Reviewed current runtime-relevant code in `src/engine`, `src/main`, `src/preload`, `src/renderer`, `src/shared`.
- Reviewed current tests in `tests/` and e2e coverage entry points.
- Validated baseline health with:
  - `npm test` (all passing)
  - `npm run type-check` (passing)

## Executive Summary
The app is functionally healthy and core gameplay logic is deterministic, with passing unit tests and clean async persistence primitives in main process TypeScript modules. The biggest risks are now maintainability and contract drift during the JS/TS transition, plus persistence restore hardening gaps that can still cause runtime crashes with malformed saved history data.

## Progress Update (May 22, 2026)
- **Status:** In-progress — short-term fixes started.
- **Work begun:**
  - Addressing JS/TS contract drift for IPC and preload layers (short-term backlog #1).
  - Adding history-array validation on restore to avoid crash-on-undo (short-term backlog #2).
  - Normalizing `analyzeWinnability` return shape for error paths (short-term backlog #3).
- **Next actions:** Run full test suite, implement targeted fixes, and re-run tests to verify.

### Latest Actions (May 22, 2026)
- **Completed:**
  - Added sanitization for restored `historyPast`/`historyFuture` entries so invalid snapshots are dropped safely.
  - Bounded `MAX_HISTORY_DEPTH` to a practical default (500) to avoid unbounded memory growth.
  - Ensured `createWindow` respects persisted `x/y` coordinates and only centers when no coordinates are provided.
  - Normalized `analyzeWinnability` to always return a complete `WinnabilityResult` shape (includes `difficulty`).
  - Added a unit test (`tests/winnability.spec.js`) to assert `analyzeWinnability` returns `status`, `runsCompleted`, and `difficulty`.
  - Ran full test suite — all tests passing after the changes.
- **In-progress:** Summarize these fixes here and request review; consider adding targeted restore-corruption tests for renderer-level restore flows.

## Findings (Ordered by Severity)

### 1. Critical: JS/TS contract drift can hide runtime integration regressions
- Files:
  - `src/shared/ipc-contracts.ts`
  - `src/shared/ipc-contracts.js`
  - `src/preload/preload.ts`
  - `src/preload/preload.js`
  - `tests/ipc-contracts.spec.js`
- Evidence:
  - `src/shared/ipc-contracts.ts` includes `GET_WINDOW_STATE` and `SET_WINDOW_STATE`.
  - `src/shared/ipc-contracts.js` does not include those channels.
  - `src/preload/preload.ts` exposes `getWindowState` and `setWindowState`; `src/preload/preload.js` does not.
  - `tests/ipc-contracts.spec.js` validates the JS contract shape only, and does not assert window-state channels.
- Why this matters:
  - During mixed JS/TS builds, source-of-truth ambiguity can let tests pass while one runtime path is missing channels/APIs.
  - This is a classic migration hazard: duplicated modules with diverging behavior.
- Recommended fix:
  - Choose one source of truth (prefer TS), delete or freeze duplicate JS versions for these modules, and update tests to assert the runtime contract from the same source the app uses in `dist/`.

### 2. High: Restored undo/redo history is not validated, allowing crash-on-undo from malformed save
- Files:
  - `src/renderer/app.ts`
- Evidence:
  - `validateRestoredState` validates only `savedGame.state`.
  - `restoreFromPersistence` directly assigns `historyPast = savedGame.historyPast || []` and `historyFuture = savedGame.historyFuture || []`.
  - `undoMove` assumes popped history entries are valid states (`ensureStateShape(historyPast.pop())`).
- Why this matters:
  - A corrupted or tampered save can inject invalid history entries that crash gameplay as soon as undo/redo is invoked.
- Recommended fix:
  - Add strict validators for `historyPast/historyFuture` entries (or drop them entirely on restore unless validated).
  - Fallback to empty history arrays when validation fails.

### 3. High: Restored state validation does not enforce card identity/uniqueness invariants
- Files:
  - `src/renderer/app.ts`
- Evidence:
  - `validateRestoredState` checks structural shape and card property ranges but does not verify deck invariants (e.g., total card count, duplicate IDs/cards across columns/stock/completed runs).
- Why this matters:
  - Structurally valid but semantically invalid state can still enter runtime and break move logic, hinting, animation assumptions, or scoring consistency.
- Recommended fix:
  - Extend validation to enforce invariants:
    - total cards and expected mode distribution
    - unique card IDs
    - no card duplicated across zones

### 4. High: Restored window position is effectively overridden on startup
- Files:
  - `src/main/main.js`
- Evidence:
  - Window bounds are restored from saved state, but `mainWindow.center()` is called in `ready-to-show`.
- Why this matters:
  - Persisted `x/y` is ignored in practice, causing unexpected window placement each launch.
- Recommended fix:
  - Do not call `center()` when valid restored coordinates exist.

### 5. Medium: Primary renderer file bypasses TypeScript safety entirely
- Files:
  - `src/renderer/app.ts`
- Evidence:
  - File begins with `// @ts-nocheck`.
- Why this matters:
  - `npm run type-check` gives a false sense of safety because the most complex module is excluded.
  - Defects in state transitions and DOM assumptions are less likely to be caught pre-runtime.
- Recommended fix:
  - Remove `@ts-nocheck` incrementally by splitting the module and introducing typed boundaries for state, commands, and persistence snapshot shapes.

### 6. Medium: Undo history is effectively unbounded, still a memory-growth risk in long sessions
- Files:
  - `src/renderer/app.ts`
- Evidence:
  - `MAX_HISTORY_DEPTH = Number.MAX_SAFE_INTEGER`.
- Why this matters:
  - Long play sessions can retain large snapshot arrays in memory (even after commandLog stripping), increasing GC pressure and potential renderer slowdown.
- Recommended fix:
  - Introduce a practical cap (for example 100-500), optionally user-configurable.

### 7. Medium: Async save on unload is best-effort and not guaranteed to flush
- Files:
  - `src/renderer/app.ts`
- Evidence:
  - In `beforeunload`, save calls are fire-and-forget (`window.spiderApi.saveGame(buildSnapshot())`).
- Why this matters:
  - On abrupt close/process termination, final state can still be lost.
- Recommended fix:
  - Add a synchronous/flush-like handoff path in main process for shutdown, or persist more eagerly on critical transitions.

### 8. Medium: Winnability API contract is internally inconsistent on error path
- Files:
  - `src/engine/winnability.js`
- Evidence:
  - Error path in `analyzeWinnability` returns `{ status: 'uncertain', runsCompleted: 0 }` without `difficulty`, while normal paths include `difficulty`.
- Why this matters:
  - Consumers must handle a shape that violates the documented result structure, increasing UI branching and risk of undefined behavior.
- Recommended fix:
  - Always return a full `WinnabilityResult` shape, including a conservative `difficulty` fallback.

## Test Coverage Gaps

1. IPC contract parity tests are incomplete
- `tests/ipc-contracts.spec.js` does not assert window-state channels and validates a stale JS contract file shape.

2. No restore-hardening tests for malformed history snapshots
- Missing tests for corrupted `historyPast/historyFuture` and invalid snapshot entries.

3. No tests for state invariants during restore
- Missing tests for duplicate card IDs, missing cards, overfull zones, and impossible totals.

4. No tests for window state restore behavior
- Missing integration coverage that restored `x/y` survives startup logic.

## Improvements Backlog (Prioritized)

### Short Term (1-2 days)
1. Remove JS/TS contract drift for IPC and preload layers.
2. Add history array validation on restore (or drop invalid history safely).
3. Ensure `analyzeWinnability` always returns complete shape.
4. Update `tests/ipc-contracts.spec.js` to include current channels and source-of-truth.

### Near Term (1 week)
1. Add invariant checks in `validateRestoredState` (uniqueness, counts, distribution).
2. Fix `mainWindow.center()` override when restored bounds are present.
3. Set a bounded undo history depth with reasonable default.
4. Add restore-corruption tests and startup window-state tests.

### Mid Term
1. Split `src/renderer/app.ts` into typed submodules.
2. Remove `@ts-nocheck` and enforce typed snapshot/state interfaces.
3. Add resilience metrics/logging around persistence failures and recovery paths.

## Positive Notes
- Engine command flow and deterministic behavior remain strong.
- Main-process persistence is async and uses atomic temp-file write + rename.
- Baseline tests are fast and stable (`27/27` passing), giving a good platform for expanding edge-case coverage.
