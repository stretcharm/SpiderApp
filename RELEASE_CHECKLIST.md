# Release Checklist (Windows)

## Build Readiness
- Lint passes with zero errors.
- Test suite passes (engine, interaction, persistence, progression, performance).
- package-lock.json committed with deterministic dependency graph.

## Runtime Readiness
- Verify new game starts in 1-suit, 2-suit, and 4-suit modes.
- Verify touch/mouse drag, click-to-move cycling, and keyboard shortcuts.
- Verify hint, undo, redo, and stock deal behavior under legal/illegal states.

## Persistence and Recovery
- Confirm in-progress game restores on relaunch with elapsed timer continuity.
- Confirm stats/high scores/achievements persist across relaunch.
- Confirm atomic save writer leaves valid JSON after interrupted write simulation.

## Packaging
- Run npm run package:dir for unpacked app verification.
- Run npm run package for NSIS installer artifact.
- Validate executable metadata (product name and app id).

## Post-Build Smoke
- Launch packaged app and complete one short game flow.
- Restart packaged app and verify save restore remains intact.
- Archive installer and release notes for distribution.
