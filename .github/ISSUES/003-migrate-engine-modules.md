---
title: "Migration: Migrate engine modules to TypeScript"
labels: migration, area-engine, medium-priority
---

## Summary

Gradually migrate core deterministic engine modules (`src/engine/*`) to TypeScript to improve correctness and enable stronger tests.

## Tasks

- Convert `state.js`, `deck.js`, `commands.js`, `rng.js`, `shuffle.js`, `hash.js`, `winnability.js`, `rules.js`, `hint.js` to `.ts`.
- Add or refine types in `src/engine/types.d.ts` (cards, state, commands, move descriptors).
- Validate deterministic behavior via existing tests.

## Acceptance criteria

- Engine modules compile and tests pass for engine specs.
- No change in deterministic outputs for same seed/commands.
