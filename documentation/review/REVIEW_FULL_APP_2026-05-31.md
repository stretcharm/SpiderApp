# Full App Review (May 31, 2026)

## Scope
- Reviewed current runtime code in `src/engine`, `src/main`, `src/preload`, `src/renderer`, and `src/shared`.
- Reviewed current unit, integration, and Electron E2E tests under `tests/`.
- Compared current behavior against the product contract and prior review notes so already-fixed items were not carried forward as active findings.

## Validation Run
- `npm run lint` completed with 1 warning.
- `npm run type-check` passed.
- `npm test` passed: 9 files, 28 tests.
- `npm run build` passed, with a Node module-type warning for `rollup.config.js`.
- `npm run test:e2e` passed: 3 Electron UI tests.

## Progress Since Review
- Renderer global API declarations now include the real save snapshot shape and window-state API methods, reducing preload/API contract drift.
- Statistics UI now has `Overall`, `1 Suit`, `2 Suits`, and `4 Suits` tabs, top-10 single-line leaderboard rows, overall leaderboard suit labels, best loss streak tracking, and Overall totals for points/moves.
- Stock-deal and invalid-run move attempts now show specific status messages instead of generic failures.
- Main-process routine startup/window logs and renderer debug traces are gated behind explicit debug flags (`SPIDER_DEBUG=1`, renderer `?debug=1`, or renderer `localStorage` key `SPIDER_DEBUG=1`). The temporary `window.__spiderDebug` surface is only exposed when renderer debug mode is enabled.
- The `src/main/main.js` lint warning has been fixed; the latest `npm run lint` passes with no warnings.

## Executive Summary
The core solitaire engine remains the healthiest part of the app: deterministic setup/replay, rule validation, hint ranking, persistence primitives, and baseline tests are in good shape. The app also shows clear progress since the May 22 review: history restore is validated, undo depth is capped, window coordinates are respected, persistence uses async atomic writes, stock-deal handling is centralized, and renderer card-node caching has been added.

The main remaining risks are not basic gameplay correctness. They are maintainability and production hardening issues concentrated in `src/renderer/app.ts`, plus some contract drift around the preload/API declarations that TypeScript currently cannot catch because the renderer file is excluded from checking. The review should be treated as a cleanup and hardening backlog rather than a rewrite request.

## Findings Ordered by Severity

### 1. High: Renderer TypeScript coverage is effectively disabled
- Files:
  - `src/renderer/app.ts`
  - `src/shared/renderer-globals.d.ts`
- Evidence:
  - `src/renderer/app.ts` starts with `// @ts-nocheck`.
  - `SpiderApi.saveGame` is declared as accepting `GameState`, but the renderer actually saves the wrapper returned by `buildSnapshot()` with `version`, `state`, `historyPast`, `historyFuture`, theme/card settings, timing, and recorded seed metadata.
  - `SpiderApi.loadGame` is declared as `Promise<GameState | null>`, but the renderer expects a save snapshot object containing `savedGame.state`.
  - `getWindowState` and `setWindowState` are exposed from preload and used by the renderer, but are missing from `SpiderApi` in `renderer-globals.d.ts`.
- Why this matters:
  - `npm run type-check` passes, but the largest and highest-risk module is outside meaningful type checking.
  - API drift between preload, renderer globals, and real persisted snapshot shape can survive CI and fail only at runtime.
- Recommended fix:
  - Introduce explicit `SaveSnapshot`, `WindowState`, and preload API types.
  - Update `renderer-globals.d.ts` to match the real preload API.
  - Remove `@ts-nocheck` incrementally, starting with persistence/IPC-facing functions rather than the entire renderer at once.

### 2. High: Production build still exposes temporary debug surface and noisy debug logging
- Files:
  - `src/renderer/app.ts`
  - `src/main/main.js`
- Evidence:
  - `window.__spiderDebug` exposes renderer internals and a `forceDevVictory` helper.
  - Many `[debug]` `console.log`/`console.debug` calls remain in move application, undo/redo, completion, victory animation, click-to-move, restore prompts, and startup restore paths.
  - `src/main/main.js` logs startup paths, renderer file paths, renderer console forwarding, and `SET_WINDOW_STATE` payloads.
