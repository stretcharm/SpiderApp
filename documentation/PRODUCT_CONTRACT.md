# Spider Solitaire v1 Product Contract

## Scope
- Platform: Windows desktop app using Electron.
- Modes: 1-suit, 2-suit, 4-suit Spider.
- Inputs: touch, mouse, keyboard with parity for all core actions.
- Determinism: seed-driven initial deal and deterministic command replay.
- Persistence: in-progress game restore with elapsed time continuity.
- Progression: per-mode stats, high scores, and achievements persisted locally.

## Architecture Contract
- Deterministic rules/state transitions live in an engine module with no renderer/UI dependencies.
- Renderer is a consumer of engine state and emits commands only.
- All persistence and OS-facing operations are handled through main/preload IPC boundaries.
- Engine accepts plain serializable state and command objects.

## Game Rules Contract

### Deck and Setup
- Use two standard 52-card decks (104 cards total).
- Suits per mode:
  - 1-suit: all cards represented as Spades for rule comparisons.
  - 2-suit: Spades and Hearts, equal distribution.
  - 4-suit: Spades, Hearts, Clubs, Diamonds with standard distribution.
- Tableau has 10 columns.
- Initial deal: first 4 columns receive 6 cards each, next 6 columns receive 5 cards each.
- Only top card of each column is face up after initial setup.
- Remaining 50 cards are stock in 5 packets of 10 for redeals.

### Move Legality
- Single card can be moved onto a card exactly one rank higher (regardless of suit).
- A face-up run can be moved as a unit only if it is in strictly descending rank and same suit.
- Any movable card/run can be moved to an empty column.
- Flipping rule: when a face-up card is removed and top of column is face-down, that top card is flipped face up immediately.

### Completed Suit Runs
- A complete same-suit run from King down to Ace, all face up and contiguous in one column, is auto-detected and removed.
- Each removed run is added to completed-run counter.
- Win condition: all 8 runs removed.

### Stock Deal Constraints
- Strict v1 rule: stock deal is illegal when any tableau column is empty.
- Stock deal operation places one face-up card on each tableau column.
- Loss state: no legal moves and stock cannot be dealt.

## Click-to-Move Contract
- First click selects top movable card/run candidate in a column.
- Second click attempts best-ranked legal destination.
- If repeated clicks are made on same selected source without changing board state, destination cycles through legal targets in deterministic rank order.
- Cycle resets when:
  - Source selection changes.
  - Any command mutates board.
  - Hint command is consumed as move.

## Hint Contract
- Hint returns only legal moves in current state.
- Hint ranking priority order:
  1. Extend same-suit descending continuity.
  2. Reveal a face-down card.
  3. Create or preserve strategic empty column utility.
  4. Highest generic tactical score fallback.
- Hints are deterministic for same state.

## Undo/Redo Contract
- Command stack stores full reversible command payload.
- Undo/redo depth is unbounded except by practical memory limits.
- Undo/redo round-trip must preserve deterministic replay hash.

## Scoring Contract
- Windows-style base scoring:
  - Start score: 500.
  - Each non-stock player move: -1.
  - Completing a full suit run: +100.
- Tracked metrics in parallel: elapsed time in seconds, move count, hints used.
- High-score boards maintained per mode with metrics:
  - Best points (descending).
  - Fastest time (ascending).
  - Least moves (ascending).

## Persistence Contract
- Save snapshot must include:
  - Full engine state.
  - Command history for undo/redo.
  - Seed and deterministic replay hash.
  - Timer baseline and accumulated elapsed milliseconds.
  - Settings and active theme.
- On app reopen, last in-progress game auto-restores with elapsed time continuity.
- Save writes are atomic (temp then replace) to prevent corruption.

## Accessibility Contract
- Reduced motion option disables non-essential animations.
- High contrast mode must preserve card readability.
- Large cards/text mode scales UI without changing rules behavior.

## Achievements Contract
- Persisted cumulative achievements:
  - 10 total wins.
  - 100 total wins.
  - 95%+ win rate with minimum 20 completed games.
- Achievement state updates are idempotent and recomputed safely on load.

## Keyboard Contract
- Required shortcuts:
  - New game.
  - Restart game with same seed.
  - Undo.
  - Redo.
  - Hint.
  - Deal from stock.

## Determinism Contract
- Same mode + same seed produces identical initial layout.
- Applying identical command sequence yields identical resulting state hash.
- RNG calls are isolated to initial shuffle/setup and optional explicitly-seeded systems.

## Non-Goals v1
- Cloud sync, online leaderboards, and multiplayer features are out of scope.

## Step 1 Acceptance Checklist
- Product contract defines legal move and stock constraints for all modes.
- Scoring, hint policy, click-cycle behavior, and persistence payload are explicit.
- Determinism and architecture separation are explicit and testable.
- Ambiguous redeal policy resolved: strict no-empty-column rule in v1.
