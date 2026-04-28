# Code Review — Quality, Bugs & Technical Debt

## Summary

Spider Solitaire is a well-structured Electron app with clean architecture separation (engine/renderer/main/preload/shared). The engine is deterministic, the IPC boundary is well-defined, and persistence uses atomic writes. Below are findings organized by severity.

---

## Critical Issues

### 1. Full DOM Rebuild on Every Render
**File:** `src/renderer/app.js` — `render()` function  
**Issue:** Every call to `render()` wipes the entire board with `boardEl.innerHTML = ""` and recreates all card elements from scratch. With 104 cards, this causes:
- Unnecessary layout thrashing and GC pressure.
- Image assets re-fetched/re-decoded on each render (visible in `applyCardArt()` calls).
- Animations and transitions interrupted.
- Sluggishness on lower-end devices or when many assets are loaded.

**Recommendation:** Adopt a diff-based or keyed reconciliation approach. Only update DOM nodes that changed (move/add/remove cards), rather than tearing down and rebuilding the entire DOM.

### 2. Unbounded Undo/Redo History — Memory Leak Risk
**File:** `src/renderer/app.js` — `historyPast` / `historyFuture` arrays  
**Issue:** Each undo entry is a `JSON.parse(JSON.stringify(state))` deep clone of the full game state. In a long game, hundreds of full state copies accumulate unboundedly. Each state includes all 104 cards, 10 columns, stock deals, and the command log (which itself grows with each command). This can easily consume 50-100+ MB in long sessions.

**Recommendation:** Implement a command-replay approach for undo (store only the delta/command, not full state snapshots) or cap the history depth to a reasonable limit (e.g., 100 moves).

### 3. Undo/Redo Stores Full State Including Command Log
**File:** `src/renderer/app.js` — `applyMove()`  
**Issue:** `state.commandLog` is an append-only array that records every command. Since undo clones the entire state (including the log), earlier undo snapshots contain smaller logs while later snapshots contain larger ones. This is an O(n²) memory pattern.

**Recommendation:** Store the command log separately from the undo history, or switch to command-based undo.

### 4. Timer Continues During Idle/Minimized Window
**File:** `src/renderer/app.js` — `elapsedMs()`  
**Issue:** `elapsedMs()` computes `elapsedBaseMs + (Date.now() - elapsedStartedAtMs)`. The timer keeps running when the app is minimized, when dialogs are open, or when the user switches away. This unfairly penalizes the "fastest time" leaderboard.

**Recommendation:** Pause the timer on `document.visibilitychange` or `window.blur` events.

---

## High Severity

### 5. `cloneState` Defined Twice
**Files:** `src/engine/state.js` and `src/renderer/app.js`  
**Issue:** Both files define `cloneState(value) { return JSON.parse(JSON.stringify(value)); }`. The renderer's copy shadows the engine's export. This is a maintenance hazard — changes to one won't affect the other.

**Recommendation:** Import and reuse the engine's `cloneState` via the preload bridge, or factor it into a shared utility.

### 6. `JSON.parse(JSON.stringify())` Used as Deep Clone
**Files:** `src/engine/state.js`, `src/renderer/app.js`  
**Issue:** `JSON.parse(JSON.stringify(x))` is slow for large objects (serializes to string and re-parses). With 104 cards, 10 columns, stock deals, and a growing command log, this is called on every single move (undo snapshot + engine `cloneState`), every undo/redo, and during save.

**Recommendation:** Use `structuredClone()` (available in Node 17+, Chromium 98+) or a targeted shallow-copy approach since the data shapes are known and fixed.

### 7. No Input Sanitization on Restored State
**File:** `src/renderer/app.js` — `restoreFromPersistence()`  
**Issue:** When loading saved state from disk, the code assigns `state = savedGame.state` directly without validating schema or bounds. A corrupted or tampered save file could set `state.columns` to a non-array, set card ranks to invalid numbers, or inject unexpected properties.

