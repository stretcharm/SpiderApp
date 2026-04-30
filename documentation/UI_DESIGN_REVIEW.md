# Spider Solitaire UI Design Review & Improvement Roadmap

## Executive Summary

SpiderApp presents a **polished, functional desktop solitaire interface** with thoughtful design decisions around card rendering, responsive layout, and thematic consistency. However, several UX/accessibility gaps and opportunities exist for enhancement. This review identifies these issues with priority levels and proposes a customization framework to let users tailor the experience to their preferences.

---

## Current Strengths ✓

### Design & Aesthetics
- **Three cohesive table themes** (Classic Felt, Harbor Blue, Sunset Club) with consistent color harmony
- **Responsive card sizing** with five breakpoints (phone landscape → 4K) maintaining playability at all resolutions
- **Thoughtful card overlap math** for visual stacking without cognitive clutter
- **Smooth animations** for card placement, completion, and victory states (with prefers-reduced-motion support)
- **Clear visual hierarchy** in button and dialog layouts
- **High-contrast ink on felt** (AAA WCAG compliant for text)

### Functionality
- **Seven quick-action buttons** in toolbar (New Game, Restart, Deal, Undo/Redo, Hint, Stats, Settings, Fullscreen, Help)
- **Five game modes** (theme, card front/back sets, suit count, stacking, winnable guarantee)
- **Keyboard shortcuts** (N, R, H, D, Ctrl+Z, Ctrl+Y) for power users
- **Live game stats** displayed (Score, Moves, Time, Runs)
- **Hint system** with visual highlighting (glowing outlines on source/target)
- **Persistent save/load** system with progression tracking

### Accessibility Foundations
- **Semantic HTML** (`<button>`, `<dialog>`, `<section>`, etc.)
- **ARIA labels** on icon buttons (`aria-label="Toggle fullscreen"`)
- **ARIA live region** on game status updates (`aria-live="polite"`)
- **Prefers-reduced-motion support** (disables settlement animation, victory pulse, hint glow)

---

## Issues Found 🚨

### Critical (Affects Usability)

#### 1. **No Focus Indicator on Toolbar Buttons**
- **Location:** `src/renderer/styles.css` (buttons, selects lack `:focus-visible` styles)
- **Issue:** Keyboard-only users cannot see which button has focus in the toolbar
- **Impact:** Makes keyboard navigation difficult on desktop; WCAG AA violation
- **Severity:** 🔴 High
- **Fix:** Add visible focus rings (outline or box-shadow) to `.controls button:focus-visible`, `.controls select:focus-visible`

#### 2. **Column Elements are Not Semantic**
- **Location:** `src/renderer/index.html` line 42: `<section class="board" id="board"></section>`
- **Issue:** Board columns are rendered as `<div class="column">` elements (via JS) with no semantic meaning
- **Impact:** Screen reader users cannot identify columns as independent drop zones
- **Severity:** 🔴 High
- **Fix:** Generate columns with `role="region"` and descriptive `aria-label`

#### 3. **Card Elements are Not Interactable from Keyboard Alone**
- **Location:** `src/renderer/app.js` (card rendering)
- **Issue:** Cards are `<div>` with click/drag handlers; keyboard users can't select cards via Tab/Enter
- **Severity:** 🔴 High
- **Impact:** Game is unplayable for keyboard-only users
- **Fix:** Render cards as interactive elements with `role="button"` or `tabindex=0`, add keyboard handlers (Enter/Space to select, Arrow keys to navigate)

#### 4. **Hint Glows Ignore `prefers-reduced-motion`**
- **Location:** `src/renderer/styles.css` lines 447, 462
- **Issue:** Hint source/target glowing animations (`hintSetGlow`, `hintGlow`) are **not** in the `@media (prefers-reduced-motion: reduce)` block
- **Impact:** Users who prefer reduced motion still see constant glowing hints
- **Severity:** 🟠 Medium-High
- **Fix:** Add `.card.hint-target`, `.card-run.hint-source-set` to reduce block; remove animations, keep outline

#### 5. **No Hover/Active States on Top Buttons**
- **Location:** `src/renderer/styles.css` lines 96–107
- **Issue:** `.controls button` lacks `:hover` and `:active` visual feedback
- **Impact:** Users don't know buttons are clickable; unclear which button is "pressed"
- **Severity:** 🟠 Medium
- **Fix:** Add hover (background color lightening, opacity change, subtle shadow) and active (darker, inset) states

