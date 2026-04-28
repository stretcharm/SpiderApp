# Improvements — Optimization, Simplification & Maintainability

## Overview

This document covers improvements for optimization, simplification, maintainability, reliability, and cross-platform readiness (Tauri, Android, iOS, Mac, Linux). Items are grouped by category and prioritized within each.

---

## A. Performance & Optimization

### A1. Incremental DOM Updates (High Priority)
**Current:** `render()` destroys all DOM with `innerHTML = ""` and rebuilds 104+ card elements.  
**Improvement:** Diff the previous and next state, then only move/add/remove DOM nodes that changed. Use `data-card-id` as keys for reconciliation. Cards that stay in the same position get no DOM mutation.  
**Impact:** Eliminates layout thrashing, reduces GC pressure, preserves image decode cache, enables smoother animations.

### A2. Replace `JSON.parse(JSON.stringify())` with `structuredClone()`
**Current:** Deep cloning via JSON serialization round-trip on every move, undo, redo.  
**Improvement:** Use `structuredClone()` (available in all target environments). For known shapes, a manual shallow-copy function is even faster:
```js
function cloneState(s) {
  return {
    ...s,
    columns: s.columns.map(c => ({ down: [...c.down], up: [...c.up] })),
    stockDeals: s.stockDeals.map(d => [...d]),
    completedRunCards: [...(s.completedRunCards || [])],
    commandLog: [...s.commandLog]
  };
}
```
**Impact:** ~5-10x faster cloning for game state objects.

### A3. Cap or Compress Undo History
**Current:** Every move stores a full deep clone of the entire game state.  
**Improvement:** Options:
1. **Command replay:** Store only the command + minimal reverse data (moved cards, flipped card). Undo replays from initial state or nearest checkpoint.
2. **Depth cap:** Limit to last 200 moves. Sufficient for any practical game.
3. **Incremental snapshots:** Store full snapshot every N moves, store diffs in between.  
**Impact:** Reduces memory from O(n × state_size) to O(n × command_size) or O(1) with a cap.

### A4. Cache Card Art Elements
**Current:** On every render, 104+ `new Image()` objects are created, each triggering a new fetch/decode cycle.  
**Improvement:** Pre-build a cache of card art elements at theme-change time. Clone cached nodes with `element.cloneNode(true)` during render.  
**Impact:** Eliminates redundant image loading; faster render cycles.

### A5. Throttle `optimizeCardSizing()` Calls
**Current:** Called via `requestAnimationFrame` on every render plus on resize.  
**Improvement:** Skip re-computation if the board dimensions and column counts haven't changed since the last calculation. Cache the previous inputs and outputs.  
**Impact:** Saves DOM measurement and CSS variable updates on most renders.

### A6. Lazy-Render Off-Screen Cards
**Current:** All face-down cards get full SVG markup or art images even though they're visually just card backs.  
**Improvement:** For face-down cards, use a single shared CSS background or a tiny inline SVG. Only render full card art when cards are face-up.  
**Impact:** Reduces initial DOM complexity by ~40-50% for face-down cards.

---

## B. Simplification

### B1. Extract Renderer into Focused Modules
**Current:** `app.js` is 1600+ lines handling everything.  
**Improvement:** Split into:
- `renderer/board.js` — DOM rendering and card element creation
- `renderer/input.js` — pointer/drag/keyboard event handling
- `renderer/animation.js` — FLIP animations, completion flights
- `renderer/settings.js` — settings dialog management
- `renderer/statistics.js` — stats dialog rendering
- `renderer/assets.js` — card art URL resolution and caching
- `renderer/game-state.js` — state management, undo/redo, save/load
- `renderer/app.js` — bootstrap and wiring only  
**Impact:** Each file becomes testable in isolation; easier to navigate and maintain.

### B2. Eliminate Duplicate Dropdowns
**Current:** Mode and Theme appear in both the topbar and settings dialog, requiring manual sync.  
**Improvement:** Remove mode/theme from the topbar. Use the settings dialog as the single place for configuration. The topbar can show the current mode/theme as read-only text.  
**Impact:** Removes sync logic, reduces HTML duplication, fewer event handlers.

### B3. Consolidate Stock Deal Handlers
**Current:** Three separate inline handlers for deal stock (button, stock pile, keyboard).  
**Improvement:** Single `handleDealStock()` function referenced by all three.  
```js
function handleDealStock() {
  try { applyMove({ type: "DEAL_STOCK" }); }
  catch { setStatusDetail("Cannot deal stock right now."); }
}
```
**Impact:** Single point of change for deal behavior.

### B4. Simplify Card Art Resolution
**Current:** `getCardFrontUrl()` has a switch statement with 5 cases, each with different naming conventions.  
**Improvement:** Define an asset manifest per card set:
```js
const ASSET_MANIFESTS = {
  hayeah: { pattern: (rank, suit) => `hayeah/svg-cards/${rankName(rank)}_of_${suit}.svg` },
  // ...
};
```
**Impact:** Adding new card sets becomes data-driven, not code changes.