**Recommendation:** Add validation at the persistence boundary — verify `state.columns` is an array of 10, verify card properties, etc. At minimum, wrap the restore in a try-catch that falls back to a new game on invalid data.

### 8. Synchronous File I/O in Main Process
**File:** `src/main/persistence.js` — `atomicWriteJson()`, `readJsonOrDefault()`  
**Issue:** All file operations use `fs.writeFileSync`, `fs.readFileSync`, `fs.existsSync`, `fs.renameSync`. In Electron's main process, synchronous I/O blocks the event loop and can cause UI hangs during saves.

**Recommendation:** Use async equivalents: `fs.promises.writeFile()`, `fs.promises.readFile()`, `fs.promises.rename()`.

### 9. Keyboard Shortcuts Fire During Text Input
**File:** `src/renderer/app.js` — `bindKeyboard()`  
**Issue:** The keydown listener doesn't check if the event target is an input/select element. Pressing "N" while typing in the "Max face-up cards" number input will start a new game. Same for "H" (hint), "D" (deal stock), "R" (restart).

**Recommendation:** Add `if (event.target.closest('input, select, textarea')) return;` at the top of the handler.

---

## Medium Severity

### 10. No Error Boundaries Around Engine Calls
**File:** `src/renderer/app.js` — various  
**Issue:** Calls to `window.spiderEngine.applyCommand()` in `applyMove()` lack try-catch. If the engine throws (which it does for illegal moves), the state may be inconsistent because `historyPast.push()` already modified the undo stack before the engine call.

**Recommendation:** Push to `historyPast` only after confirming the command succeeded, or roll back on failure.

### 11. `applyMove()` Pushes to History Before Validation
**File:** `src/renderer/app.js` — `applyMove()`  
```js
historyPast.push(cloneState(state));  // pushed before engine validation
historyFuture = [];
const result = window.spiderEngine.applyCommand(state, move);  // could throw
```
If `applyCommand` throws, the undo stack has a bogus entry and `historyFuture` is already wiped.

**Recommendation:** Reorder: validate first, then modify history.

### 12. Stock Deal Click Handler Duplicated 3 Times
**File:** `src/renderer/app.js`  
**Issue:** The stock deal action is wired to `dealButtonEl.click`, `stockPileEl.click`, and the keyboard "D" shortcut — each with its own inline try-catch. Any behavior change needs updating in three places.

**Recommendation:** Extract to a single `handleDealStock()` function and reference it from all handlers.

### 13. Settings Dialog and Topbar Have Duplicate Dropdowns
**Files:** `src/renderer/index.html`, `src/renderer/app.js`  
**Issue:** Mode and Theme are duplicated in both the topbar and the settings dialog. The code manually syncs values between them (`settingsModeEl.value = modeSelectEl.value`). This is fragile and error-prone.

**Recommendation:** Use the settings dialog as the canonical UI and remove the topbar duplicates, or derive them from a single state variable.

### 14. `escapeHtml()` Called Inconsistently
**File:** `src/renderer/app.js` — `renderStatisticsDialog()`  
**Issue:** Some dynamic values in the stats dialog HTML are wrapped in `escapeHtml()` (seed, datetime) but others are inserted raw (mode labels, numbers). While these are currently safe integer/string values, this is a poor pattern for maintainability.

**Recommendation:** Consistently escape all dynamic values injected into HTML strings, or switch to DOM element creation.

### 15. No Debounce on Save Queue During Rapid Interactions
**File:** `src/renderer/app.js` — `queueSave()`  
**Issue:** `queueSave()` uses a 150ms timeout. During rapid undo/redo sequences (keyboard held down), this creates and clears many timeouts in succession. The 150ms delay also means the last state before closing might not persist if the user closes within that window.

**Recommendation:** The `beforeunload` handler does call `saveGame` directly, so the close case is covered. But consider using `requestIdleCallback` instead of `setTimeout` for better performance timing.

