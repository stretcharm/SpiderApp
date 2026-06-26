# Long-Stack Legibility & Selection — Layout Options

## Problem

In 4-suit games a single column can hold 30+ cards. To keep the column on-screen
the layout compresses each face-up card to a very thin strip. Two concrete pains
(visible in the current screenshots):

1. **Suit is hard to read.** The compact strip floors at ~13% of card height
   (`SUIT_INDEX_VISIBLE_RATIO = 0.13`, [app.ts:487](../src/renderer/app.ts#L487)).
   That's enough for the rank glyph but the suit pip is cramped/clipped, so a red
   3♦ and red 3♥ look identical at a glance.
2. **Selecting clicks the wrong card.** Each card's hit target shrinks to the
   same thin strip, so the pointer easily lands one card off. There is a hover
   "fisheye" that fans nearby cards ([app.ts:960](../src/renderer/app.ts#L960)),
   but it only helps after you're already hovering the right neighbourhood, and
   it doesn't enlarge the *click* target before you commit.

## Current mechanics (for reference)

- **Overlap presets**: `compact | normal | expanded` set the default visible
  ratio (0.14 / 0.22 / 0.32) — [app.ts:3363](../src/renderer/app.ts#L3363).
- **Density** (`compact | normal | large`) scales the visible strip again.
- **Per-column auto-fit**: the deepest column drives `--card-overlap-up` so the
  whole board fits height; deep columns collapse to the floor and the board
  scrolls — [app.ts:3393](../src/renderer/app.ts#L3393).
- **Hover fisheye**: raised-cosine bump fans `--fisheye-reach` cards around the
  hovered one up to `--fisheye-target-ratio` of card height.

The infrastructure is good; the options below mostly tune or extend it rather
than rewrite it.

---

## Options

Each option lists effort (S/M/L), what it changes, and the trade-off. They are
not mutually exclusive — several combine well (see Recommended Combination).

### Option A — Raise the legibility floor and redesign the visible strip *(S)*

The visible strip only needs to carry **rank + suit**, and it currently wastes
that space by showing the top edge of a full-size corner glyph.

- Bump `SUIT_INDEX_VISIBLE_RATIO` modestly (e.g. 0.13 → 0.16) so the pip clears.
- In the compressed strip, render a dedicated **mini rank+suit badge** sized to
  the strip rather than relying on the clipped corner index. A pip drawn at a
  fixed size in the always-visible band reads the same no matter how thin the
  card is.
- Optionally tint the strip faintly by suit colour (already red/black) or add a
  suit-shaped watermark for the colour-blind case (see Option F).

**Trade-off:** raising the floor means very deep columns scroll a little sooner.
Low risk; biggest legibility win per line of code.

### Option B — Suit-colour / four-colour deck emphasis *(S)*

The core confusion is two same-colour suits. A **four-colour deck** option
(♦ blue, ♣ green, ♥ red, ♠ black) makes suit obvious from the strip alone, even
at the current thinness. Expose as a preference toggle.

**Trade-off:** purely additive; some players dislike four-colour decks, so it
must be optional. Cheapest fix for the "can't tell the suit" half of the problem.

### Option C — Click-to-expand / focus a column *(M)*

Make selection a two-stage interaction on deep columns:

- First click/tap on a compressed column **expands that column** (temporarily
  fans it to full `expanded` spacing, scrolling within the column region),
  dimming the others.
- Second click selects the actual card from the now-large targets.

This guarantees a big hit target before committing a move and removes the
"off-by-one card" error entirely.

**Trade-off:** adds a mode/step; needs a clear way to dismiss (click empty space
/ Esc). Pairs naturally with the existing hover fisheye for mouse users.

### Option D — Sticky hover/keyboard fisheye with larger reach + hit-target growth *(M)*

Extend the existing fisheye so it also **grows the pointer hit target**, not just
the visual offset, and make it "sticky" (persists briefly after the pointer
moves, and is drivable by arrow keys). Increase `--fisheye-reach` and target
ratio defaults for deep columns.

**Trade-off:** builds directly on [app.ts:960](../src/renderer/app.ts#L960);
medium risk of pointer-event churn (the code already guards against this during
drag). Helps mouse users a lot, touch users less.

### Option E — Horizontal fan / split very long columns *(L)*

When a column exceeds a threshold (e.g. > 19 cards), break the run into a
**stepped horizontal fan** (each card also nudged sideways) or split the visible
run into two side-by-side sub-stacks. Horizontal offset gives each card a
distinct edge to click even when vertical space is exhausted.

**Trade-off:** largest layout change; complicates drag math, completion-run
animation ([app.ts:1305](../src/renderer/app.ts#L1305)), and drop-target hit
testing. High impact but most invasive — treat as a longer-term direction.

### Option F — Accessibility / readability polish *(S, complements all)*

- **Hover/selected card magnifier**: show a small full-size preview of the
  hovered card (corner of screen or floating near pointer) so the suit is never
  in doubt regardless of strip size.
- **Colour-blind mode**: suit letter (D/C/H/S) or distinct pip shapes in the
  strip badge.
- **Larger default card size** prompt when the board first detects a very deep
  column.

**Trade-off:** all additive and optional; small individual wins that stack up.

---

## Recommended combination

For the most improvement with the least risk:

1. **A** — fix the strip so rank+suit are always legible (core fix).
2. **B** — optional four-colour deck for instant suit disambiguation.
3. **D** — grow hit targets in the fisheye so clicks land on the intended card.

Then evaluate **C** (click-to-expand) if selection errors persist, and keep
**E** (horizontal fan) as a future direction if columns routinely exceed the
board height.

## Suggested settings surface

Add to the existing settings panel (`board` preferences group):

- `Four-colour deck` (on/off) — Option B
- `Hover focus strength` (off / subtle / strong) — Option D reach/target
- `Tap to expand column` (on/off) — Option C
- existing `Card overlap` and `Density` already cover the static spacing knobs
