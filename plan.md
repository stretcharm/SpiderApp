## Plan: Electron Spider Solitaire v1
## Handoff Instructions (Coding Agent)
- Objective: Implement Spider Solitaire v1 exactly per this plan and the companion specification.
- Primary references: this plan file and `/memories/session/specification.md`.
- Execution method: complete one implementation step at a time in the listed order, run verification for each completed step, then proceed.
- Guardrails: keep deterministic engine logic separate from UI; preserve touch/mouse/keyboard parity; preserve seeded reproducibility.
- Mandatory acceptance before finish:
  - Rule conformance for 1-suit, 2-suit, 4-suit.
  - Close/reopen restores state and elapsed time.
  - Hint, undo/redo, click-cycle behavior, keyboard shortcuts all validated.
  - High score/achievement persistence validated.



Build a Windows Electron Spider Solitaire app with three difficulty modes, strategy-aware click-to-move (with cycling), touch/mouse/keyboard input parity, rich UX polish, reproducible seeds, and persistent stats/achievements. The approach is to separate deterministic game engine logic from renderer UI, then layer input, hinting/auto-move policies, persistence, and progression systems with strong validation.

**Steps**
1. Finalize product contract and acceptance criteria: rules engine behavior for 1-suit/2-suit/4-suit, move legality, redeal constraints, scoring model (Windows-style points plus time/moves), and click-to-move policy with repeated-click target cycling. This is the baseline for implementation and testing.
2. Phase 1 - Project bootstrap and architecture foundation: initialize Electron app shell, establish main/renderer/preload boundaries, define IPC contracts for save/load/stats/achievements, and set up build/test/lint pipelines. Step 2 blocks Steps 3-9.
3. Phase 2 - Deterministic game engine core: implement deck generation using seedable RNG, tableau/stock initialization per Spider rules, legal move validation, sequence completion/removal, stock deal constraints, win/loss detection, and command-based move application with full move logging. Depends on Step 2.
4. Phase 3 - Input and interaction layer: implement unified pointer abstraction for touch and mouse, keyboard shortcut map, selection/drag/drop/click-to-move behavior, and repeated-click cycle resolution among legal destinations. Depends on Step 3.
5. Phase 4 - Assist features and move intelligence: implement hint system, strategic target ranking for click-to-move and hint ordering (prefer same-suit continuation, expose hidden cards, preserve empty columns strategically), undo/redo stack integration, and optional auto-send of completed K->A suit runs. Depends on Steps 3-4.
6. Phase 5 - UI/animation/theme system: implement card table layout with smooth movement/flip animations, celebratory win animation, and card theme packs for front/back art with runtime switching. Depends on Steps 3-5.
7. Phase 6 - Persistence and progression: persist game state snapshots, move history, seed/hash, per-mode stats, high-score tables (fastest time, least moves, best points), and achievement counters including milestone wins and win-rate thresholds after minimum sample size. Depends on Steps 3 and 5; parallel with Step 6 UI finishing where possible.
8. Phase 7 - Quality and balancing: author engine unit tests and end-to-end interaction tests (touch, mouse, keyboard), verify deterministic replay by seed/hash, tune strategy heuristics for intuitive click behavior, and validate performance targets for animation smoothness. Depends on Steps 3-7.
9. Phase 8 - Packaging and release readiness: Windows packaging, installer config, app metadata/icons, crash-safe save recovery validation, and launch checklist. Depends on all prior phases.

**Relevant files**
- Workspace is currently empty; implementation will create the application structure during execution.

**Verification**
1. Rule conformance tests: setup counts, legal/illegal moves, stock dealing restrictions, sequence completion/removal, win/loss transitions.
2. Determinism tests: identical seed must reproduce identical initial layout and deterministic replay when applying same move sequence.
3. Interaction tests: touch drag, mouse drag, click-to-move, repeated-click cycling, and keyboard shortcuts for new game, undo/redo, hint, restart.
4. Scoring/stats tests: points/time/move accounting and high-score updates by mode and metric.
5. Achievement tests: milestone unlocks (10, 100 wins) and >95% win-rate unlock after 20+ completed games.
6. UX validation: animations run smoothly, hint is always legal, celebration triggers only on valid win.
7. Persistence recovery test: app close/reopen restores in-progress game and history without corruption.

**Decisions**
- Included in v1: 1-suit, 2-suit, and 4-suit modes.
- Included in v1: achievements and seed/hash reproducibility.
- Included in v1: long-history undo/redo.
- Included in v1: accessibility settings including reduced motion, high contrast mode, and larger cards/text.
- Scoring in v1: Windows-style points plus tracked time and move count.
- Persistence in v1: restore in-progress game state and elapsed time after app close/reopen.
- Click behavior in v1: repeated click cycles candidate legal targets; best-move ranking still powers default first choice.
- Scope excludes online services for v1 (cloud sync/global leaderboards) unless added later.

**Further Considerations**
1. Future enhancement: in-app tutorial and strategy tips for new players.
2. Future enhancement: daily seeded challenge mode with rotation UI.
3. Future enhancement: named user profiles and in-app user switching.
4. Decide whether to enforce strict stock-deal rule (no empty columns) only, or support relaxed mode as optional variant.


**Implementation Kickoff (Execution Order)**
1. Create Electron app skeleton and persistence plumbing first (window bootstrap, preload bridge, save/load IPC contracts).
2. Implement deterministic engine core with seed-based shuffle and full legal move validation before building UI behaviors.
3. Build minimal playable table UI (no polish) with mouse/touch drag and click-to-move; verify end-to-end play loop.
4. Add keyboard shortcuts and long-history undo/redo; validate deterministic rewind/replay.
5. Add hint ranking and repeated-click target cycling behavior.
6. Add animations, card front/back themes, and win celebration effects.
7. Add stats/high scores/achievements and elapsed-time-safe restore on app reopen.
8. Run full validation suite (rules, determinism, interaction parity, persistence, performance) and package for Windows.

**Definition of Done for v1**
- All three difficulty modes (1/2/4 suit) playable and winnable under rule-conformance tests.
- Closing/reopening app restores exact game state and elapsed time.
- Hint, undo/redo, click-cycling, keyboard shortcuts, and touch input all verified.
- High scores (best points, fastest time, least moves) and achievements persist correctly.
- Card theme switching and victory animation work without restart.