### B5. Remove `cardSetSelectEl` Legacy Code
**Current:** `bootstrap()` checks for `#cardSetSelect` which doesn't exist in the HTML.  
**Improvement:** Remove the dead code block.  
**Impact:** Cleaner bootstrap, less confusion.

---

## C. Maintainability

### C1. Add TypeScript (Medium-Term)
**Current:** Plain JavaScript with no type safety.  
**Improvement:** Migrate to TypeScript incrementally:
1. Start with the engine (pure functions, easy to type).
2. Add types for state, command, and move interfaces.
3. Type the shared modules (interaction, progression, ipc-contracts).
4. Type the renderer last (most complex).  
**Impact:** Catches type errors at build time; essential for multi-platform codebases.

### C2. Define State & Command Interfaces Centrally
**Current:** State shape is implicit — you have to read `createInitialState()` to know the fields.  
**Improvement:** Create a `src/shared/types.js` (or `.ts`) defining:
```typescript
interface GameState { mode: number; seed: string; columns: Column[]; ... }
interface MoveCommand { type: 'MOVE'; sourceColumn: number; startIndex: number; targetColumn: number; }
interface DealCommand { type: 'DEAL_STOCK'; }
type Command = MoveCommand | DealCommand;
```
**Impact:** Single source of truth for data shapes; auto-documentation.

### C3. Adopt ESM Throughout
**Current:** CommonJS `require`/`module.exports` everywhere.  
**Improvement:** Convert to ES modules (`import`/`export`). ESM is:
- The standard for browser-side code.
- Required by Tauri (Rust + web frontend).
- Better for tree-shaking and bundling.
- Supported in modern Node.js and Electron.  
**Impact:** Required for cross-platform target compatibility.

### C4. Add a Bundler (Vite or esbuild)
**Current:** No bundler. The renderer loads a single `app.js` via `<script>` tag. Engine is loaded via preload `require()`.  
**Improvement:** Use Vite (already compatible with Vitest) to:
- Bundle renderer modules.
- Enable ESM imports in the renderer.
- Enable hot module replacement during development.
- Produce optimized production builds.  
**Impact:** Unlocks module splitting (B1), tree-shaking, and is standard for Tauri apps.

### C5. Add README.md
**Current:** No README.  
**Improvement:** Create a comprehensive README covering:
- Project description and screenshots.
- Prerequisites (Node.js version, etc.).
- Setup: `npm install`, asset imports.
- Scripts: `npm start`, `npm test`, `npm run package`.
- Architecture overview diagram.
- Contributing guidelines.  
**Impact:** Essential for onboarding and open-source readiness.

### C6. Improve Test Coverage
**Current:** 17 unit tests + 3 e2e tests. Coverage gaps in:
- Multi-card run moves, cross-suit restriction edge cases
- Win/loss condition transitions  
- Corrupted save recovery
- UI interaction edge cases
- Hint algorithm tie-breaking
- All stock depletion scenarios  
**Improvement:** Target 80%+ line coverage. Add:
- Engine edge case tests (empty columns, last stock deal, double completion).
- Renderer unit tests (extract pure functions to test).
- Integration tests for the save/restore round-trip.
- Visual regression tests (screenshot comparison for card layouts).  
**Impact:** Prevents regressions, especially during cross-platform port.

---

## D. Reliability

### D1. Validate Persisted State on Load
**Current:** `restoreFromPersistence()` assigns `state = savedGame.state` without validation.  
**Improvement:** Add a `validateState(state)` function that checks:
- `columns` is an array of exactly 10 objects.
- Each column has `up` and `down` arrays.
- All cards have valid `id`, `suit`, `rank`.
- Total card count is consistent (104 minus completed).
- Score, moves, completedRuns are numbers.
- On failure, log a warning and start a new game.  
**Impact:** Prevents crashes from corrupted saves.

### D2. Fix Undo Stack Ordering Bug
**Current:** `historyPast.push(state)` happens BEFORE `applyCommand()`. If the command throws, the undo stack has an extra entry and `historyFuture` is already cleared.  
**Improvement:**
```js
function applyMove(move) {
  const snapshot = cloneState(state);
  const result = window.spiderEngine.applyCommand(state, move);
  // Only modify history after confirmed success:
  historyPast.push(snapshot);
  historyFuture = [];
  state = ensureStateShape(result.state);
  // ...
}
```
**Impact:** Eliminates potential state corruption on illegal moves.

### D3. Pause Timer on Window Blur/Minimize
**Current:** Timer runs continuously via `Date.now()` arithmetic.  
**Improvement:** Listen for `document.visibilitychange`:
```js
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    elapsedBaseMs += Date.now() - elapsedStartedAtMs;
  } else {
    elapsedStartedAtMs = Date.now();
  }
});
```
**Impact:** Fair speed-run leaderboard; accurate play-time tracking.

### D4. Guard Keyboard Shortcuts Against Input Fields
**Current:** Pressing "N" in a text input starts a new game.  
**Improvement:** Check `event.target`:
```js
if (event.target.matches('input, select, textarea')) return;
```
**Impact:** Prevents accidental game resets while configuring settings.