#### 6. **Select/Input Elements Lack Visible Focus Indicators**
- **Location:** `src/renderer/styles.css` lines 97–107
- **Issue:** `.controls select`, `.settings-row select`, `.settings-row input[type="number"]` have no `:focus-visible` styling
- **Impact:** Keyboard users can't see focused form fields
- **Severity:** 🟠 Medium
- **Fix:** Add focus rings to all form controls

---

### Major (Affects Experience)

#### 7. **Stock Pile Button Text Not Descriptive**
- **Location:** `src/renderer/index.html` line 30
- **Issue:** `aria-label="Deal stock"` is clear, but visually it's just a button showing card backs—unclear intent
- **Impact:** Sighted users may not know clicking the pile deals cards; inconsistent with "Deal Stock" button labeling
- **Severity:** 🟠 Medium
- **Fix:** Add tooltip or text label below stock pile icon

#### 8. **Completed Run Slots Lack Clear Labels**
- **Location:** `src/renderer/app.js` line 1965
- **Issue:** ARIA labels like `"Completed run 1: King of Spades"` don't convey the *purpose* (these are automatically removed suits)
- **Impact:** Screen reader users may not understand the game goal
- **Severity:** 🟡 Low-Medium
- **Fix:** Improve label: `"Completed run 1 of 8 (K→A Spades removed)"`

#### 9. **Dialog Close Button (✕) Lacks Context**
- **Location:** `src/renderer/index.html` lines 71, 142
- **Issue:** While `aria-label="Close"` exists, the ✕ symbol is not universally recognized as "close"
- **Impact:** May confuse new users; relies entirely on aria-label
- **Severity:** 🟡 Medium
- **Fix:** Render "Close" text next to or in place of ✕ symbol; or use standard UI pattern (← back, X icon with tooltip)

#### 10. **No Keyboard Shortcut Help Visible by Default**
- **Location:** `src/renderer/index.html` (Help dialog only)
- **Issue:** Keyboard shortcuts (N, R, H, D, Ctrl+Z, Ctrl+Y) are documented but only in a Help modal
- **Impact:** New keyboard-first users won't discover shortcuts
- **Severity:** 🟡 Low-Medium
- **Fix:** Add tooltip on Help button; show shortcuts overlay on first launch or in settings

#### 11. **Fullscreen Toggle Button Uses Symbol**
- **Location:** `src/renderer/index.html` line 23: `⛶`
- **Issue:** The fullscreen symbol may not render consistently; depends on font coverage
- **Impact:** Button may appear broken/empty on some systems
- **Severity:** 🟡 Low
- **Fix:** Use standard text label + icon (SVG or Unicode ⛶ with fallback)

#### 12. **Settings Hint Text Uses Generic Font**
- **Location:** `src/renderer/index.html` line 134
- **Issue:** Hint text for "Winnable Game Guarantee" is small and may be hard to read for low-vision users
- **Impact:** Users may not understand toggle options
- **Severity:** 🟡 Low
- **Fix:** Increase font size; use better contrast; add detailed tooltips

---

### Minor (Polish & Consistency)

#### 13. **Status Detail Message Font Size Too Small**
- **Location:** `src/renderer/styles.css` line 104: `.status-detail { font-size: 0.82rem; }`
- **Issue:** At high resolutions, detail messages (e.g., "Game won!") become tiny
- **Severity:** 🟡 Low
- **Fix:** Use responsive font sizes with media queries

#### 14. **No Keyboard Focus Trap in Dialogs**
- **Location:** `src/renderer/app.js` (dialog handling)
- **Issue:** When a modal dialog opens, keyboard focus may escape to elements behind
- **Impact:** Keyboard users can interact with board while settings dialog is open
- **Severity:** 🟡 Low
- **Fix:** Implement focus trap: Tab should cycle only within dialog; Escape closes dialog

#### 15. **Buttons Have No Loading State**
- **Location:** `src/renderer/app.js` (New Game, Deal, etc.)
- **Issue:** If game generation takes time (e.g., winnable guarantee), button stays enabled/clickable
- **Impact:** User may double-click and spawn multiple games
- **Severity:** 🟡 Low
- **Fix:** Disable button + show spinner during async operations

#### 16. **No Confirmation on Destructive "New Game" Action**
- **Location:** `src/renderer/app.js`
- **Issue:** Clicking "New Game" immediately discards current game without warning
- **Impact:** Accidental new game loss
- **Severity:** 🟡 Low
- **Fix:** If game is in progress (not won/lost), show confirmation modal

