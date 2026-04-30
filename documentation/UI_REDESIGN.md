# Spider Solitaire — Modern UI Redesign

## Design Direction

The previous look was **functional but generic** — a dim felt table with stock browser-button chrome. The new design treats SpiderApp as a **modern desktop game** in the spirit of Apple Solitaire, Microsoft Casual Games (2024+), and contemporary indie card titles.

### Design Pillars
1. **Calm, focused canvas.** Deep, low-saturation backgrounds keep attention on the cards.
2. **Glass & depth.** Subtle backdrop blur, soft shadows, and layered translucency replace flat panels.
3. **Iconographic actions.** Toolbar uses SVG icons + text, grouped semantically (game / history / info).
4. **Numeric stat pills.** Score, moves, time and runs become individual chips with icons and tabular figures.
5. **Modern type.** System UI font stack with tabular numerals.
6. **Five themes, including Light.** Midnight (default), Emerald Felt (classic), Harbor Blue, Sunset Club, Aurora, and Ivory Daylight.

---

## Visual Language

| Element            | Old                                          | New                                                                  |
|--------------------|----------------------------------------------|----------------------------------------------------------------------|
| Background         | Flat felt gradient, dark green               | Vignette + aurora highlight, theme-driven (default Midnight slate)   |
| Title bar          | h1 + buttons crammed in one row              | Compact title strip; separate action toolbar with grouped buttons    |
| Buttons            | Rectangular grey with thin border            | Pill-shaped, subtle gradient, refined hover/active states            |
| Stats              | Single multiline text node ("Score:\nMoves:") | Four icon stat chips with tabular numerals                           |
| Stock pile         | Plain card-back stack                        | Card-back stack + label "Stock" + remaining-deals counter            |
| Run slots          | 8 grey boxes                                 | Pill row of trophy slots; receiving-state pulse                      |
| Cards              | Sharp 8 px corners, hard shadow              | Softer 10 px corners, layered ambient + elevation shadow             |
| Empty column       | Faint grey outline                           | Dashed inset accent border that lights up on hover                   |
| Dialogs            | Solid panel, native checkbox                 | Glass panel (`backdrop-filter`), grouped sections, switch-style toggles |
| Hint glow          | Bright green/cyan                            | Same color cues but softer halo, optional via Settings               |
| Typography         | Trebuchet MS / Segoe UI                      | System UI font stack with tabular-nums; Title Case throughout        |

---

## Themes (new)

| Key        | Mood                | Background                | Accent       |
|------------|---------------------|---------------------------|--------------|
| `midnight` | Default — focused   | Deep slate / aurora glow  | Emerald      |
| `emerald`  | Classic felt        | Forest green              | Mint         |
| `harbor`   | Cool & calm         | Deep navy                 | Sky cyan     |
| `sunset`   | Warm                | Cocoa / brick             | Amber        |
| `aurora`   | Vibrant             | Plum to indigo            | Magenta      |
| `ivory`    | Light mode          | Off-white                 | Steel blue   |

---

## Toolbar Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│  ♠ Spider Solitaire   • 4 Suits                                         │
├─────────────────────────────────────────────────────────────────────────┤
│  [+ New]  [↻ Restart]  [↓ Deal]  [💡 Hint]   |   [↶ Undo] [↷ Redo]  |  │
│  [📊 Stats] [⚙ Settings] [⛶ Fullscreen] [? Help]                        │
└─────────────────────────────────────────────────────────────────────────┘
                       ┌──────┐ ┌─────┐ ┌──────┐ ┌──────┐
   [Stock][24]         │ ★ 0  │ │↻ 0  │ │⏱00:00│ │♠ 0/8 │   [run slots…]
                       └──────┘ └─────┘ └──────┘ └──────┘
```

Buttons are grouped into three semantic clusters with thin separators:

1. **Game** — New Game, Restart Seed, Deal Stock, Hint
2. **History** — Undo, Redo
3. **Meta** — Stats, Settings, Fullscreen, Help

---

## Custom Switches

The native checkbox is replaced with a CSS-only toggle switch:

```
[ Show Card Shadows         ⚪──── ]   (off)
[ Selection Glow            ────⚫ ]   (on)
```

This gives every settings row a more polished, modern feel and a clear hit target.

---

## Stat Chips

```
┌─ ★ ─────┐  ┌─ ↻ ─────┐  ┌─ ⏱ ─────┐  ┌─ ♠ ─────┐
│  429    │  │   71    │  │  05:50  │  │   0/8   │
└─────────┘  └─────────┘  └─────────┘  └─────────┘
```

Built with `font-variant-numeric: tabular-nums` so digits never jitter.

---

## What Stays the Same

- All gameplay rules, hint logic, and persistence behavior are unchanged.
- All previously added preferences (density, animation speed, focus styling, confirm-on-new-game, shortcut hints) keep working.
- All keyboard shortcuts still apply.
- Card-back / card-front asset sets remain user-selectable.

---

## Migration Notes

- Old themes `classic`, `harbor`, `sunset` continue to work; `classic` now resolves to the new "Emerald Felt" palette.
- `midnight` is the new default if no saved theme is found.
- Status text node `#status` is replaced by four `.stat-chip` children (`#statChipScore`, `#statChipMoves`, `#statChipTime`, `#statChipRuns`). Old persisted state is unaffected.