### D5. Make Persistence Async
**Current:** `fs.writeFileSync` / `fs.readFileSync` in main process.  
**Improvement:** Use `fs.promises.*` async APIs. The IPC handlers are already async, so this is a drop-in change.  
**Impact:** Prevents main-process event loop blocking during disk I/O.

### D6. Add Save Format Versioning
**Current:** `buildSnapshot()` sets `version: 1` but `restoreFromPersistence()` never checks it.  
**Improvement:** Add version checking and migration logic:
```js
if (savedGame.version !== CURRENT_SAVE_VERSION) {
  savedGame = migrateSave(savedGame);
}
```
**Impact:** Enables safe save format evolution across app updates.

---

## E. Cross-Platform Readiness (Tauri, Android, iOS, Mac, Linux)

### E1. Abstract Platform APIs Behind an Interface
**Current:** Direct dependency on Electron APIs (`contextBridge`, `ipcRenderer`, `ipcMain`, `BrowserWindow`).  
**Improvement:** Define a platform-agnostic API interface:
```typescript
interface PlatformApi {
  saveGame(payload: Snapshot): Promise<void>;
  loadGame(): Promise<Snapshot | null>;
  saveStats(payload: Stats): Promise<void>;
  loadStats(): Promise<Stats | null>;
  // ...
}
```
Implement `ElectronPlatformApi`, `TauriPlatformApi`, `CapacitorPlatformApi` separately. The renderer only imports the interface.  
**Impact:** Enables multi-platform builds with platform-specific backends.

### E2. Move Engine to a Shared Package
**Current:** Engine lives in `src/engine/` and is loaded via `require()` in the preload.  
**Improvement:** Make the engine a standalone ES module package (or workspace package). It has zero dependencies on Node.js or browser APIs, making it perfectly portable.  
**Impact:** Reusable across Electron, Tauri, React Native, and web builds.

### E3. Use a Framework-Agnostic Renderer
**Current:** Vanilla DOM manipulation in `app.js`.  
**Improvement:** Consider a lightweight UI framework:
- **Preact/Solid** — Minimal overhead, virtual DOM or reactive, works everywhere.
- **Lit** — Web components, portable across frameworks.
- **Svelte** — Compiles to vanilla JS, great for Tauri.  
**Impact:** Cleaner rendering code, automatic diffing, better component reuse.

### E4. Responsive Layout for Mobile
**Current:** CSS has media queries down to 600px but assumes a fixed 10-column layout.  
**Improvement:** For small screens, consider:
- Scrollable/paginated column view.
- Pinch-to-zoom for the board.
- Bottom sheet for controls instead of a toolbar.
- Touch-optimized larger card hit targets.
- Landscape-first orientation lock for mobile.  
**Impact:** Playable on phone screens.

### E5. Replace `path.join` with Platform-Agnostic Storage
**Current:** `persistence.js` uses `path.join` and `fs` (Node.js-only).  
**Improvement:** For cross-platform storage:
- **Tauri:** Use Tauri's `fs` plugin or `store` plugin.
- **Capacitor/Cordova:** Use `@capacitor/filesystem`.
- **Web:** Use IndexedDB or LocalStorage.
- Abstract behind a storage interface (see E1).  
**Impact:** Required for non-Electron platforms.

### E6. Bundle-Based Build Pipeline
**Current:** No bundler; files loaded via Electron's file:// protocol.  
**Improvement:** Add Vite as the build tool:
- Dev mode: Vite dev server with HMR → loaded in Electron/Tauri webview.
- Production: Vite bundles optimized JS/CSS/assets.
- Tauri integration: `@tauri-apps/cli` expects a Vite-style frontend.  
**Impact:** Required infrastructure for Tauri and mobile targets.

---

## F. Test Improvements

### F1. Expand Engine Test Coverage
Add tests for:
- Moving multi-card same-suit runs across columns.
- Attempting to move cross-suit runs (should fail).
- Stock deal when exactly one column is empty.
- Last stock deal depleting stock.
- Multiple completed runs in a single move cascade.
- Game lost detection when stuck.
- Edge case: move to self (same column, rejected).

### F2. Add Renderer Pure Function Tests
Extract and test:
- `cardSvgMarkup()` output correctness.
- `describeHintMove()` message formatting.
- `formatElapsed()` edge cases (0ms, large values).
- `getCardFrontUrl()` for all asset sets.
- `optimizeCardSizing()` calculation logic.

### F3. Add Integration Test for Save/Restore Round-Trip
Test that:
1. Start a game with a known seed.
2. Make specific moves.
3. Save via `buildSnapshot()`.
4. Restore from the snapshot.
5. State hash matches.
6. Undo history preserved.
7. Timer continuity maintained.

### F4. Add Snapshot/Visual Tests
Capture screenshots of the board in known states and compare against baselines. Catches CSS regressions, theme changes, and responsive layout issues.

### F5. Add Stress Test for Memory
Profile memory usage during a simulated 500-move game with rapid undo/redo. Verify no unbounded growth.