#### 17. **Card Selection Not Clearly Explained**
- **Location:** Game UX (no visual affordance for card selection)
- **Issue:** Users don't know if a selected card is "active" or just highlighted for hints
- **Impact:** Confusion between hint highlighting and user selection
- **Severity:** 🟡 Low
- **Fix:** Use distinct outlines: user selection = yellow outline, hint source = green glow, hint target = blue glow

#### 18. **Stacking Modes Not Explained in Settings**
- **Location:** `src/renderer/index.html` line 129: `<option value="compact">Compact (1/5 visible)</option>`
- **Issue:** "1/5 visible" notation is vague; users don't know what "Expanded (auto-fit)" means without trying
- **Severity:** 🟡 Very Low
- **Fix:** Add tooltips or descriptive help text

---

## Recommended Improvements by Priority

### Phase 1: Accessibility Fixes (Critical)
| Issue | Fix | Effort | Impact |
|-------|-----|--------|--------|
| No button focus indicators | Add `:focus-visible` styles | Low | High |
| Columns not semantic | Add `role="region"` + `aria-label` | Medium | High |
| Cards not keyboard-accessible | Add `role="button"`, `tabindex`, keyboard handlers | High | Critical |
| Hint glows ignore prefers-reduced-motion | Move animations to reduce block | Low | High |

### Phase 2: Usability Enhancements (High)
| Issue | Fix | Effort | Impact |
|-------|-----|--------|--------|
| Missing button hover/active states | Add `:hover`, `:active` CSS | Low | Medium |
| Form control focus indicators | Add `:focus-visible` to selects/inputs | Low | Medium |
| Focus trap in dialogs | Implement keyboard focus trap | Medium | Medium |
| Destructive action warning | Add confirmation modal for New Game | Low | Medium |

### Phase 3: Polish & Consistency (Medium)
| Issue | Fix | Effort | Impact |
|-------|-----|--------|--------|
| Status detail text too small | Responsive font sizing | Low | Low |
| Fullscreen button symbol unclear | Use text + icon | Low | Low |
| Settings hint text unclear | Better contrast + tooltip | Low | Low |

---

## User Customization Framework 🎨

To empower users to tailor the experience, propose adding these **optional customization settings**:

### 1. **UI Density & Sizing**
```
Compact   [  ] - Smaller buttons, tighter spacing (default: unchecked)
Large UI  [  ] - Larger buttons, bigger text (for accessibility)
Full Width[  ] - Maximize board area (hide top stats, minimize toolbar)
```
**Implementation:** CSS variables + JS class toggle (`.compact-ui`, `.large-ui`, `.fullwidth-ui`)

### 2. **Cursor & Pointer Feedback**
```
Show Card Hover Highlight     [  ] - Darken/highlight hoverable cards
Grab Cursor Animation         [  ] - Show "grab"/"grabbing" cursor (already done)
Dragging Feedback             [  ] - Visual trail or highlight during drag
Ghost Card Preview            [  ] - Show faded card at drop destination while dragging
```
**Implementation:** New CSS classes + JS drag handlers

### 3. **Color & Contrast**
```
High Contrast Mode            [  ] - Increase outline thickness, brighten theme colors
Monochrome Mode               [  ] - Desaturate colors (for color-blind users)
Dark Mode / Light Mode Toggle [  ] - Already themed; expose in settings
```
**Implementation:** Pre-built CSS theme variants

### 4. **Animation & Motion**
```
Reduced Motion                [  ] - Honor prefers-reduced-motion (already done)
Animation Speed               [Slow] [Normal] [Fast] [Off] - Slider
Show Selection Outline Glow   [  ] - Hint glows on/off toggle
Victory Animation             [  ] - Enable/disable celebration pulse
```
**Implementation:** CSS animation timing + reduce block

### 5. **Board & Card Layout**
```
Card Overlap                  [Compact (20%)] [Normal (25%)] [Expanded (35%)]
Card Size Ratio               [Small] [Normal] [Large]
Column Spacing                [Tight] [Normal] [Loose]
Show Card Shadows             [  ] - Depth effect on/off
Show Empty Column Border      [  ] - Highlight empty columns
```
**Implementation:** Additional CSS variables + responsive overrides

### 6. **Accessibility Toggles**
```
Show Keyboard Shortcuts       [  ] - Persistent legend in corner or overlay
Focus Indicator Thickness     [Thin] [Normal] [Thick]
Focus Indicator Color         [Yellow (default)] [Green] [Cyan] [Red]
Card Selection Indicator      [Outline] [Shadow] [Background Tint]
Show Readable Timestamps      [  ] - Use long date format instead of "5 days ago"
```
**Implementation:** CSS custom properties + JS class application

