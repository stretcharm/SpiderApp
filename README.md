# SpiderApp

A desktop implementation of Spider Solitaire built with Electron and vanilla JavaScript. Enjoy deterministic gameplay with persistent save state, hint system, statistics tracking, and achievement badges.

![SpiderApp gameplay screenshot](SpiderApp.png)

## Features

- **Full Spider Solitaire Rules**: One suit, two suit, and four suit game modes
- **Customizable Layouts**: Choose the classic top bar or side-rails layout
- **Touch Support**: Long-press face-up cards to peek at the stack beneath
- **Winnable Game Guarantee**: Optionally deal only games the solver estimates are winnable
- **Deterministic Engine**: Same seed + command sequence = identical game replay
- **Persistent State**: Automatic save/load with atomic writes
- **Smart Hints**: Ranking system that prioritizes productive moves
- **Statistics & Achievements**: Track your games, win rates, and progress
- **Customizable Appearance**: Choose table themes, card fronts and backs, and interface settings
- **Undo/Redo**: Full command log with replay capability

## Quick Start

### Prerequisites
- Node.js 16+ 
- npm or yarn

### Installation & Running

```bash
# Install dependencies
npm install

# Run the app in development mode
npm run dev
# or
npm start

# Run with PowerShell helper
./rundev.ps1
```

The app will open with a new window ready to play.

## Development

### Project Structure

```
src/
├── engine/          # Pure gameplay rules, commands, hashing, hinting, winnability
├── main/            # Electron main process, IPC handlers, persistence
├── preload/         # contextBridge exposures for renderer
├── renderer/        # DOM-based UI, animations, save/load orchestration
└── shared/          # Cross-layer contracts and interaction/progression helpers

tests/
├── *.spec.js        # Vitest unit/integration tests
└── e2e/             # Playwright end-to-end tests

assets/cards/        # Card art sets from multiple providers
```

### Architecture Overview

**Main Process** (`src/main/main.js`)
- Creates Electron window
- Registers IPC handlers for all main↔renderer communication
- Manages game persistence and file I/O

**Preload Bridge** (`src/preload/preload.js`)
- Only conduit between renderer and main process
- Exposes safe APIs: `window.spiderApi`, `window.spiderEngine`, `window.spiderProgression`, `window.spiderInteraction`
- Prevents direct Node integration from renderer

**Engine** (`src/engine/`)
- Deterministic game state creation and command application
- Legal move enumeration and validation
- Win/loss condition checking
- Hint ranking algorithm
- Command logging with state hashing for replay

**Renderer** (`src/renderer/`)
- DOM-based UI rendered with vanilla JavaScript
- Card animations and layout
- Game orchestration and save/load workflows
- Statistics and achievement displays

**Persistence** (`src/main/persistence.js`)
- Atomic file writes using temp files + rename pattern
- Tolerant JSON parsing with fallback defaults
- Stores: game-state.json, stats.json, achievements.json

### Development Commands

```bash
# Run app in development mode
npm run dev

# Run tests
npm test

# Watch tests (auto-rerun on changes)
npm run test:watch

# Run end-to-end tests
npm run test:e2e

# Lint code
npm run lint

# Package app for distribution
npm run package
```

Or use PowerShell helpers:
```powershell
./rundev.ps1
./runtest.ps1
```

### Importing Card Sets

Pre-built import scripts fetch card artwork:

```bash
npm run import-cards:hayeah-hq
npm run import-cards:mattcain
npm run import-cards:digitaldesignlabs
npm run import-cards:all       # Import all sets
```

Card assets live in `assets/cards/` and renderer dynamically switches between them.

## Testing

### Unit & Integration Tests (Vitest)

```bash
npm test
```

Tests are organized by module:
- `engine.spec.js` — Gameplay rules, state creation, command application
- `hint.spec.js` — Hint ranking and selection
- `interaction.spec.js` — Move cycling and hint cycling logic
- `ipc-contracts.spec.js` — Main↔renderer communication contracts
- `persistence.spec.js` — File I/O and atomic writes
- `progression.spec.js` — Stats and progression tracking
- `performance.spec.js` — Performance benchmarks

### End-to-End Tests (Playwright)

```bash
npm run test:e2e
```

