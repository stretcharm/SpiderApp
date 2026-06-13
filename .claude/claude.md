# AI Coding Agent Instructions for SpiderApp

# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

## Project Overview
SpiderApp is an Electron desktop implementation of Spider Solitaire.

- Runtime: Electron + CommonJS (engine/main/shared) + TypeScript (renderer)
- Core gameplay: deterministic rules engine in `src/engine/` (plain JS)
- UI: vanilla DOM renderer in `src/renderer/app.ts` (TypeScript, bundled via Rollup)
- Main/preload bridge: `src/main/` + `src/preload/`
- Persistence: JSON files in Electron user data (`savedata/`)

Primary app entry is `dist/main/main.js` (compiled from `src/main/main.js`), with renderer loaded from `src/renderer/index.html`.

### Build Pipeline
Source is compiled before running. Two steps:
1. `tsc -p tsconfig.build.json` — compiles `src/main/`, `src/engine/`, `src/shared/`, `src/preload/` to `dist/`
2. `rollup -c rollup.config.js` — bundles `src/renderer/app.ts` → `dist/renderer/app.js` (IIFE)

`npm run build` runs both steps. `npm start` builds then launches Electron.

## Architecture Patterns

### 1. Main/Preload/Renderer Separation
- `src/main/main.js` creates the window and registers IPC handlers.
- `src/preload/preload.js` is the only bridge to renderer globals.
- Renderer must use exposed APIs (`window.spiderApi`, `window.spiderEngine`, `window.spiderProgression`, `window.spiderInteraction`) and must not rely on Node integration.

When adding capabilities, update all three layers deliberately:
1. Add channel constants in `src/shared/ipc-contracts.js`.
2. Add handlers in `src/main/ipc.js`.
3. Expose preload wrappers in `src/preload/preload.js`.

### 2. Deterministic Engine Core
Engine modules in `src/engine/` are designed for deterministic replay:
- state creation: `createInitialState({ mode, seed })`
- command application: `applyCommand(state, command)`
- rule checks: `enumerateLegalMoves`, `legalStockDeal`, move legality helpers
- reproducibility: `stateHash(state)`

Command flow:
1. Clone prior state.
2. Validate and apply command.
3. Auto-remove completed K-to-A same-suit runs.
4. Refresh win/loss/in-progress status.
5. Append command log entry with before/after hashes.

Prefer preserving this shape whenever adding game rules or new command types.

### 3. JSON Persistence With Atomic Writes
Persistence is in `src/main/persistence.js`:
- `atomicWriteJson(filePath, data)` writes `*.tmp` then renames.
- `readJsonOrDefault(filePath, defaultValue)` returns fallback on missing/invalid files.
- `makeStorePaths(baseDir)` provides game/stats/achievements paths.

Current persisted files:
- `game-state.json`
- `stats.json`
- `achievements.json`

Do not replace atomic writes with direct writes.

### 4. Hint and Interaction Cycling
Hint ranking and interaction helpers are intentional and tested:
- Hint ranking in `src/engine/hint.js`
- Move/hint cycle logic in `src/shared/interaction.js`

Important heuristic behavior:
- Prefer same-suit stack continuation over mixed-suit continuation.
- Prefer valid stack destinations over empty columns.
- Heavily penalize splitting an existing same-suit run.
- For hints, avoid non-productive suggestions (for example moving full top stacks to empty columns).

If you change hint ranking, update `tests/hint.spec.js` accordingly.

## Development Workflows

### Run and Build
```powershell
# Run app (build + launch Electron)
npm start

# Dev with TSC watch + Electron (preferred for active development)
.\rundev.ps1

# Unit/integration tests
npm test

# Type-check only (no emit)
npm run type-check

# Type-check + unit tests (CI gate)
npm run test-ci

# Watch tests
npm run test:watch

# End-to-end tests
npm run test:e2e

# Lint
npm run lint

# Package app
npm run package
```

Note: `npm run dev` only starts `tsc --watch` (no Electron, no Rollup). Use `rundev.ps1` or `npm start` to actually run the app.

PowerShell helper also exists: `runtest.ps1`

### Card Asset Importers
Card set fetch scripts are in `scripts/` and wired in `package.json`:
- `import-cards:hayeah`
- `import-cards:external-vectorcards`
- `import-cards:htdebeer`
- `import-cards:mattcain`
- `import-cards:digitaldesignlabs`
- `import-cards:all`

Renderer supports switching among imported card sets; keep asset path conventions stable when changing these scripts.

## Key File Structure

```text
src/
	engine/        # Pure gameplay rules, commands, hashing, hinting, winnability
	main/          # Electron main process, IPC handlers, persistence
	preload/       # contextBridge exposures for renderer
	renderer/      # DOM-based UI, animations, save/load orchestration
	shared/        # Cross-layer contracts and interaction/progression helpers

tests/
	*.spec.js      # Vitest specs for engine, hints, persistence, IPC contracts
	e2e/           # Playwright E2E flows

assets/cards/    # Card art sets from multiple providers
```

## Code Conventions

### JavaScript Style
- Use CommonJS (`require`, `module.exports`) consistently.
- Keep modules focused and single-purpose.
- Preserve existing naming where possible (`sourceColumn`, `startIndex`, `targetColumn`).

### Engine Changes
- Avoid hidden nondeterminism in engine code.
- Keep `createInitialState` + command replay deterministic for identical seed and commands.
- Maintain `commandLog` semantics (`sequence`, `beforeHash`, `afterHash`).
- Keep scoring/status updates centralized in command flow.

### Renderer Changes
- Renderer state is large and UI-heavy; prefer small, localized edits.
- Respect save schema versioning in `src/renderer/app.ts` (`CURRENT_SAVE_VERSION`).
- When save format changes, add migration/compatibility handling in restore logic.

### IPC Changes
- Add/modify channel names only in `src/shared/ipc-contracts.js`.
- Keep handler return shapes predictable (`{ ok: true }` / `{ ok: false, error }` or nullable payloads).

## Common Pitfalls

### Gameplay Rules
- Stock deal is illegal when any column is empty.
- Only descending same-suit sequences are movable as a run.
- Destination stack matching is rank-based (`destinationTop.rank === movingHead.rank + 1`), regardless of suit.

### Hint Behavior Regressions
- Changes that seem neutral often alter best-hint ordering.
- Same-suit continuation priority and anti-split penalty are expected behavior.

### Persistence Regressions
- Avoid partial writes; keep atomic temp-file rename flow.
- Do not assume files always parse; callers rely on default fallback behavior.

## Testing Expectations

- Run targeted Vitest specs for touched modules first.
- Run full `npm test` before concluding non-trivial changes.
- For hint/ranking changes, verify `tests/hint.spec.js` explicitly.
- For persistence changes, verify `tests/persistence.spec.js`.
- For IPC/bridge changes, verify `tests/ipc-contracts.spec.js` and related integration behavior.

## Change Checklist
Before finishing a change, verify:
1. IPC contract/main handler/preload exposure remain aligned.
2. Engine determinism is preserved for same seed + command sequence.
3. Hint ordering still reflects intended strategy.
4. Persistence still uses atomic writes and tolerant reads.
5. Relevant tests pass.

## Environment Notes
- User data directory can be overridden with `SPIDER_USER_DATA_DIR` (used in `src/main/main.js`).
- Default app persistence is under Electron `app.getPath("userData")` in `savedata/`.

---

Last updated: April 30, 2026