- Why this matters:
  - Debug output makes real production issues harder to find and can expose user state details in logs.
  - Debug globals create an accidental runtime API that can become depended on during testing or troubleshooting.
- Recommended fix:
  - Gate development-only debug globals and verbose logs behind a single debug flag such as `SPIDER_DEBUG=1`.
  - Keep warnings/errors that represent recoverable faults, but remove routine move/animation/startup trace logs from normal builds.

### 3. High: Renderer remains a very large stateful module with intertwined responsibilities
- File:
  - `src/renderer/app.ts`
- Evidence:
  - One file owns bootstrap, persistence restore, history, timer state, card art, DOM reconciliation, pointer/keyboard input, settings dialogs, statistics, completion recording, and victory animations.
  - Victory animation behavior depends on several mutable flags and counters (`pendingVictoryReturnAnimation`, `pendingVictoryInfo`, `victoryReturnAnimationRunning`, `victoryAnimationRequested`, `activeCompletionAnimations`, timeout IDs).
- Why this matters:
  - Most bug-prone behavior now crosses several local concepts inside a single file, making it hard to test or reason about without launching Electron.
  - Small UI fixes can accidentally affect persistence, completion recording, or animation timing.
- Recommended fix:
  - Extract deep renderer modules with narrow public APIs, starting with the highest-risk clusters:
    1. Save/restore and history management.
    2. Timer lifecycle and completion recording.
    3. Victory animation state machine.
    4. Card art/cache/render reconciliation.
  - Add unit tests around those extracted boundaries before changing behavior.

### 4. Medium: Async save on shutdown is still best-effort
- File:
  - `src/renderer/app.ts`
- Evidence:
  - `queueSave()` debounces `window.spiderApi.saveGame(buildSnapshot())` and does not observe the returned promise.
  - `beforeunload` calls `saveGame(buildSnapshot())` and `persistProgression()`, but those IPC calls are also fire-and-forget.
- Why this matters:
  - The normal atomic write path is good, but the final game/progression state can still be lost if the renderer exits before async IPC writes complete.
  - This matters most after wins, undo/redo, preference changes, or rapid close after a move.
- Recommended fix:
  - Add a flush path that clears pending debounce state and asks main to synchronously complete the latest save before close, or move authoritative shutdown persistence into main process window-close handling.
  - Track save failures and surface a recoverable warning only when persistence is actually at risk.

### 5. Medium: Winnability worker lifecycle has no timeout or exit-only resolution path
- File:
  - `src/main/ipc.ts`
- Evidence:
  - `ANALYZE_WINNABILITY_ASYNC` and `FIND_WINNABLE_SEED_ASYNC` resolve on `message` or `error`.
  - `exit` only logs non-zero codes; it does not resolve the promise if the worker exits without a message.
  - There is no timeout or cancellation path for unexpectedly long worker runs.
- Why this matters:
  - A worker bug or unexpected exit can leave an IPC invocation pending indefinitely.
  - Repeated long or stuck analyses can accumulate workers/listeners during a long app session.
- Recommended fix:
  - Add a shared worker-run helper with timeout, one-shot cleanup, exit handling, and termination on timeout.
  - Return a consistent fallback (`null` or an explicit `{ ok: false }` shape) when the worker does not produce a valid result.

### 6. Medium: Persisted command log can still grow without a practical cap
- Files:
  - `src/renderer/app.ts`
  - `src/engine/commands.js`
- Evidence:
  - Undo history snapshots are capped and strip `commandLog`, which is a good improvement.
  - The active state still retains `commandLog`, and `buildSnapshot()` persists the full active state.
- Why this matters:
  - Long-running games can still produce large save files and heavier clone/save costs, even though undo history itself is bounded.
  - The product contract wants deterministic replay metadata, but the UI does not appear to read back the full command log for normal gameplay decisions.