E2E tests verify full application workflows in real Electron windows.

## Code Conventions

### JavaScript Style
- CommonJS (`require`, `module.exports`)
- Focused, single-purpose modules
- Preserve existing naming (`sourceColumn`, `startIndex`, `targetColumn`, etc.)

### Engine Design
- **Determinism**: Identical seed + command sequence = identical game state
- **State Immutability**: Commands clone state before modification
- **Command Logging**: Each command records `beforeHash` and `afterHash` for verification
- **Auto-Cleanup**: Completed K→A same-suit runs removed after command application

### Rendering
- **Vanilla DOM**: No framework, direct DOM manipulation
- **Save Version**: Current version tracked in `src/renderer/app.js` (`CURRENT_SAVE_VERSION`)
- **Localized Changes**: Keep edits small and focused; respect schema versioning

### IPC & Bridge
- **Channel Definitions**: All channel names in `src/shared/ipc-contracts.js`
- **Handler Patterns**: Responses use `{ ok: true }` / `{ ok: false, error }` or nullable payloads
- **Preload Exposure**: Three-layer alignment: contracts → handlers → preload exports

## Configuration & Environment

- **User Data Directory**: Stored in Electron `app.getPath("userData")` under `savedata/`
- **Override User Data**: Set `SPIDER_USER_DATA_DIR` environment variable to customize location
- **Game Modes**: One suit, two suit, four suit selectable at game start
- **Save Schema**: Auto-migrated on load if `CURRENT_SAVE_VERSION` changes

## Deployment

### Packaging

```bash
npm run package
```

Creates distribution-ready app installers for Windows, macOS, and Linux in the `dist/` folder.

### Web version (Vercel)

```bash
npm run build:web
```

Builds a static site into `dist-web/`. It runs the same renderer and engine as the
desktop app; `src/web/bridge.ts` stands in for the Electron preload script.
`vercel.json` holds the build settings, so importing the repository in Vercel (or
running `npx vercel`) needs no further configuration.

Saves, statistics and preferences are kept in the browser's `localStorage`. They
are separate from the desktop app's and do not sync between browsers or devices.

When adding a member to `src/preload/preload.ts`, add it to `src/web/bridge.ts` too.

## Common Development Tasks

### Adding a New IPC Channel

1. Add channel constant to `src/shared/ipc-contracts.js`
2. Implement handler in `src/main/ipc.js`
3. Export preload wrapper in `src/preload/preload.js`
4. Call from renderer via `window.spiderApi` / exposed APIs

### Modifying Game Rules

- Update rule checks in `src/engine/rules.js`
- Add/modify commands in `src/engine/commands.js`
- Update `enumerateLegalMoves()` if new move types are added
- Verify determinism: run same seed twice, confirm identical state hash
- Update tests in `tests/engine.spec.js`

### Changing Hint Strategy

- Modify ranking logic in `src/engine/hint.js`
- Update expected hints in `tests/hint.spec.js`
- Run `npm test` to verify no regressions

### Updating Save Format

- Increment `CURRENT_SAVE_VERSION` in `src/renderer/app.js`
- Add migration logic in renderer restore function
- Ensure old saves gracefully degrade or upgrade
- Test with `npm test` and manual play

## Troubleshooting

**App won't start**: Verify Node.js version (16+) and run `npm install`.

**Tests fail after code changes**: Run `npm run lint` to check code quality, then `npm test` to verify behavior.

**Hint suggestions seem odd**: Check `src/engine/hint.js` ranking logic and review `tests/hint.spec.js` for expected behavior.

**Save files corrupted**: Delete `savedata/` folder (located in Electron user data path) to reset and start fresh.

## Contributing

When making changes:
1. Verify affected tests pass: `npm test`
2. Run linter: `npm run lint`
3. Test full workflow in dev mode: `npm run dev`
4. For rule/hint changes, update corresponding test files
5. Ensure IPC contracts remain aligned across main/preload/renderer

## License

SpiderApp is licensed under the [MIT License](LICENSE).

Third-party assets and their source licenses are documented in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Release Notes

See [RELEASE_CHECKLIST.md](documentation/RELEASE_CHECKLIST.md) for deployment procedures and versioning guidelines.
