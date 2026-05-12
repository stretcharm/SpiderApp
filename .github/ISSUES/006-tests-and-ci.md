---
title: "Migration: Tests, CI updates and type fixes"
labels: migration, tests, ci
---

## Summary

Ensure tests and CI run correctly during and after migration; fix type errors surfaced by compiler and extend tests to cover typed behavior.

## Tasks

- Run unit tests and update test configs to run compiled `.ts` files or use `ts-node`/`vite` test integration.
- Fix type errors uncovered by migration.
- Add CI step to compile TypeScript before running tests.

## Acceptance criteria

- CI pipeline compiles TypeScript and tests pass.