- Recommended fix:
  - Decide whether persisted `commandLog` is a replay feature or diagnostic metadata.
  - If it is diagnostic, cap or compress it in persisted snapshots.
  - If it is a replay feature, add tests that restore and verify replay hashes so growth is an explicit accepted tradeoff.

### 7. Medium: Renderer restore validation is strong but not directly tested at its boundary
- Files:
  - `src/renderer/app.ts`
  - `tests/`
- Evidence:
  - `validateRestoredState()` now checks structural shape, card validity, duplicate IDs, full deck size, suit distribution, stock deals, completed run cards, and history entries.
  - Existing tests cover engine, hints, interaction helpers, persistence primitives, preferences, progression, IPC constants, and E2E flows, but there are no direct tests for malformed renderer save snapshots.
- Why this matters:
  - Restore hardening is important and fairly complex, but it currently depends on manual review or full-app behavior rather than focused tests.
- Recommended fix:
  - Extract save validation/sanitization into a small module and test corrupted history, duplicate card IDs, missing completed cards, unsupported versions, invalid suit distributions, and partial saves.

### 8. Low: Build and lint warnings should be cleaned up before release packaging
- Files:
  - `src/main/main.js`
  - `rollup.config.js`
  - `package.json`
- Evidence:
  - `npm run lint` reports `_e` is defined but never used in `src/main/main.js`.
  - `npm run build` reports Node reparses `rollup.config.js` as ESM because `package.json` does not specify module type.
- Why this matters:
  - These are not functional failures, but they add noise to CI and can hide more important warnings later.
- Recommended fix:
  - Remove or use the unused catch binding in `main.js`.
  - Either rename Rollup config to an ESM-specific form, make it CommonJS, or add the appropriate package/module configuration with care for Electron CommonJS runtime files.

## Test Coverage Gaps

1. Renderer save/restore hardening
- Add focused tests for invalid save snapshots, invalid history entries, duplicate/missing cards, unsupported save versions, and completed-run restore states.

2. Renderer completion and victory flows
- Add E2E or extracted-module tests for win recording, undo-after-win, recorded seed dedupe, completion animation reduced-motion behavior, and rapid app close after a win.

3. IPC worker failure behavior
- Add tests or a small injectable helper around worker success, worker error, worker exit without message, and timeout.

4. Preload/API contract parity
- Extend contract tests beyond channel names to verify exposed preload method names and ambient renderer API declarations stay aligned.

5. Persistence flush behavior
- Add an integration or E2E test that performs a move, closes quickly, reopens with `SPIDER_USER_DATA_DIR`, and verifies the latest state was restored.

## Prioritized Improvement Backlog

### Short Term
1. Gate or remove production debug logs and `window.__spiderDebug`.
2. Fix the lint warning in `src/main/main.js`.
3. Update `renderer-globals.d.ts` to match the real preload API and save snapshot shape.
4. Add worker timeout/exit handling for async winnability IPC.

### Near Term
1. Extract save snapshot validation/sanitization from `app.ts` and add focused tests.
2. Add a persistence flush strategy for pending saves on close.
3. Decide and document persisted `commandLog` retention behavior.
4. Add preload contract tests for exposed API names and return shapes.

### Mid Term
1. Remove `@ts-nocheck` from `app.ts` incrementally by extracting typed modules.
2. Convert the victory animation state into a small explicit state machine.
3. Expand Electron E2E coverage for restore, preferences, window state, completion, and reduced-motion behavior.
4. Clean up the Rollup module-type warning in a way that does not disrupt CommonJS Electron runtime modules.

## Positive Notes
- Engine determinism, command application, stock-deal rules, same-suit run behavior, and hint ranking have focused tests and clear contracts.
- Main-process persistence uses async atomic temp-file writes and tolerant reads.
- Recent fixes closed several previous review items: bounded undo history, validated restored history, stricter restored-state invariants, async persistence, centralized stock-deal handling, window coordinate restore, and card DOM caching.
- Unit tests, type-check, build, and current E2E suite all pass on this review pass.