### 16. Card Art Loading Has No Cache
**File:** `src/renderer/app.js` — `applyCardArt()`  
**Issue:** Since `render()` destroys and recreates all DOM elements, card art images are re-created and re-loaded every render cycle. Browser cache helps, but creating 104 new `Image` objects per render is wasteful.

**Recommendation:** Cache resolved image URLs or pre-create Image elements that can be cloned.

---

## Low Severity

### 17. `getPipPositions()` Returns Static Data on Every Call
**File:** `src/renderer/app.js`  
**Issue:** The pip position map is re-created every time `getPipPositions(rank)` is called. This is called once per number card per render.

**Recommendation:** Define the map as a module-level constant.

### 18. `ensureStateShape()` Mutates and Returns
**File:** `src/renderer/app.js`  
**Issue:** `ensureStateShape()` mutates the passed state object AND returns it. Some call sites use the return value, others don't. This inconsistency makes it unclear whether the function has side effects.

**Recommendation:** Either always return (pure function) or always mutate in-place (void function), and update all call sites consistently.

### 19. Magic Numbers Throughout
**Files:** Multiple  
**Issue:** Numbers like 104, 10, 8, 13, 50, 500, 100 appear as raw literals. While some are inherent to Spider Solitaire rules, others (animation timings, layout constants, score values) would benefit from named constants.

**Recommendation:** Define named constants for key game parameters and UI timing values.

### 20. No TypeScript or JSDoc Type Annotations
**Impact:** The entire codebase uses plain JavaScript with no type information. As the app grows to support multiple platforms (Tauri, mobile), the lack of type safety will increase bug risk.

**Recommendation:** Consider migrating to TypeScript or at minimum adding JSDoc type annotations to key interfaces (state shape, commands, move objects).

### 21. SVG Gradient IDs Are Not Unique
**File:** `src/renderer/app.js` — `cardSvgMarkup()`  
**Issue:** All card SVGs use the same gradient IDs (`frontGrad`, `backGrad`, `cross`). When multiple cards are in the DOM simultaneously, browsers may incorrectly share gradient references across SVGs. In practice, inline SVGs scope `<defs>` to their own SVG, but this is implementation-dependent.

**Recommendation:** Use unique gradient IDs per card or move gradients to a single shared `<defs>` block.

### 22. Missing `aria-label` on Many Interactive Elements
**File:** `src/renderer/app.js` — `render()`  
**Issue:** Face-up cards have a `data-label` attribute but no `aria-label` or `role="button"`. Screen readers won't identify them as interactive game elements.

**Recommendation:** Add `role="button"` and `aria-label` to interactive card elements.

---

## Documentation Issues

### 23. `PRODUCT_CONTRACT.md` and `plan.md` Have Redundant Content
Both files describe game rules, scoring, and features with overlapping but slightly different wording. This creates ambiguity about which is authoritative.

**Recommendation:** Make `PRODUCT_CONTRACT.md` the single source of truth for requirements and `plan.md` for implementation approach only.

### 24. No README.md
There is no README file explaining how to set up, run, test, or build the project.

**Recommendation:** Add a README.md with setup instructions, available scripts, architecture overview, and contribution guidelines.

### 25. `RELEASE_CHECKLIST.md` References Commands Not in package.json
The checklist mentions `npm run package:dir` and `npm run package` which exist, but doesn't mention the test commands or how to verify each checklist item.

**Recommendation:** Add specific commands for each checklist item.

---

## Code Style Issues

### 26. Inconsistent Module System
- Engine/shared/main use CommonJS (`require`/`module.exports`).
- Renderer uses raw browser globals (`window.spiderEngine`).
- No ESM modules used anywhere.

For cross-platform targets (Tauri, mobile), ESM would be more portable.

### 27. `app.js` Is a 1600+ Line Monolith
The renderer file handles: rendering, state management, drag-and-drop, animations, asset loading, settings, statistics, pointer events, keyboard input, persistence, and bootstrapping — all in a single file.

**Recommendation:** Split into focused modules (renderer, input-handler, animation, settings, statistics, asset-manager).
