---
title: "Migration: Inventory and analysis of JS -> TS"
labels: migration, chore, needs-triage
---

## Summary

Create a complete inventory of JavaScript files and surface migration risk/priority. Produce a short report listing high-priority modules to convert first.

## Tasks

- List all `src/**/*.js` files and map to runtime (engine, main, preload, renderer, shared).
- Identify modules with existing `.ts` counterparts or type definitions.
- Mark high-risk areas (Electron IPC contracts, build/tooling, tests).
- Produce recommended migration order and estimated effort per module group.

## Acceptance criteria

- Inventory created and attached or linked in the issue.
- Priority list created and reviewed.