### 7. **Hints & Guidance**
```
Hint Difficulty              [Easy - Show best move] [Normal - Show options] [Hard - No hints]
Auto-Hint Delay             [Off] [5s] [10s] [20s] - Auto-show hint if idle
Show Move Counter            [  ] - Display number of possible moves
Show Stock Status            [  ] - Warn when stock deals left < N
```
**Implementation:** JS hint controller + UI state management

### 8. **Audio (Future)**
```
Enable Sound Effects         [  ]
Sound Volume                 [Mute] ▬▬▬▬○ [Loud]
Background Music             [Off] [Soft] [Normal]
```
**Implementation:** Future audio API integration

---

## Implementation Proposal

### Settings Architecture
Store customization in JSON, keyed by preference name:

```json
{
  "ui": {
    "density": "normal",  // "compact", "normal", "large"
    "cursorHighlight": true,
    "fullWidthMode": false
  },
  "animation": {
    "speed": "normal",     // "slow", "normal", "fast", "off"
    "selectionGlow": true,
    "victoryAnimation": true
  },
  "accessibility": {
    "focusThickness": "normal", // "thin", "normal", "thick"
    "focusColor": "yellow",     // "yellow", "green", "cyan"
    "showKeyboardShortcuts": false,
    "cardSelectionStyle": "outline" // "outline", "shadow", "tint"
  },
  "board": {
    "cardOverlapMode": "compact", // "compact", "normal", "expanded"
    "cardSizeRatio": "normal",    // "small", "normal", "large"
    "showCardShadows": true,
    "showEmptyColumnBorder": true
  },
  "hints": {
    "difficulty": "normal",   // "easy", "normal", "hard"
    "autoHintDelay": 0,       // 0 = off, 5000 = 5s, etc.
    "showMoveCounter": false,
    "showStockStatus": true
  }
}
```

### UI Changes Required
1. **New "Preferences" tab in Settings dialog** with collapsible sections
2. **CSS variables for all customizable properties**
3. **JS handlers** to apply settings on load and when user changes preference
4. **Preload preference state** from persistence layer on app start

### Testing Checklist
- [ ] Keyboard navigation works in compact/large UI modes
- [ ] Focus indicators visible in high-contrast mode
- [ ] Animations disabled/slowed in prefers-reduced-motion
- [ ] All preferences persist across app restarts
- [ ] No layout shift when toggling dense/loose spacing
- [ ] Screen readers announce all custom settings changes

---

## Quick Wins (Low Effort, High Impact)

1. **Add `:focus-visible` styles** → 15 min
2. **Add hover/active states to buttons** → 20 min
3. **Move hint animations to prefers-reduced-motion** → 10 min
4. **Add `role="region"` to columns** → 15 min
5. **Add tooltips to icon buttons** → 30 min
6. **Increase status detail font size** → 5 min

**Total Time:** ~1.5 hours for ~50% improvement in UX

---

## Next Steps

1. **Review** this document with stakeholders for priority alignment
2. **Implement Phase 1** (accessibility fixes) first — highest impact
3. **Gather user feedback** on which customization options matter most
4. **Prototype** settings UI with top 3–5 options
5. **Iterate** based on playtester feedback

---

## Appendix: Web Design Guidelines Compliance Check

### ✅ Passing
- Semantic HTML (`<button>`, `<section>`, `<label>`)
- ARIA labels on icon buttons
- ARIA live regions for status updates
- Form controls with labels
- Prefers-reduced-motion support (partial)
- Responsive layout with media queries
- Touch-friendly targets (cards ~60x80px)

### ⚠️ Partial
- Focus indicators (only on cards, not buttons)
- Animation compliance (hint glows not covered)
- Hover states (buttons, limited implementation)

### ❌ Missing
- Visible focus rings on all interactive elements
- Keyboard navigation for card selection (arrow keys)
- Dialog focus trap
- Loading states on buttons
- Confirmation on destructive actions
- Focus-visible outlines per WCAG AA

---

## References
- [Vercel Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines)
- [WCAG 2.1 Level AA](https://www.w3.org/WAI/WCAG21/quickref/)
- [MDN: Focus-visible](https://developer.mozilla.org/en-US/docs/Web/CSS/:focus-visible)
- [Inclusive Components](https://inclusive-components.design/)
