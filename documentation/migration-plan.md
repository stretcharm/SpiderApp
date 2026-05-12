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
