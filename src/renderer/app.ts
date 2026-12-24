// @ts-nocheck
import { computePersistKey } from '../shared/persist-key';
import { shouldRecordAbandonLoss, dealFlagsAfterRestart, restoreDealLossTracking } from '../shared/abandon-loss';
import { validateCard, hasCompleteDeck } from '../shared/deck-integrity';
import { SUIT_TARGETS } from '../shared/progression';

const boardEl = document.getElementById("board") as any;
const statusEl = document.getElementById("status") as any;
const statusDetailEl = document.getElementById("statusDetail") as any;
const stockPileEl = document.getElementById("stockPile") as any;
const stockStackEl = document.getElementById("stockStack") as any;
const stockCountEl = document.getElementById("stockCount");
const completeRunSlotsEl = document.getElementById("completeRunSlots") as any;
const helpDialogEl = document.getElementById("helpDialog") as any;
const statsDialogEl = document.getElementById("statsDialog") as any;
const statsDialogBodyEl = document.getElementById("statsDialogBody") as any;
const clearStatsButtonEl = document.getElementById("clearStatsButton") as any;
const modeSelectEl = document.getElementById("settingsMode") as any;
const themeSelectEl = document.getElementById("settingsTheme") as any;
const newGameButtonEl = document.getElementById("newGameButton") as any;
const restartButtonEl = document.getElementById("restartButton") as any;
const dealButtonEl = document.getElementById("dealButton") as any;
const undoButtonEl = document.getElementById("undoButton") as any;
const redoButtonEl = document.getElementById("redoButton") as any;
const hintButtonEl = document.getElementById("hintButton") as any;
const autoFinishButtonEl = document.getElementById("autoFinishButton") as any;
const statsButtonEl = document.getElementById("statsButton") as any;
const fullscreenButtonEl = document.getElementById("fullscreenButton") as any;
const helpButtonEl = document.getElementById("helpButton") as any;
const exitButtonEl = document.getElementById("exitButton") as any;
const statChipScoreValueEl = document.getElementById("statChipScoreValue") as any;
const statChipMovesValueEl = document.getElementById("statChipMovesValue") as any;
const statChipTimeValueEl = document.getElementById("statChipTimeValue") as any;
const statChipRunsValueEl = document.getElementById("statChipRunsValue") as any;
const bottomControlsEl = document.querySelector('.bottom-controls') as any;
const devTestVictoryButtonEl = document.getElementById('devTestVictoryButton') as any;

function isRendererDebugEnabled() {
  try {
    const params = new URLSearchParams(window.location.search || "");
    return params.get("debug") === "1" || window.localStorage.getItem("SPIDER_DEBUG") === "1";
  } catch {
    return false;
  }
}

const RENDERER_DEBUG = isRendererDebugEnabled();

function debugLog(...args) {
  if (RENDERER_DEBUG) {
    console.debug(...args);
  }
}

function debugWarn(...args) {
  if (RENDERER_DEBUG) {
    console.warn(...args);
  }
}

function safeStringify(obj) {
  try {
    return JSON.stringify(obj);
  } catch (e) {
    const seen = new WeakSet();
    try {
      return JSON.stringify(obj, function (_k, v) {
        if (typeof v === 'object' && v !== null) {
          if (seen.has(v)) return '[Circular]';
          seen.add(v);
        }
        return v;
      });
    } catch (e2) {
      return String(obj);
    }
  }
}

async function maybePromptNewGameAfterWinNoSave(defaultMode) {
  // Show the same new-game prompt used after a restored win, but when
  // the last completed game marker exists without a valid saved snapshot.
  // This lets users pick number of suits before starting a new deal.
  await showNewGamePrompt(
    'Your last session finished with a completed game. Choose the number of suits for the next deal and start when ready.',
    String(defaultMode || modeSelectEl.value || 1),
    'after restored marker'
  );
}

// Shows the new-game prompt dialog (pick suits, then start) shared by the
// restored-win and win-marker-without-save flows, creating it on first use.
// No-op if already open.
async function showNewGamePrompt(message, defaultMode, errorContext, options: { title?: string; achievements?: string[]; cancelMessage?: string } = {}) {
  let dlg = document.getElementById('newGamePromptDialog');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'newGamePromptDialog';
    dlg.className = 'settings-dialog';
    dlg.innerHTML = `
      <form method="dialog" class="settings-panel new-game-prompt">
        <div class="settings-header">
          <h2 class="new-game-prompt-title"></h2>
          <div class="settings-header-actions">
            <button type="submit" value="cancel" class="settings-close" aria-label="Close">✕</button>
          </div>
        </div>
        <div class="settings-columns">
          <div class="settings-col-left">
            <p class="new-game-prompt-message"></p>
            <div class="new-game-prompt-achievements" hidden>
              <h3></h3>
              <ul></ul>
            </div>
            <label class="settings-row">
              Number of Suits
              <select id="newGameModeSelect">
                <option value="1">1 Suit (Easy)</option>
                <option value="2">2 Suits (Medium)</option>
                <option value="4">4 Suits (Hard)</option>
              </select>
            </label>
          </div>
        </div>
        <menu class="dialog-actions">
          <button id="newGameStartBtn" type="submit" value="start" class="primary">Start</button>
          <button type="submit" value="cancel">Cancel</button>
        </menu>
      </form>
    `;
    document.body.appendChild(dlg);
  }

  if (dlg.open) return;
  const messageEl = dlg.querySelector('.new-game-prompt-message');
  if (messageEl) messageEl.textContent = message;
  const titleEl = dlg.querySelector('.new-game-prompt-title');
  if (titleEl) titleEl.textContent = options.title || 'Start a new game?';
  const achievements = options.achievements || [];
  const achievementsEl = dlg.querySelector('.new-game-prompt-achievements') as HTMLElement | null;
  if (achievementsEl) {
    achievementsEl.hidden = achievements.length === 0;
    achievementsEl.querySelector('h3').textContent = achievements.length > 1 ? '🏆 Achievements unlocked' : '🏆 Achievement unlocked';
    achievementsEl.querySelector('ul').replaceChildren(...achievements.map((label) => {
      const li = document.createElement('li');
      li.textContent = label;
      return li;
    }));
  }
  const cancelMessage = options.cancelMessage !== undefined
    ? options.cancelMessage
    : 'Last game was already completed. Start a new game when you are ready.';
  const modeSelect = dlg.querySelector('#newGameModeSelect');
  if (modeSelect) modeSelect.value = defaultMode;
  try { enhanceSelects(dlg); } catch (e) { void e; }
  // Reset so Escape/backdrop close doesn't reuse a previous 'start' choice.
  dlg.returnValue = '';

  const startNew = async (context) => {
    try {
      await startNewGame(getSeedForNewGame);
    } catch (err) {
      console.error(`Failed to start new game ${context}:`, err);
      try { window.alert('Failed to start new game: ' + (err && err.message ? err.message : String(err))); } catch (e) { void e; }
    }
  };

  try {
    dlg.showModal();
    dlg.addEventListener('close', async function onclose() {
      try { dlg.removeEventListener('close', onclose); } catch (e) { void e; }
      if (dlg.returnValue === 'start') {
        const chosenMode = Number((modeSelect && modeSelect.value) || defaultMode);
        if (modeSelectEl) modeSelectEl.value = String(chosenMode);
        await startNew(errorContext);
      } else if (cancelMessage) {
        setStatusDetail(cancelMessage);
      }
    }, { once: true });
  } catch (err) {
    // Fallback to native confirm if <dialog> is unavailable
    if (window.confirm('You completed your last game. Start a new game now?')) {
      await startNew(`${errorContext} (fallback)`);
    } else if (cancelMessage) {
      setStatusDetail(cancelMessage);
    }
  }
}

// Close modal dialogs when user clicks/touches outside them (backdrop).
function enableDialogBackdropClose(dialog) {
  if (!dialog) return;
  dialog.addEventListener('pointerdown', (evt) => {
    // Coordinates relative to viewport
    const rect = dialog.getBoundingClientRect();
    const x = evt.clientX;
    const y = evt.clientY;
    if (x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
      try {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.open = false;
      } catch (err) { void err; // ignore errors closing dialog
      }
    }
  });
}

// Enable backdrop-close for built-in dialogs
enableDialogBackdropClose(helpDialogEl);
enableDialogBackdropClose(statsDialogEl);

// User preferences (UI customization). Loaded from disk in bootstrap();
// applied to the document via data-* attributes and body classes.
let userPreferences = (window.spiderPreferencesSchema
  ? window.spiderPreferencesSchema.createDefaultPreferences()
  : null);

function applyUserPreferences() {
  if (!userPreferences) return;
  const root = document.documentElement;
  const body = document.body;

  root.dataset.uiDensity = userPreferences.ui.density;
  root.dataset.animationSpeed = userPreferences.animation.speed;
  root.dataset.focusColor = userPreferences.accessibility.focusColor;
  root.dataset.focusThickness = userPreferences.accessibility.focusThickness;
  // The OS "more contrast" request turns it on too, like reduced motion.
  const osPrefersContrast = window.matchMedia && window.matchMedia("(prefers-contrast: more)").matches;
  root.dataset.highContrast = userPreferences.accessibility.highContrast || osPrefersContrast ? "on" : "off";
  root.dataset.fourColorSuits = userPreferences.accessibility.fourColorSuits ? "on" : "off";
  root.dataset.iconSize = userPreferences.ui.iconSize || 'normal';
  root.dataset.showIconText = userPreferences.ui.showIconText ? 'true' : 'false';
  root.dataset.cardShadows = userPreferences.board.showCardShadows ? "on" : "off";
  root.dataset.selectionGlow = userPreferences.animation.selectionGlow ? "on" : "off";
  root.dataset.victoryAnimation = userPreferences.animation.victoryAnimation ? "on" : "off";

  // Respect user's preferred card overlap/stacking mode (compact | normal | expanded)
  const overlapMode = (userPreferences.board && userPreferences.board.cardOverlapMode) || stackingMode;
  root.dataset.cardOverlapMode = overlapMode || 'compact';
  // Mirror into the runtime stackingMode variable used by sizing logic
  stackingMode = overlapMode || stackingMode;

  // Card size preference (small | medium | large)
  const cardSize = userPreferences.ui && userPreferences.ui.cardSize ? userPreferences.ui.cardSize : 'medium';
  root.dataset.cardSize = cardSize;

  if (userPreferences.ui.fullWidthMode) {
    body.classList.add("fullwidth-mode");
  } else {
    body.classList.remove("fullwidth-mode");
  }

  root.dataset.layoutMode = userPreferences.ui.layoutMode || 'classic';

  if (userPreferences.accessibility.showKeyboardShortcuts) {
    body.dataset.showShortcuts = "1";
  } else {
    delete body.dataset.showShortcuts;
  }

  // If user requested starting in fullscreen, try to enter fullscreen now.
  // This is best-effort; some platforms may restrict programmatic fullscreen.
  try {
    if (userPreferences.ui && userPreferences.ui.startFullScreen && !document.fullscreenElement) {
      // toggleFullscreen is hoisted, safe to call here.
      toggleFullscreen().catch(() => {});
    }
  } catch (e) { void e; // ignore failures
  }
}

let _prefSaveTimer = null;

function persistUserPreferences() {
  if (!window.spiderApi || !window.spiderApi.savePreferences) return;
  window.spiderApi.savePreferences(userPreferences).catch((err) => {
    console.warn("Failed to save preferences:", err);
  });
}

function schedulePersistUserPreferences() {
  if (_prefSaveTimer !== null) window.clearTimeout(_prefSaveTimer);
  _prefSaveTimer = window.setTimeout(() => {
    _prefSaveTimer = null;
    persistUserPreferences();
  }, 250);
}

function setPreferencePath(path, value) {
  if (!userPreferences) return;
  const segments = path.split(".");
  let obj = userPreferences;
  for (let i = 0; i < segments.length - 1; i += 1) {
    if (!obj[segments[i]] || typeof obj[segments[i]] !== "object") return;
    obj = obj[segments[i]];
  }
  obj[segments[segments.length - 1]] = value;
  applyUserPreferences();
  schedulePersistUserPreferences();
}

// Asset configuration â€” changeable at runtime via the Settings dialog.
// Use relative paths from src/renderer/ so Electron's file:// protocol works.
let CARD_ASSET_SET = 'hayeah-hq';
let CARD_BACK_SET  = 'builtin';

const ASSET_BASE = '../../assets/cards';

// Save format version. Bump this whenever the snapshot schema changes in a
// backwards-incompatible way, and add a migration branch in restoreFromPersistence.
const CURRENT_SAVE_VERSION = 3;

const PIP_POSITIONS = {
  1: [[90, 126]],
  2: [[90, 78], [90, 174]],
  3: [[90, 70], [90, 126], [90, 182]],
  4: [[62, 74], [118, 74], [62, 178], [118, 178]],
  5: [[62, 74], [118, 74], [90, 126], [62, 178], [118, 178]],
  6: [[62, 70], [118, 70], [62, 126], [118, 126], [62, 182], [118, 182]],
  7: [[62, 66], [118, 66], [62, 112], [118, 112], [90, 146], [62, 188], [118, 188]],
  8: [[62, 64], [118, 64], [62, 104], [118, 104], [62, 146], [118, 146], [62, 188], [118, 188]],
  9: [[62, 60], [118, 60], [62, 98], [118, 98], [90, 126], [62, 154], [118, 154], [62, 192], [118, 192]],
  10: [[62, 56], [118, 56], [62, 90], [118, 90], [62, 124], [118, 124], [62, 158], [118, 158], [62, 192], [118, 192]]
};

const artImageCache = new Map();

// Rank name used by hayeah-hq/mattcain filenames: ace, 2-10 (numeric), jack, queen, king
function rankToFileName(rank) {
  if (rank === 1)  return 'ace';
  if (rank === 11) return 'jack';
  if (rank === 12) return 'queen';
  if (rank === 13) return 'king';
  return String(rank);
}

const SUIT_NAMES    = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
const SUIT_INITIALS = { S: 's',      H: 'h',      C: 'c',     D: 'd'        };

function getCardFrontUrl(card) {
  const suit     = SUIT_NAMES[card.suit]    || card.suit;
  const suitInit = SUIT_INITIALS[card.suit] || card.suit;
  const rank     = card.rank;

  switch (CARD_ASSET_SET) {
    case 'hayeah-hq':
    case 'mattcain': {
      const r       = rankToFileName(rank);
      const subdir  = CARD_ASSET_SET === 'mattcain' ? 'imgs' : 'svg-cards';
      return `${ASSET_BASE}/${CARD_ASSET_SET}/${subdir}/${r}_of_${suit}.svg`;
    }
    case 'digitaldesignlabs': {
      let r;
      if (rank === 1)       r = '1';
      else if (rank === 11) r = 'j';
      else if (rank === 12) r = 'q';
      else if (rank === 13) r = 'k';
      else                  r = String(rank);
      return `${ASSET_BASE}/digitaldesignlabs/unminified/${suit}/${r}${suitInit}.svg`;
    }
    default:
      return null;
  }
}

function getCardBackUrl() {
  if (CARD_BACK_SET === 'mattcain') return `${ASSET_BASE}/mattcain/imgs/back.svg`;
  return null;
}

function withCachedArtImage(url, alt, onReady, onError) {
  const existing = artImageCache.get(url);
  if (existing && existing.status === 'ready') {
    const clone = existing.image.cloneNode(true);
    clone.className = 'card-art';
    clone.alt = alt;
    onReady(clone);
    return;
  }
  if (existing && existing.status === 'error') {
    onError();
    return;
  }
  if (existing && existing.status === 'loading') {
    existing.waiters.push({ alt, onReady, onError });
    return;
  }

  const image = new window.Image();
  image.decoding = 'async';
  image.className = 'card-art';

  const entry = {
    status: 'loading',
    image,
    waiters: [{ alt, onReady, onError }]
  };
  artImageCache.set(url, entry);

  image.onload = () => {
    entry.status = 'ready';
    const waiters = entry.waiters.splice(0, entry.waiters.length);
    waiters.forEach((waiter) => {
      const clone = image.cloneNode(true);
      clone.className = 'card-art';
      clone.alt = waiter.alt;
      waiter.onReady(clone);
    });
  };

  image.onerror = () => {
    entry.status = 'error';
    const waiters = entry.waiters.splice(0, entry.waiters.length);
    waiters.forEach((waiter) => waiter.onError());
  };

  image.src = url;
}

function applyCardArt(cardEl, card, isFaceDown) {
  if (isFaceDown) {
    const backUrl = getCardBackUrl();
    if (!backUrl) return;
    withCachedArtImage(backUrl, 'card back', (img) => {
      // Replace only the art node when new art is ready to avoid
      // clearing the element (which causes a visual flash).
      const existing = cardEl.querySelector('.card-art');
      if (existing) existing.replaceWith(img);
      else cardEl.appendChild(img);
      cardEl.classList.remove('pending-art');
    }, () => {
      // On error, replace existing art with inline SVG fallback.
      const tmp = document.createElement('div');
      tmp.innerHTML = cardSvgMarkup(card, true);
      const svgNode = tmp.firstElementChild;
      const existing = cardEl.querySelector('.card-art');
      if (svgNode) {
        if (existing) existing.replaceWith(svgNode);
        else cardEl.appendChild(svgNode);
      }
      cardEl.classList.remove('pending-art');
    });
    return;
  }

  if (!CARD_ASSET_SET || CARD_ASSET_SET === 'builtin') return;

  const url = getCardFrontUrl(card);
  if (!url) return;

  withCachedArtImage(url, cardFullLabel(card), (img) => {
    // Replace only the art node to keep other DOM stable and avoid flash.
    const existing = cardEl.querySelector('.card-art');
    if (existing) existing.replaceWith(img);
    else cardEl.appendChild(img);
    cardEl.classList.remove('pending-art');
  }, () => {
    const tmp = document.createElement('div');
    tmp.innerHTML = cardSvgMarkup(card, false);
    const svgNode = tmp.firstElementChild;
    const existing = cardEl.querySelector('.card-art');
    if (svgNode) {
      if (existing) existing.replaceWith(svgNode);
      else cardEl.appendChild(svgNode);
    }
    cardEl.classList.remove('pending-art');
  });
}

function shouldUseDeferredArt(isFaceDown) {
  if (isFaceDown) {
    return Boolean(getCardBackUrl());
  }

  return Boolean(CARD_ASSET_SET && CARD_ASSET_SET !== 'builtin');
}

// Keep a bounded undo history to avoid unbounded memory growth in long
// play sessions. 500 is a practical default (can be tuned later).
const MAX_HISTORY_DEPTH = 1000;
// Maximum number of history entries persisted to disk per save. Kept well
// below the in-memory undo depth: each entry is a full GameState snapshot,
// and history dominates save-file size (98%+ of the file at 200 moves with
// the old cap). In-memory undo/redo depth during play is unaffected; only
// how much of that history survives an app restart is reduced.
const MAX_PERSISTED_HISTORY = 50;
// A fresh deal holds back 50 cards as five stock deals of ten.
const STOCK_DEAL_COUNT = 5;

// Keyed card element cache â€” maps cardId -> HTMLElement so DOM nodes are reused
// across renders instead of being destroyed and recreated every frame.
const cardNodeCache = new Map();
// renderTopLane rebuilds the stock pile only when this key changes.
let lastStockKey = '';
let stockArtGeneration = 0;
// Cached decoded card images keyed by URL.
// Cleared when card-front/card-back configuration changes.
// Browser-level URL caching still applies; this avoids repeated Image setup.

// Stable column element references â€” created once, reused every render.
let boardColumnEls = null;
let lastSizingSignature = null;
let runSlotEls = null;
let runSlotFreezeOverlay = null;

// Cached getComputedStyle()-derived sizing constants (board padding/gap,
// --card-min-width) and the bottom-controls overlay height. These only
// change on window resize or a card-density/size preference change, so they
// are measured once and reused across renders instead of forcing a style
// resolution (and, for the overlay height, a forced reflow) on every call to
// optimizeCardSizing(). Invalidated by invalidateSizingConstantsCache(),
// called from the resize/density-change handlers below.
let cachedSizingConstants = null;
// Card width computed by the most recent optimizeCardSizing() pass, reused
// by getCardDimensions()/getVisibleCardOffsets() so they don't need to
// re-read the --card-display-width CSS custom property.
let cachedCardWidth = null;
// Cached left/top/width for the bottom-controls overlay (see
// positionBottomControls()). Only recomputed alongside the sizing constants.
let cachedBottomControlsPosition = null;
// Cached --card-overlap-up/-down and --fisheye-reach/-target-ratio custom
// properties, read via getVisibleCardOffsets()/applyHoverTransforms(). These
// are only ever written by optimizeCardSizing(), so they're safe to cache
// alongside the other sizing constants instead of resolving computed style
// on every pointerover/tap.
let cachedFisheyeConstants = null;

function invalidateSizingConstantsCache() {
  cachedSizingConstants = null;
  cachedBottomControlsPosition = null;
  cachedFisheyeConstants = null;
}

function getFisheyeConstants() {
  if (!cachedFisheyeConstants) {
    const rootStyles = getComputedStyle(document.documentElement);
    cachedFisheyeConstants = {
      overlapUp: parseFloat(rootStyles.getPropertyValue("--card-overlap-up")) || 0,
      overlapDown: parseFloat(rootStyles.getPropertyValue("--card-overlap-down")) || 0,
      reach: Math.max(1, parseInt(rootStyles.getPropertyValue('--fisheye-reach'), 10) || 3),
      targetRatio: parseFloat(rootStyles.getPropertyValue('--fisheye-target-ratio')) || 0.4
    };
  }
  return cachedFisheyeConstants;
}

const STACK_SIZING_STEP = 3;
const TOUCH_PEEK_DELAY_MS = 320;
// Threshold (pixels) for touch movement to be considered a drag vs tap.
const TOUCH_MOVE_THRESHOLD = 20;
// Face-up cards: default visible strip when stacking is compact. Lower values
// show less of each card so long stacks fit without scrolling.
const COMPACT_VISIBLE_RATIO = 0.14;
// Absolute minimum visible strip for face-up cards in very long stacks.
// Kept low so columns with many cards stay within the board height.
const MIN_VISIBLE_UP_RATIO = 0.08;
const ABSOLUTE_MIN_VISIBLE_PX = 18;
// Hard floor (fraction of card height) below which a face-up card's visible
// strip must never shrink, so the top-left rank+suit index is always legible.
// Applied regardless of density; deeper columns rely on the hover fisheye and
// board scroll rather than hiding the suit entirely.
const SUIT_INDEX_VISIBLE_RATIO = 0.13;
// Face-down cards always show a fixed-pixel strip regardless of stack depth.
// Increased to improve readability/counting of hidden cards at stack tops.
const VISIBLE_DOWN_PX = 18;
// Side Rails gives the columns the full window height, so face-up stacks fan
// out to fill it, up to this visible fraction of each card.
const SIDE_RAILS_MAX_VISIBLE_RATIO = 0.30;

let state = null;
let activeSeed = "";
let selection = null;
let clickCycle = null;
let hintCycle = null;
let pointerContext = null;
let dragState = null;
let touchPeekCardId = null;
let hoverState = { cardId: null, columnEl: null, index: null, affectedEls: [] };
let hintPreview = null;
let historyPast = [];
let historyFuture = [];
// Snapshot captured just before an unrecoverable loss (no undo history left)
// is recorded to statistics, so the player can opt to restart the same seed
// for free instead of keeping the loss on their record.
let lastLossRevertState = null;
let hintCount = 0;
let elapsedBaseMs = 0;
let elapsedStartedAtMs = Date.now();
let timerPaused = false;
let timerTickIntervalId = null;
let lastRenderedElapsedSecond = -1;
let progressionState = {
  byMode: {
    1: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, currentWinStreak: 0, currentLossStreak: 0, bestWinStreak: 0, bestLossStreak: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } },
    2: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, currentWinStreak: 0, currentLossStreak: 0, bestWinStreak: 0, bestLossStreak: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } },
    4: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, currentWinStreak: 0, currentLossStreak: 0, bestWinStreak: 0, bestLossStreak: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } }
  },
  lastGame: null,
  achievements: {
    wins10: false,
    wins100: false,
    elite95After20: false,
    winStreak5: false,
    winStreak10: false,
    speedster: false,
    efficient: false,
    speed1: false,
    speed2: false,
    speed4: false,
    moves1: false,
    moves2: false,
    moves4: false,
    allRounder: false,
    dedicated: false,
    noHintHero: false,
    comeback: false
  }
};
// Track seeds ("${mode}:${seed}") already recorded as wins to avoid double-counting re-wins
let recordedSeeds = new Set();
// Bumped on every recordedSeeds add/delete/clear so the save dedup key changes too.
let recordedSeedsRevision = 0;
let completionRecorded = false;
// True once a loss has been recorded for the current deal. Unlike
// completionRecorded it is not recomputed on undo/redo, so undoing out of a
// dead end and hitting another one can't record a second loss for one deal.
let lossRecordedForDeal = false;
// True when the current deal was played (moves made) before a restart, so
// abandoning it after the restart still counts as a loss.
let dealPlayedBeforeRestart = false;
// Guards against overlapping startNewGame() calls (e.g. double-pressing "New
// Game") and blocks board input while a new game is being prepared, since
// that preparation can await a seed search that takes a while.
let newGameInFlight = false;
let _moveCacheBoardHash: string | null = null;
let _moveCacheRankedMoves: any[] | null = null;
let _moveCacheRankedHints: any[] | null = null;
// Auto-finish (#126): the plan is cached per state object (state is replaced,
// never mutated, on every change) so render() doesn't re-run the search. While a run is in progress, autoFinishExpectedState is
// the state the run itself last produced; any other state (manual move,
// undo, new game, restore) means the player intervened and the run stops.
let _autoFinishPlanState = null;
let _autoFinishPlan: any[] | null = null;
let _autoFinishSearchQueued = false;
let autoFinishRunning = false;
let autoFinishTimer: number | null = null;
let autoFinishExpectedState = null;
let autoFinishWasAvailable = false;
let saveTimeout = null;
let saveIdleHandle: number | null = null;
let lastPersistedKey = "";
let stackingMode = 'compact';
let maxFaceUpCards = 16; // user-configurable target for face-up cards to fit (0 = disabled)
let winnableGuaranteeMode = false; // only deal games estimated to be winnable
let pendingAnimationPlan = null;
let pendingVictoryReturnAnimation = null;
let pendingVictoryInfo = null;
let victoryReturnAnimationRunning = false;
let activeCompletionAnimations = 0;
let historyTransitionTimeout = null;
let victoryReturnTimeoutId = null;
let victoryAnimationRequested = false;
let progressionRevision = 0;
let statsDialogRenderKey = "";
let statsDialogRenderFrame = 0;
let statsDialogActiveTab = "overall";

let currentWinnabilityAnalysis = null; // analysis for the activeSeed

const COMPLETION_RUN_CARD_COUNT = 13;
const COMPLETION_CARD_STAGGER_MS = 20;
const COMPLETION_MOVE_DURATION_MS = 820;
// Pause between auto-finish moves (scaled by animation speed) so each move's
// animation plays before the next one starts.
const AUTO_FINISH_STEP_MS = 320;
const VICTORY_SPARK_COUNT = 52;
const VICTORY_SPARK_COLORS = ['#ffe17a', '#7de3ff', '#ff8f6b', '#7df39a', '#f7f0d3'];

// Read the UI animation scale from CSS so JS-driven animations match CSS.
function getAnimationScale() {
  try {
    const rootStyles = getComputedStyle(document.documentElement);
    const cssVal = rootStyles.getPropertyValue('--animation-scale');
    const parsed = parseFloat(cssVal);
    if (Number.isFinite(parsed)) return parsed;
  } catch (e) { /* ignore */ }
  // Fallback to user preference mapping if CSS variable isn't available.
  const speed = userPreferences && userPreferences.animation
    ? userPreferences.animation.speed
    : 'normal';
  if (speed === 'slow') return 1.8;
  if (speed === 'fast') return 0.55;
  if (speed === 'off') return 0;
  return 1;
}

function getVictoryAnimationScale() {
  const scale = getAnimationScale();
  return scale <= 0 ? 0.55 : scale;
}

function getCompletionTimingProfile() {
  const scale = getAnimationScale();
  return {
    revealPauseMs: Math.max(20, Math.round(260 * scale)),
    descendStaggerMs: Math.max(6, Math.round(95 * scale)),
    descendDurationMs: Math.max(20, Math.round(430 * scale)),
    flipDownDurationMs: Math.max(16, Math.round(220 * scale)),
    holdPileMs: Math.max(20, Math.round(220 * scale)),
    toSlotStaggerMs: Math.max(6, Math.round(105 * scale)),
    toSlotDurationMs: Math.max(24, Math.round(520 * scale)),
    flipUpDurationMs: Math.max(16, Math.round(220 * scale)),
    settleLandMs: Math.max(30, Math.round(160 * scale))
  };
}

function estimateCompletionAnimationTotalMs(delayMs = 0) {
  const t = getCompletionTimingProfile();
  const cards = COMPLETION_RUN_CARD_COUNT;
  const descendTail = t.revealPauseMs + ((cards - 1) * t.descendStaggerMs) + t.descendDurationMs + t.flipDownDurationMs;
  const returnTail = t.holdPileMs + ((cards - 1) * t.toSlotStaggerMs) + t.toSlotDurationMs + t.flipUpDurationMs;
  return delayMs + descendTail + returnTail;
}

function getAnimRunCount(options) {
  if (options && typeof options.runCardCount === 'number') {
    return Math.max(1, Math.min(COMPLETION_RUN_CARD_COUNT, Math.floor(options.runCardCount)));
  }
  if (options && options.dev) {
    return COMPLETION_RUN_CARD_COUNT;
  }
  return COMPLETION_RUN_CARD_COUNT;
}

function playVictoryBurst() {
  const scale = getVictoryAnimationScale();
  if (isReducedMotionPreferred()) return;

  const boardRect = boardEl.getBoundingClientRect();
  if (boardRect.width < 120 || boardRect.height < 120) return;

  const centerX = boardRect.left + boardRect.width / 2;
  const centerY = boardRect.top + boardRect.height * 0.43;
  const spread = Math.max(180, Math.min(boardRect.width, boardRect.height) * 0.46);
  const ringDuration = Math.max(180, Math.round(760 * scale));
  const sparkDuration = Math.max(220, Math.round(1180 * scale));

  for (let i = 0; i < 3; i += 1) {
    const ring = document.createElement('div');
    ring.className = 'victory-burst-ring';
    ring.style.left = `${centerX}px`;
    ring.style.top = `${centerY}px`;
    ring.style.setProperty('--ring-size', `${Math.round(spread * (0.5 + i * 0.18))}px`);
    ring.style.setProperty('--ring-delay', `${Math.round(i * 95 * scale)}ms`);
    ring.style.setProperty('--ring-duration', `${ringDuration}ms`);
    document.body.appendChild(ring);
    window.setTimeout(() => ring.remove(), ringDuration + Math.round(i * 95 * scale) + 80);
  }

  for (let i = 0; i < VICTORY_SPARK_COUNT; i += 1) {
    const angle = (i / VICTORY_SPARK_COUNT) * Math.PI * 2 + (Math.random() * 0.28 - 0.14);
    const distance = spread * (0.35 + Math.random() * 0.85);
    const size = Math.round(5 + Math.random() * 9);
    const sparkColor = VICTORY_SPARK_COLORS[i % VICTORY_SPARK_COLORS.length];
    const spark = document.createElement('div');
    spark.className = 'victory-spark';
    spark.style.left = `${centerX}px`;
    spark.style.top = `${centerY}px`;
    spark.style.width = `${size}px`;
    spark.style.height = `${Math.max(4, Math.round(size * 0.42))}px`;
    spark.style.color = sparkColor;
    spark.style.background = sparkColor;
    spark.style.setProperty('--spark-x', `${Math.cos(angle) * distance}px`);
    spark.style.setProperty('--spark-y', `${Math.sin(angle) * distance + boardRect.height * 0.14}px`);
    spark.style.setProperty('--spark-rotate', `${Math.round(220 + Math.random() * 540)}deg`);
    spark.style.setProperty('--spark-delay', `${Math.round(Math.random() * 170 * scale)}ms`);
    spark.style.setProperty('--spark-duration', `${sparkDuration + Math.round(Math.random() * 260 * scale)}ms`);
    document.body.appendChild(spark);
    window.setTimeout(() => spark.remove(), sparkDuration + Math.round(430 * scale));
  }
}

if (window.spiderProgression && window.spiderProgression.createDefaultProgression) {
  progressionState = window.spiderProgression.createDefaultProgression();
}

function randomSeed() {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

function formatDifficultyLabel(analysis) {
  if (!analysis) return 'Difficulty: unknown';
  const label = analysis.difficulty || analysis.status || 'unknown';
  return typeof analysis.score === 'number'
    ? `Difficulty: ${label} (${analysis.score}/100)`
    : `Difficulty: ${label}`;
}

function elapsedMs() {
  if (timerPaused) return elapsedBaseMs;
  return elapsedBaseMs + (Date.now() - elapsedStartedAtMs);
}

function pauseTimer() {
  if (!timerPaused) {
    timerPaused = true;
    elapsedBaseMs += Date.now() - elapsedStartedAtMs;
  }
}

function resumeTimer() {
  if (timerPaused) {
    timerPaused = false;
    elapsedStartedAtMs = Date.now();
  }
}

function shouldRunTimerForWindowState() {
  if (typeof document === 'undefined') return true;
  return !document.hidden;
}

// Starts/stops the 250ms tick that keeps the elapsed-time display moving.
// Only runs while a game is in progress and the window is visible, so it
// doesn't keep firing while the app sits idle in the background.
function startTimerTickInterval() {
  if (timerTickIntervalId) return;
  timerTickIntervalId = window.setInterval(() => {
    syncTimerToWindowState();
    updateElapsedDisplay(false);
  }, 250);
}

function stopTimerTickInterval() {
  if (timerTickIntervalId) {
    window.clearInterval(timerTickIntervalId);
    timerTickIntervalId = null;
  }
}

function syncTimerToWindowState() {
  if (!state || state.status !== 'in_progress') {
    pauseTimer();
    stopTimerTickInterval();
    return;
  }
  if (shouldRunTimerForWindowState()) {
    resumeTimer();
    startTimerTickInterval();
  } else {
    pauseTimer();
    stopTimerTickInterval();
  }
}

function formatElapsed(totalMs) {
  const totalSeconds = Math.floor(totalMs / 1000);
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function updateElapsedDisplay(force = false) {
  if (!state) return;
  const currentElapsedMs = elapsedMs();
  const elapsedSeconds = Math.floor(currentElapsedMs / 1000);
  if (!force && elapsedSeconds === lastRenderedElapsedSecond) {
    return;
  }
  lastRenderedElapsedSecond = elapsedSeconds;
  const formattedElapsed = formatElapsed(currentElapsedMs);
  if (statusEl) {
    statusEl.textContent = `Score: ${state.score}\nMoves: ${state.moves}\nTime: ${formattedElapsed}\nRuns: ${state.completedRuns}`;
  }
  if (statChipTimeValueEl) {
    statChipTimeValueEl.textContent = formattedElapsed;
  }
}

function setStatusDetail(message = "") {
  if (statusDetailEl) {
    statusDetailEl.textContent = message;
    statusDetailEl.title = message;
  }
}

function ensureStateShape(nextState) {
  if (!Array.isArray(nextState.completedRunCards)) {
    nextState.completedRunCards = [];
  }
  return nextState;
}

function clearTransientUiState() {
  selection = null;
  clickCycle = null;
  hintCycle = null;
  hintPreview = null;
  // If we clear transient UI state (selection/hint), also clear any hover
  // transforms that were applied to expand stacks for inspection.
  clearHoverTransforms();
}

function cardLabel(card) {
  const rankMap = {
    1: "A",
    11: "J",
    12: "Q",
    13: "K"
  };
  return rankMap[card.rank] || String(card.rank);
}

function cardSuitSymbol(card) {
  const suitMap = {
    S: "\u2660",
    H: "\u2665",
    C: "\u2663",
    D: "\u2666"
  };
  return suitMap[card.suit];
}

function cardSuitColor(card) {
  return card.suit === "H" || card.suit === "D" ? "#b11717" : "#121212";
}

function getPipPositions(rank) {
  return PIP_POSITIONS[rank] || [];
}

function cardSvgMarkup(card, isFaceDown) {
  if (isFaceDown) {
    const gid = card.id;
    return `
      <svg class="card-art" viewBox="0 0 180 250" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="backGrad-${gid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--card-back-a)" />
            <stop offset="100%" stop-color="var(--card-back-b)" />
          </linearGradient>
          <pattern id="cross-${gid}" width="18" height="18" patternUnits="userSpaceOnUse">
            <path d="M0 0 L18 18 M18 0 L0 18" stroke="rgba(255,255,255,0.22)" stroke-width="2" />
          </pattern>
        </defs>
        <rect x="4" y="4" width="172" height="242" rx="14" fill="url(#backGrad-${gid})" />
        <rect x="14" y="14" width="152" height="222" rx="10" fill="url(#cross-${gid})" />
      </svg>
    `;
  }

  const rank = cardLabel(card);
  const suit = cardSuitSymbol(card);
  const suitColor = cardSuitColor(card);
  const pips = getPipPositions(card.rank);
  const gid = card.id;
  const pipMarkup = pips
    .map(([x, y]) => {
      return `<text x="${x}" y="${y}" text-anchor="middle" font-size="26" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" fill="${suitColor}">${suit}</text>`;
    })
    .join("");

  if (card.rank >= 11) {
    return `
      <svg class="card-art card-art-suit-${card.suit}" viewBox="0 0 180 250" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="frontGrad-${gid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--card-front-a)" />
            <stop offset="100%" stop-color="var(--card-front-b)" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="172" height="242" rx="14" fill="url(#frontGrad-${gid})" />
        <rect x="14" y="12" width="152" height="26" rx="8" fill="rgba(0,0,0,0.04)" />
        <text x="26" y="32" font-size="25" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}${suit}</text>
        <text x="90" y="146" text-anchor="middle" font-size="82" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}</text>
        <text x="90" y="198" text-anchor="middle" font-size="34" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" fill="${suitColor}">${suit}</text>
        <text x="154" y="222" text-anchor="end" font-size="24" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}${suit}</text>
      </svg>
    `;
  }

  return `
    <svg class="card-art card-art-suit-${card.suit}" viewBox="0 0 180 250" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="frontGrad-${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--card-front-a)" />
          <stop offset="100%" stop-color="var(--card-front-b)" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="172" height="242" rx="14" fill="url(#frontGrad-${gid})" />
      <rect x="14" y="12" width="152" height="26" rx="8" fill="rgba(0,0,0,0.04)" />
      <text x="26" y="32" font-size="25" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}${suit}</text>
      ${pipMarkup}
      <text x="154" y="222" text-anchor="end" font-size="24" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}${suit}</text>
    </svg>
  `;
}

function cardFullLabel(card) {
  const rankMap = {
    1: "A",
    11: "J",
    12: "Q",
    13: "K"
  };
  const suitMap = {
    S: "\u2660",
    H: "\u2665",
    C: "\u2663",
    D: "\u2666"
  };
  const rank = rankMap[card.rank] || String(card.rank);
  return `${rank}${suitMap[card.suit]}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function describeHintMove(hint) {
  const movingCards = state.columns[hint.sourceColumn]?.up.slice(hint.startIndex) || [];
  const leadCard = movingCards[0];
  const tailCard = movingCards[movingCards.length - 1];
  const movingLabel = movingCards.length > 1
    ? `${cardFullLabel(leadCard)} through ${cardFullLabel(tailCard)}`
    : cardFullLabel(leadCard);
  const destination = state.columns[hint.targetColumn];
  const destinationTop = destination?.up[destination.up.length - 1] || null;
  const destinationLabel = destinationTop
    ? `onto ${cardFullLabel(destinationTop)} in column ${hint.targetColumn + 1}`
    : `to empty column ${hint.targetColumn + 1}`;
  const prefix = hint.totalOptions && hint.cycleIndex !== undefined
    ? `Hint ${hint.cycleIndex + 1} of ${hint.totalOptions}: `
    : "Hint: ";

  return `${prefix}move ${movingLabel} from column ${hint.sourceColumn + 1} ${destinationLabel}.`;
}

function getCardDimensions() {
  // optimizeCardSizing() already computes the current card width every
  // render and caches it - reuse that instead of re-reading the CSS custom
  // property (getComputedStyle) which forces a style resolution pass.
  if (typeof cachedCardWidth === 'number' && cachedCardWidth > 0) {
    return { cardWidth: cachedCardWidth, cardHeight: cachedCardWidth * (250 / 180) };
  }
  const widthCss = getComputedStyle(document.documentElement).getPropertyValue('--card-display-width') || '';
  let cardWidth = parseFloat(widthCss);
  if (!cardWidth || Number.isNaN(cardWidth) || cardWidth <= 0) {
    const sample = boardEl.querySelector('.column .card');
    if (sample) {
      cardWidth = sample.getBoundingClientRect().width;
    } else {
      cardWidth = 84; // sensible fallback
    }
  }
  const cardHeight = cardWidth * (250 / 180);
  return { cardWidth, cardHeight };
}

// One MediaQueryList kept live rather than a new matchMedia() per call: this
// runs several times per move.
const reducedMotionQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
function isReducedMotionPreferred() {
  return !!reducedMotionQuery && reducedMotionQuery.matches;
}

// columns limits the pass to those columns' cards: a single MOVE only animates
// cards in its source and target columns, and each getBoundingClientRect()
// is noticeable on slow machines.
function captureCardRects(columns?: number[]) {
  // Skip the (batched, but still non-trivial) getBoundingClientRect() pass
  // over every card when the result would never be used: reduced-motion
  // and "animation speed: off" both skip animation playback entirely (see
  // buildAnimationPlan / buildDiffAnimationPlan / getAnimationScale).
  if (isReducedMotionPreferred() || getAnimationScale() <= 0) {
    return new Map();
  }
  const rects = new Map();
  const cards = columns
    ? columns.flatMap((c) => Array.from(boardColumnEls?.[c]?.querySelectorAll(".card[data-card-id]") || []))
    : boardEl.querySelectorAll(".card[data-card-id]");
  cards.forEach((cardEl: any) => {
    const cardId = cardEl.dataset.cardId;
    if (cardId) {
      rects.set(cardId, cardEl.getBoundingClientRect());
    }
  });
  return rects;
}

function findAddedCompletedRuns(prevState, nextState) {
  const previous = prevState.completedRunCards || [];
  const next = nextState.completedRunCards || [];
  const seen = new Set(previous.map((card) => card.id));
  const added = [];
  for (let i = 0; i < next.length; i += 1) {
    const card = next[i];
    if (card && !seen.has(card.id)) {
      added.push({ card, slotIndex: i });
      seen.add(card.id);
    }
  }
  return added;
}

function getVisibleCardOffsets() {
  const { overlapUp, overlapDown } = getFisheyeConstants();
  const { cardHeight } = getCardDimensions();
  return {
    up: Math.max(1, cardHeight - overlapUp),
    down: Math.max(1, cardHeight - overlapDown)
  };
}

// Apply smooth, decaying hover transforms to the hovered card and following
// cards in the same column. The hovered card receives the largest spacing
// (moves slightly up) and subsequent cards move down by incrementally
// smaller amounts. Reduced-motion users are respected and skipped.
function applyHoverTransforms(cardEl) {
  if (!cardEl || isReducedMotionPreferred()) return;
  // Only apply to face-up cards
  if (cardEl.dataset.face !== 'up') return;
  // Don't apply hover transforms while a drag visual is active â€” avoids
  // conflicting transforms and pointer-event churn that causes jitter.
  if (document.body.classList.contains('is-dragging')) return;
  clearHoverTransforms();
  const columnEl = cardEl.closest('.column');
  if (!columnEl) return;

  hoverState.cardId = cardEl.dataset.cardId;
  hoverState.columnEl = columnEl;
  hoverState.index = Number(cardEl.dataset.index);
  hoverState.affectedEls = [];

  // Only consider face-up cards for spacing adjustments
  const faceUpCards = Array.from(columnEl.querySelectorAll('.card[data-card-id][data-face="up"]'));
  // If there's only one face-up card, nothing to space out
  if (faceUpCards.length <= 1) return;
  // Find the hovered card index among the face-up list (be robust against dataset mismatch)
  const focus = faceUpCards.findIndex((el) => el.dataset.cardId === cardEl.dataset.cardId);
  if (focus < 0) return;

  // Fisheye lens: cards near the focus gain extra separation so their rank+suit
  // are fully readable; the effect tapers back to the normal compact spacing a
  // few cards away. The focus card stays put while neighbours fan up (above) and
  // down (below), so the spread stays bounded regardless of how deep the column
  // is â€” the key to scanning very long stacks.
  const { reach, targetRatio } = getFisheyeConstants();
  const { cardHeight } = getCardDimensions();
  const baseVisible = getVisibleCardOffsets().up; // current strip per face-up card
  // Extra reveal to add to the gap below the most-focused cards.
  const maxExtra = Math.max(0, cardHeight * targetRatio - baseVisible);
  if (maxExtra < 1) return; // cards already fully readable; nothing to do

  // Extra reveal added to the gap below card i (raised-cosine bump on the focus).
  const extraBelow = (i) => {
    const k = Math.abs(i - focus);
    if (k > reach) return 0;
    return maxExtra * 0.5 * (1 + Math.cos((Math.PI * k) / (reach + 1)));
  };

  // Cumulative offsets, then anchor on the focus card so it does not move.
  const offsets = new Array(faceUpCards.length).fill(0);
  for (let i = 1; i < faceUpCards.length; i += 1) {
    offsets[i] = offsets[i - 1] + extraBelow(i - 1);
  }
  const anchor = offsets[focus];
  for (let i = 0; i < faceUpCards.length; i += 1) {
    const dy = Math.round(offsets[i] - anchor);
    const el = faceUpCards[i];
    el.style.transform = dy ? `translateY(${dy}px)` : '';
    el.style.willChange = 'transform';
    hoverState.affectedEls.push(el);
  }
}

function clearHoverTransforms() {
  if (!hoverState || !hoverState.affectedEls) return;
  hoverState.affectedEls.forEach((el) => {
    el.style.transform = '';
    el.style.willChange = '';
  });
  hoverState.cardId = null;
  hoverState.columnEl = null;
  hoverState.index = null;
  hoverState.affectedEls = [];
}

// Remove any floating victory/completion flyer elements previously appended
// to the document body so a fresh game starts with a clean table.
function removeAllVictoryFlyers() {
  try {
    const selectors = [
      '.victory-celebrate-flyer',
      '.victory-return-flyer',
      '.victory-waterfall-flyer',
      '.victory-fan-flyer',
      '.victory-royal-flyer',
      '.victory-reverse-flyer',
      '.victory-wheel-flyer',
      '.victory-shuffle-flyer',
      '.victory-ace-flyer',
      '.victory-burst-ring',
      '.victory-spark',
      '.completion-flyer',
      '.completion-flyer-run'
    ];
    selectors.forEach((sel) => {
      const nodes = document.querySelectorAll(sel);
      nodes.forEach((n) => n.remove());
    });
  } catch (e) { void e; }
}

function getCompletionSourceRect(move, prevState, card, fallbackRect) {
  if (!move || move.type !== "MOVE") {
    return fallbackRect;
  }

  // If we captured a precise DOM rect for the card before the state change,
  // prefer it â€” it's the most accurate source to animate from and prevents
  // visual "jumps" when we later compute column-based positions.
  const destinationColumn = prevState.columns[move.targetColumn];
  const sourceColumn = prevState.columns[move.sourceColumn];
  if (!destinationColumn || !sourceColumn) {
    return fallbackRect;
  }

  const movingCards = sourceColumn.up.slice(move.startIndex);
  const movedIndex = movingCards.findIndex((item) => item.id === card.id);
  const destinationIndex = destinationColumn.up.findIndex((item) => item.id === card.id);

  let nextUpIndex = -1;
  if (destinationIndex >= 0) {
    nextUpIndex = destinationIndex;
  } else if (movedIndex >= 0) {
    nextUpIndex = destinationColumn.up.length + movedIndex;
  } else {
    return fallbackRect;
  }

  const targetColumnEl = boardColumnEls?.[move.targetColumn] || boardEl.querySelector(`.column[data-column="${move.targetColumn}"]`);
  if (!targetColumnEl) {
    return fallbackRect;
  }

  const columnRect = targetColumnEl.getBoundingClientRect();
  const offsets = getVisibleCardOffsets();
  // nextUpIndex is the Ace's position in the column's up stack; the King is
  // 12 positions above it (the run is K..A, 13 cards).  Use the King's
  // screen position as the flyer origin so cards appear to fly from the top
  // of the completed run, not the bottom.
  const kingUpIndex = Math.max(0, nextUpIndex - 12);
  const top = columnRect.top + (destinationColumn.down.length * offsets.down) + (kingUpIndex * offsets.up);
  const baseRect = fallbackRect || {
    width: columnRect.width,
    height: columnRect.width * (250 / 180)
  };

  return {
    left: columnRect.left,
    top,
    width: baseRect.width,
    height: baseRect.height,
    right: columnRect.left + baseRect.width,
    bottom: top + baseRect.height
  };
}

function buildAnimationPlan(move, prevState, nextState, beforeCardRects) {
  if (isReducedMotionPreferred()) {
    return null;
  }

  const scale = getAnimationScale();
  const moveAnimations = [];
  const completionAnimations = [];

  if (move.type === "MOVE") {
    const movingCards = prevState.columns[move.sourceColumn]?.up.slice(move.startIndex) || [];
    movingCards.forEach((card, index) => {
      const fromRect = beforeCardRects.get(card.id);
      if (fromRect) {
        moveAnimations.push({
          cardId: card.id,
          fromRect,
          delayMs: Math.max(0, Math.round(index * 16 * scale)),
          durationMs: Math.max(8, Math.round(260 * scale))
        });
      }
    });
  }

  if (move.type === "DEAL_STOCK") {
    const stockRect = stockStackEl.getBoundingClientRect();
    for (let columnIndex = 0; columnIndex < nextState.columns.length; columnIndex += 1) {
      const prevUp = prevState.columns[columnIndex]?.up || [];
      const nextUp = nextState.columns[columnIndex]?.up || [];
      const prevIds = new Set(prevUp.map((card) => card.id));
      const addedCard = nextUp.find((card) => !prevIds.has(card.id));
      if (addedCard) {
        moveAnimations.push({
          cardId: addedCard.id,
          fromRect: stockRect,
          delayMs: Math.max(0, Math.round(columnIndex * 22 * scale)),
          durationMs: Math.max(8, Math.round(300 * scale)),
          className: "dealt-card"
        });
      }
    }
  }

  // Calculate the end time of move animations so completion flyers don't
  // start until the cards have fully settled in their target positions.
  // Exclude cards that will end up in the run slot (their move animation is
  // skipped by playPendingAnimations because they're not in boardEl).
  const completedRunCardIds = new Set(
    findAddedCompletedRuns(prevState, nextState).map(({ card }) => card.id)
  );
  const moveTailMs = moveAnimations
    .filter((item) => !completedRunCardIds.has(item.cardId))
    .reduce((maxMs, item) => {
      const endMs = (item.delayMs || 0) + (item.durationMs || 0);
      return Math.max(maxMs, endMs);
    }, 0);
  // Small buffer after move settles before flyers begin.
  const completionBaseDelayMs = moveTailMs > 0 ? moveTailMs + 60 : 60;

  const addedCompletedRuns = findAddedCompletedRuns(prevState, nextState);
  addedCompletedRuns.forEach(({ card, slotIndex }, index) => {
    const fromRect = getCompletionSourceRect(
      move,
      prevState,
      card,
      beforeCardRects.get(card.id)
    );
    if (fromRect) {
      completionAnimations.push({
        card,
        slotIndex,
        fromRect,
        delayMs: Math.max(0, Math.round((completionBaseDelayMs + index * 160) * scale)),
        durationMs: Math.max(8, Math.round(COMPLETION_MOVE_DURATION_MS * scale))
      });
    }
  });

  if (moveAnimations.length === 0 && completionAnimations.length === 0) {
    return null;
  }

  return {
    moveAnimations,
    completionAnimations
  };
}

// Build a simple, generic animation plan by diffing card positions between
// two states. Used for undo/redo so UI changes animate smoothly instead of
// snapping, which reduces perceived flicker.
function buildDiffAnimationPlan(prevState, nextState, beforeCardRects) {
  if (isReducedMotionPreferred()) return null;
  if (!prevState || !nextState || !beforeCardRects) return null;

  const scale = getAnimationScale();
  const moveAnimations = [];
  const completionAnimations = [];

  const prevMap = new Map();
  prevState.columns.forEach((col, colIndex) => {
    (col.down || []).forEach((card) => prevMap.set(card.id, { column: colIndex }));
    (col.up || []).forEach((card) => prevMap.set(card.id, { column: colIndex }));
  });

  const nextMap = new Map();
  nextState.columns.forEach((col, colIndex) => {
    (col.down || []).forEach((card) => nextMap.set(card.id, { column: colIndex }));
    (col.up || []).forEach((card) => nextMap.set(card.id, { column: colIndex }));
  });

  let delayIndex = 0;
  nextMap.forEach((nextPos, cardId) => {
    const prevPos = prevMap.get(cardId);
    if (!prevPos) return;
    if (prevPos.column !== nextPos.column) {
      const fromRect = beforeCardRects.get(cardId);
      if (fromRect) {
        moveAnimations.push({ cardId, fromRect, delayMs: Math.max(0, Math.round(delayIndex * 16 * scale)), durationMs: Math.max(8, Math.round(260 * scale)) });
        delayIndex += 1;
      }
    }
  });

  if (moveAnimations.length === 0 && completionAnimations.length === 0) return null;
  return { moveAnimations, completionAnimations };
}

function animateElementFromRect(element, fromRect, options = {}) {
  if (!element || !fromRect) {
    return;
  }

  const scale = getAnimationScale();
  const delayMs = options.delayMs || 0;
  const durationMs = (typeof options.durationMs === 'number') ? options.durationMs : Math.max(8, Math.round(260 * scale));
  const easing = options.easing || "cubic-bezier(0.2, 0.75, 0.2, 1)";
  const toRect = options.toRect || element.getBoundingClientRect();
  const dx = fromRect.left - toRect.left;
  const dy = fromRect.top - toRect.top;
  const sx = fromRect.width > 0 ? fromRect.width / Math.max(toRect.width, 1) : 1;
  const sy = fromRect.height > 0 ? fromRect.height / Math.max(toRect.height, 1) : 1;

  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) {
    return;
  }

  element.classList.add("motion-animating");
  if (options.className) {
    element.classList.add(options.className);
  }
  element.style.transition = "none";
  element.style.transformOrigin = "top left";
  element.style.willChange = "transform, opacity";
  element.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;

  window.requestAnimationFrame(() => {
    element.style.transition = `transform ${durationMs}ms ${easing} ${delayMs}ms, opacity ${durationMs}ms ease ${delayMs}ms`;
    element.style.transform = "translate(0, 0) scale(1, 1)";
  });

  window.setTimeout(() => {
    element.classList.remove("motion-animating");
    if (options.className) {
      element.classList.remove(options.className);
    }
    element.style.transition = "";
    element.style.transform = "";
    element.style.transformOrigin = "";
    element.style.willChange = "";
  }, durationMs + delayMs + 60);
}

function animateCompletionToSlot(completionAnimation) {
  const { card, slotIndex, fromRect, delayMs } = completionAnimation;
  const slotEl = completeRunSlotsEl.querySelector(`.run-slot[data-slot-index="${slotIndex}"]`);
  const targetCardEl = slotEl?.querySelector(`.run-slot-card[data-card-id="${card.id}"]`);
  if (!slotEl || !targetCardEl || !fromRect) {
    return;
  }

  targetCardEl.classList.add("run-slot-incoming");
  slotEl.classList.add("receiving-complete");
  // Temporarily hide run-slot back placeholders so the slot appears empty
  // until the animation completes and the flyers have landed.
  const runBackEls = Array.from(slotEl.querySelectorAll('.run-slot-back'));
  runBackEls.forEach((b) => { b.style.visibility = 'hidden'; });
  // Also hide the target run-slot preview itself to avoid a brief ace flash.
  const prevTargetVisibility = targetCardEl.style.visibility;
  targetCardEl.style.visibility = 'hidden';

  const toRect = targetCardEl.getBoundingClientRect();
  const timing = getCompletionTimingProfile();
  // Card overlap values come from current board sizing so the sequence adapts
  // to stack density and table scaling.
  const offsets = getVisibleCardOffsets();
  const sx = fromRect.width > 0 ? toRect.width / fromRect.width : 1;
  const sy = fromRect.height > 0 ? toRect.height / fromRect.height : 1;
  const aceTop = fromRect.top + ((COMPLETION_RUN_CARD_COUNT - 1) * offsets.up);
  const pileBaseTop = aceTop + offsets.down;

  function renderFlyerFace(flyer, animCard, isFaceDown) {
    flyer.dataset.face = isFaceDown ? "down" : "up";
    if (shouldUseDeferredArt(isFaceDown)) {
      flyer.classList.add("pending-art");
    } else {
      flyer.classList.remove("pending-art");
      flyer.innerHTML = cardSvgMarkup(animCard, isFaceDown);
    }
    applyCardArt(flyer, animCard, isFaceDown);
  }

  function scheduleFaceFlip(flyer, animCard, isFaceDown, startMs, flipDurationMs) {
    const halfMs = Math.max(8, Math.floor(flipDurationMs / 2));
    window.setTimeout(() => {
      const artEl = flyer.querySelector('.card-art');
      if (!artEl) {
        renderFlyerFace(flyer, animCard, isFaceDown);
        return;
      }
      artEl.style.transition = `transform ${halfMs}ms ease`;
      artEl.style.transformOrigin = 'center center';
      artEl.style.transform = 'scaleX(0.06)';
      window.setTimeout(() => {
        renderFlyerFace(flyer, animCard, isFaceDown);
        const updatedArtEl = flyer.querySelector('.card-art');
        if (!updatedArtEl) return;
        updatedArtEl.style.transformOrigin = 'center center';
        updatedArtEl.style.transform = 'scaleX(0.06)';
        updatedArtEl.style.transition = `transform ${halfMs}ms ease`;
        window.requestAnimationFrame(() => {
          updatedArtEl.style.transform = 'scaleX(1)';
        });
        window.setTimeout(() => {
          updatedArtEl.style.transition = '';
          updatedArtEl.style.transform = '';
          updatedArtEl.style.transformOrigin = '';
        }, halfMs + 20);
      }, halfMs);
    }, startMs);
  }

  // Mark that a completion animation is active so victory playback can be
  // gated until all such animations finish.
  activeCompletionAnimations += 1;

  for (let i = 0; i < COMPLETION_RUN_CARD_COUNT; i += 1) {
    // i=0 = King (rank 13, top of column), i=12 = Ace (rank 1, bottom of run)
    const rank = COMPLETION_RUN_CARD_COUNT - i;
    const animCard = {
      ...card,
      rank,
      id: `${card.id}-complete-anim-${rank}`
    };

    const flyer = document.createElement("div");
    flyer.className = "card completion-flyer completion-flyer-run";
    flyer.dataset.rank = String(rank);
    flyer.dataset.suit = animCard.suit;
    // Stage 1 starts with a full face-up K-A run visible on the destination column.
    renderFlyerFace(flyer, animCard, false);

    // Stage 1: each card is shown at its natural stack position.
    const cardLeft = fromRect.left;
    const cardTop = fromRect.top + i * offsets.up;
    // Stage 2: collapse into a single face-down pile below the ace location.
    const pileTop = pileBaseTop;

    flyer.style.position = "fixed";
    flyer.style.left = `${cardLeft}px`;
    flyer.style.top = `${cardTop}px`;
    flyer.style.width = `${fromRect.width}px`;
    flyer.style.height = `${fromRect.height}px`;
    flyer.style.zIndex = String(1200 + i);
    flyer.style.pointerEvents = "none";
    flyer.style.margin = "0";
    flyer.style.transformOrigin = "top left";
    flyer.style.willChange = "transform";
    flyer.style.transform = "translate(0, 0) scale(1, 1)";

    const toPileDx = 0;
    const toPileDy = pileTop - cardTop;
    // toRect can move during the multi-stage animation (layout changes,
    // run-slot preview updates). Compute final slot rect right when the
    // flyer begins the flight to the slot so the flyer arrives exactly
    // where the slot is at that moment.
    let toSlotDx = 0;
    let toSlotDy = 0;
    let finalScaleX = sx;
    let finalScaleY = sy;

    const descendStartMs = delayMs + timing.revealPauseMs + (i * timing.descendStaggerMs);
    const pileReadyMs = descendStartMs + timing.descendDurationMs;
    const toSlotStartMs = delayMs
      + timing.revealPauseMs
      + ((COMPLETION_RUN_CARD_COUNT - 1) * timing.descendStaggerMs)
      + timing.descendDurationMs
      + timing.flipDownDurationMs
      + timing.holdPileMs
      + (i * timing.toSlotStaggerMs);
    const endMs = toSlotStartMs + timing.toSlotDurationMs + timing.flipUpDurationMs + 60;

    document.body.appendChild(flyer);

    window.setTimeout(() => {
      window.requestAnimationFrame(() => {
        flyer.style.transition = `transform ${timing.descendDurationMs}ms cubic-bezier(0.14, 0.92, 0.18, 1)`;
        flyer.style.transform = `translate(${toPileDx}px, ${toPileDy}px) scale(1, 1)`;
      });
    }, descendStartMs);

    // Flip down one card at a time while cards settle into the pile.
    scheduleFaceFlip(
      flyer,
      animCard,
      true,
      pileReadyMs,
      timing.flipDownDurationMs
    );

    // Stage 3: fly pile cards to the run slot and flip them back face-up.
    window.setTimeout(() => {
      // Re-measure slot geometry just-in-time so small layout shifts won't
      // make the flyer land slightly offset and then correct.
      try {
        const finalRect = slotEl.getBoundingClientRect();
        finalScaleX = finalRect.width > 0 ? finalRect.width / fromRect.width : 1;
        finalScaleY = finalRect.height > 0 ? finalRect.height / fromRect.height : 1;
        toSlotDx = finalRect.left - cardLeft;
        toSlotDy = finalRect.top - cardTop;
      } catch (e) { void e; }

      window.requestAnimationFrame(() => {
        flyer.style.transition = `transform ${timing.toSlotDurationMs}ms cubic-bezier(0.16, 0.9, 0.24, 1)`;
        flyer.style.transform = `translate(${toSlotDx}px, ${toSlotDy}px) scale(${finalScaleX}, ${finalScaleY})`;
      });
    }, toSlotStartMs);

    scheduleFaceFlip(
      flyer,
      animCard,
      false,
      toSlotStartMs + Math.floor(timing.toSlotDurationMs * 0.55),
      timing.flipUpDurationMs
    );

    window.setTimeout(() => {
      flyer.remove();
    }, endMs);
  }

  const settleDelay = estimateCompletionAnimationTotalMs(delayMs);
  window.setTimeout(() => {
    targetCardEl.classList.remove("run-slot-incoming");
    slotEl.classList.remove("receiving-complete");
    // Restore run-slot back placeholders now that the completion animation
    // has finished and the final card is in place.
    runBackEls.forEach((b) => { b.style.visibility = ''; });
    // Reveal the target run-slot card preview again.
    try { targetCardEl.style.visibility = prevTargetVisibility || ''; } catch (e) { void e; }

    // This completion animation has finished. If there are no other active
    // completion animations, it's safe to play any deferred victory animation.
    try {
      activeCompletionAnimations = Math.max(0, activeCompletionAnimations - 1);
      if (activeCompletionAnimations === 0) {
        // If a deferred victory was requested earlier, ensure we convert the
        // info payload into the actual pending animation and then play it.
        if (!pendingVictoryReturnAnimation && pendingVictoryInfo) {
          pendingVictoryReturnAnimation = pendingVictoryInfo;
          pendingVictoryInfo = null;
        }
        // Cancel any scheduled fallback so we don't double-trigger.
        if (victoryReturnTimeoutId) {
          window.clearTimeout(victoryReturnTimeoutId);
          victoryReturnTimeoutId = null;
        }
        if (pendingVictoryReturnAnimation && !victoryAnimationRequested) {
          try { playVictoryReturnAnimation(); } catch (e) { void e; }
        }
      }
    } catch (e) { void e; }
  }, settleDelay);
}

// Single, unified victory celebration.
//
// Each completed run flows smoothly out of its finished pile (the run-slots at
// the top) and scatters loosely across the whole table, then rests where it
// lands. Flyers are intentionally NOT removed afterwards: the spread stays on
// the table until a new game is started (removeAllVictoryFlyers clears them).
function playCelebration(completedRunCards, options = {}) {
  if (!completedRunCards || completedRunCards.length === 0) return;
  const boardRect = boardEl.getBoundingClientRect();
  if (boardRect.width < 120 || boardRect.height < 120) return;

  const runCount = getAnimRunCount(options);
  const scale = getVictoryAnimationScale();
  const { cardWidth, cardHeight } = getCardDimensions();

  victoryReturnAnimationRunning = true;
  let latestEndMs = 0;

  // Keep resting cards comfortably inside the table.
  const padX = Math.max(8, Math.round(cardWidth * 0.3));
  const padY = Math.max(8, Math.round(cardHeight * 0.2));
  const spanX = Math.max(1, boardRect.width - cardWidth - padX * 2);
  const spanY = Math.max(1, boardRect.height - cardHeight - padY * 2);

  completedRunCards.forEach((card, slotIndex) => {
    const slotEl = completeRunSlotsEl.querySelector(`.run-slot[data-slot-index="${slotIndex}"]`);
    if (!slotEl) return;
    const slotRect = slotEl.getBoundingClientRect();
    const initialLeft = slotRect.left + (slotRect.width - cardWidth) / 2;
    const initialTop = slotRect.top + (slotRect.height - cardHeight) / 2;

    for (let i = 0; i < runCount; i += 1) {
      const rank = runCount - i; // King first, down to Ace
      const animCard = { ...card, rank, id: `${card.id}-celebrate-${rank}` };

      const flyer = document.createElement('div');
      flyer.className = 'card victory-celebrate-flyer';
      flyer.dataset.face = 'up';
      flyer.dataset.rank = String(animCard.rank);
      flyer.dataset.suit = animCard.suit;
      flyer.innerHTML = cardSvgMarkup(animCard, false);
      applyCardArt(flyer, animCard, false);

      flyer.style.position = 'fixed';
      flyer.style.left = `${initialLeft}px`;
      flyer.style.top = `${initialTop}px`;
      flyer.style.width = `${cardWidth}px`;
      flyer.style.height = `${cardHeight}px`;
      flyer.style.zIndex = String(1000 + slotIndex * runCount + i);
      flyer.style.pointerEvents = 'none';
      flyer.style.margin = '0';
      flyer.style.transformOrigin = 'center center';
      flyer.style.willChange = 'transform';
      flyer.style.transform = 'translate(0px, 0px) rotate(0deg)';

      // Loose scattered resting position anywhere on the table.
      const restLeft = boardRect.left + padX + Math.random() * spanX;
      const restTop = boardRect.top + padY + Math.random() * spanY;
      const dx = restLeft - initialLeft;
      const dy = restTop - initialTop;
      const rot = Math.round(Math.random() * 50 - 25);

      // Stream the cards out smoothly: stagger by pile then by card so the
      // spread builds as a continuous flow rather than a single jump.
      const delayMs = Math.max(0, Math.round((slotIndex * 50 + i * 28) * scale));
      const durationMs = Math.max(8, Math.round(720 * scale));

      document.body.appendChild(flyer);
      void flyer.offsetHeight; // commit initial position before transitioning

      window.requestAnimationFrame(() => {
        flyer.style.transition = `transform ${durationMs}ms cubic-bezier(0.18, 0.85, 0.24, 1) ${delayMs}ms`;
        flyer.style.transform = `translate(${dx}px, ${dy}px) rotate(${rot}deg)`;
      });

      const endMs = delayMs + durationMs;
      window.setTimeout(() => {
        if (options.dev) {
          flyer.remove();
        } else {
          // Settle: drop the transition so the card simply rests in place.
          flyer.style.transition = 'none';
          flyer.style.willChange = '';
        }
      }, endMs + Math.max(8, Math.round(80 * scale)));

      latestEndMs = Math.max(latestEndMs, endMs);
    }
  });

  window.setTimeout(() => {
    // Hide the run-slot previews so they don't show behind the resting spread.
    if (!options.dev && completeRunSlotsEl) {
      completeRunSlotsEl.style.visibility = 'hidden';
    }
    victoryReturnAnimationRunning = false;
  }, latestEndMs + Math.max(40, Math.round(220 * scale)));
}

function generateDevCompletedRunCards(count = 8) {
  // Create `count` sample cards (one per slot) cycling suits. Each card contains an id, suit and rank.
  const suits = ['S', 'H', 'C', 'D'];
  const cards = [];
  const n = Math.max(1, Math.min(8, Math.floor(count)));
  for (let i = 0; i < n; i += 1) {
    const suit = suits[i % suits.length];
    cards.push({ id: `dev-run-${i}-${suit}`, suit, rank: 1 });
  }
  return cards;
}

function playVictoryReturnAnimation() {
  debugLog('[debug] playVictoryReturnAnimation invoked', { pending: !!pendingVictoryReturnAnimation, running: victoryReturnAnimationRunning, reduced: isReducedMotionPreferred() });
  // If completion animations are still active, defer playback until they finish.
  if (activeCompletionAnimations > 0) {
    debugLog('[debug] playVictoryReturnAnimation blocked; activeCompletionAnimations=', activeCompletionAnimations);
    return;
  }
  if (!pendingVictoryReturnAnimation || victoryReturnAnimationRunning || isReducedMotionPreferred()) {
    return;
  }

  const completedRunCards = pendingVictoryReturnAnimation.completedRunCards || [];
  debugLog('[debug] pendingVictoryReturnAnimation.completedRunCards.length', (completedRunCards && completedRunCards.length) || 0, completedRunCards && completedRunCards.slice ? completedRunCards.slice(0,4) : completedRunCards);
  const opts = (pendingVictoryReturnAnimation && pendingVictoryReturnAnimation.options)
    ? pendingVictoryReturnAnimation.options
    : { runCardCount: COMPLETION_RUN_CARD_COUNT };
  if (completedRunCards.length === 0) return;
  // Consume the pending animation request now that we have confirmed there
  // are cards to animate. Leaving the pending object intact on early
  // returns previously caused the request to be discarded by other
  // callers that invoked this function before the animation ran.
  // Clear any scheduled fallback timeout (we are starting playback now)
  if (victoryReturnTimeoutId) {
    window.clearTimeout(victoryReturnTimeoutId);
    victoryReturnTimeoutId = null;
  }
  pendingVictoryReturnAnimation = null;
  pendingVictoryInfo = null;
  victoryAnimationRequested = true;
  playVictoryBurst();
  playCelebration(completedRunCards, opts);
}

function playPendingAnimations() {
  const plan = pendingAnimationPlan;
  pendingAnimationPlan = null;
  const rootDataset = (document && document.documentElement && document.documentElement.dataset) || {};
  // If user explicitly disabled victory animations, skip all card flyers
  // (move/completion animations and victory flyers), but keep the
  // ambient "celebrate" lights (handled by CSS).
  if (rootDataset.victoryAnimation === 'off') {
    try { unfreezeRunSlots(); } catch (e) { void e; }
    try { document.body.classList.remove('history-transition'); } catch (e) { void e; }
    try { optimizeCardSizing(); render(); } catch (e) { void e; }
    pendingVictoryReturnAnimation = null;
    pendingVictoryInfo = null;
    victoryReturnAnimationRunning = false;
    victoryAnimationRequested = false;
    activeCompletionAnimations = 0;
    return;
  }

  // If there's no plan or user prefers reduced motion, run the victory
  // return animation immediately (the original behavior).
  if (!plan || isReducedMotionPreferred()) {
    // If we have a pending victory animation but no move/completion plan
    // (common when the final run stack wasn't animatable), delay the
    // victory playback slightly so the final DOM updates (run-slot
    // placement) can finish. Use a single scheduled timeout to avoid
    // repeated scheduling on every RAF.
    if ((pendingVictoryReturnAnimation || pendingVictoryInfo) && !isReducedMotionPreferred()) {
      if (!victoryReturnTimeoutId) {
        victoryReturnTimeoutId = window.setTimeout(() => {
          victoryReturnTimeoutId = null;
          // If we have deferred info, create the actual pending animation now
          if (!pendingVictoryReturnAnimation && pendingVictoryInfo) {
            pendingVictoryReturnAnimation = pendingVictoryInfo;
            pendingVictoryInfo = null;
          }
          playVictoryReturnAnimation();
        }, 160);
      }
    } else {
      // If we had deferred info, convert it now so playback uses the data
      if (!pendingVictoryReturnAnimation && pendingVictoryInfo) {
        pendingVictoryReturnAnimation = pendingVictoryInfo;
        pendingVictoryInfo = null;
      }
      playVictoryReturnAnimation();
    }
    return;
  }

  // Read all destination geometry up front, before any style writes, so the
  // loop doesn't force a synchronous layout on every iteration (each write
  // below would otherwise invalidate the next iteration's read).
  const moveTargets = plan.moveAnimations
    .map((item) => {
      const cardEl = boardEl.querySelector(`.card[data-card-id="${item.cardId}"]`);
      return cardEl ? { item, cardEl, toRect: cardEl.getBoundingClientRect() } : null;
    })
    .filter(Boolean);
  moveTargets.forEach(({ item, cardEl, toRect }) => {
    animateElementFromRect(cardEl, item.fromRect, {
      delayMs: item.delayMs,
      durationMs: item.durationMs,
      className: item.className,
      toRect
    });
  });

  plan.completionAnimations.forEach((item) => {
    animateCompletionToSlot(item);
  });

  const completionTailMs = plan.completionAnimations.reduce((maxMs, item) => {
    const endMs = estimateCompletionAnimationTotalMs(item.delayMs || 0);
    return Math.max(maxMs, endMs);
  }, 0);

  // Schedule clearing the temporary history-transition marker after the
  // longest animation in the plan finishes so sizing/layout can resume.
  const moveTailMs = plan.moveAnimations.reduce((maxMs, item) => {
    const endMs = (item.delayMs || 0) + (item.durationMs || 0);
    return Math.max(maxMs, endMs);
  }, 0);
  const maxTail = Math.max(moveTailMs, completionTailMs);
  if (maxTail > 0) {
    const buffer = 120; // small buffer to ensure animations settle
    if (historyTransitionTimeout) {
      window.clearTimeout(historyTransitionTimeout);
      historyTransitionTimeout = null;
    }
    historyTransitionTimeout = window.setTimeout(() => {
      try { unfreezeRunSlots(); } catch (e) { void e; }
      const wasSuppressingSizing = document.body && document.body.classList.contains('history-transition');
      try { document.body.classList.remove('history-transition'); } catch (e) { void e; }
      historyTransitionTimeout = null;
      // optimizeCardSizing() no-ops while 'history-transition' is set, so a
      // resize pass here is only needed when that marker actually suppressed
      // one (undo/redo) — a plain move never sets it, and render() already
      // ran with up-to-date sizing at the start of this animation.
      if (wasSuppressingSizing) {
        try { optimizeCardSizing(); render(); } catch (e) { void e; }
      }
    }, maxTail + buffer);
  }

  // If a victory was requested earlier but deferred into `pendingVictoryInfo`,
  // convert it now so the scheduled playback uses the captured info.
  if (!pendingVictoryReturnAnimation && pendingVictoryInfo) {
    pendingVictoryReturnAnimation = pendingVictoryInfo;
    pendingVictoryInfo = null;
  }

  if (pendingVictoryReturnAnimation) {
    // Ensure the victory return animation only starts after all move and
    // completion animations plus the history transition buffer have finished.
    // Prefer the precise maxTail-based timing when available (it includes
    // move + completion durations). Fall back to the completionTailMs when
    // maxTail was zero.
    const extraBuffer = 160; // additional breathing room before victory play
    const victoryDelay = (maxTail > 0 ? (maxTail + 120) : completionTailMs) + extraBuffer;
    window.setTimeout(playVictoryReturnAnimation, victoryDelay);
  }
}

function createCompletedRunPreview(card) {
  const stackEl = document.createElement("div");
  stackEl.className = "run-slot-stack";

  const { cardWidth } = getCardDimensions();
  const horizontalOffset = Math.round(cardWidth * 0.07);

  for (let i = 0; i < 2; i += 1) {
    const backEl = document.createElement("div");
    backEl.className = "run-slot-back";
    backEl.style.left = `${i * horizontalOffset}px`;
    backEl.style.top = `0px`;
    // Render matching back art (use external back asset when configured)
    const dummyBack = { id: `run-back-${card.id}-${i}` };
    // Use inline SVG markup for run-slot preview to avoid flashing while
    // external assets load. This keeps the preview visually stable.
    backEl.innerHTML = cardSvgMarkup(dummyBack, true);
    stackEl.appendChild(backEl);
  }

  const aceEl = document.createElement("div");
  aceEl.className = "card run-slot-card";
  aceEl.dataset.face = "up";
  aceEl.dataset.cardId = card.id;
  aceEl.dataset.rank = String(card.rank);
  aceEl.dataset.suit = card.suit;
  aceEl.dataset.label = cardFullLabel(card);
  // Render the preview using the same art pipeline as board cards. When an
  // external asset set is configured we prefer to load that art (and mark
  // the node as pending) so the run-slot preview matches the table cards.
  if (shouldUseDeferredArt(false)) {
    aceEl.classList.add('pending-art');
  } else {
    aceEl.innerHTML = cardSvgMarkup(card, false);
  }
  // applyCardArt will append or replace the .card-art node as appropriate,
  // and will fall back to inline SVG markup on error.
  applyCardArt(aceEl, card, false);
  stackEl.appendChild(aceEl);

  return stackEl;
}

function defaultModeStats() {
  return {
    completedGames: 0,
    wins: 0,
    losses: 0,
    totalPoints: 0,
    totalMoves: 0,
    totalElapsedMs: 0,
    currentWinStreak: 0,
    currentLossStreak: 0,
    bestWinStreak: 0,
    bestLossStreak: 0,
    highScores: {
      bestPoints: [],
      fastestTime: [],
      leastMoves: []
    }
  };
}

function getModeStats(mode) {
  const modeStats = progressionState.byMode[mode] || defaultModeStats();
  return {
    ...defaultModeStats(),
    ...modeStats,
    highScores: {
      bestPoints: Array.isArray(modeStats.highScores?.bestPoints) ? modeStats.highScores.bestPoints : [],
      fastestTime: Array.isArray(modeStats.highScores?.fastestTime) ? modeStats.highScores.fastestTime : [],
      leastMoves: Array.isArray(modeStats.highScores?.leastMoves) ? modeStats.highScores.leastMoves : []
    }
  };
}

function formatModeLabel(mode) {
  return `${mode} Suit${mode === 1 ? "" : "s"}`;
}

function formatPercent(value) {
  return `${Math.round(value * 100)}%`;
}

function formatDateTime(timestamp) {
  return new Date(timestamp).toLocaleString();
}

function formatScoreList(entries, formatter, options: any = {}) {
  const showMode = options.showMode === true;
  const tooltip = typeof options.tooltip === "function" ? options.tooltip : null;
  if (!entries.length) {
    return '<li><span class="stats-empty">No completed games yet.</span></li>';
  }

  return entries
    .slice(0, 10)
    .map((entry) => {
      const modePart = showMode && Number.isFinite(Number(entry.mode))
        ? ` | ${escapeHtml(formatModeLabel(Number(entry.mode)))}`
        : "";
      const seedPart = entry.seed ? ` | Seed ${escapeHtml(entry.seed)}` : "";
      const timePart = entry.timestamp ? ` | ${escapeHtml(formatDateTime(entry.timestamp))}` : "";
      const tooltipText = tooltip ? tooltip(entry) : "";
      const titleAttr = tooltipText ? ` title="${escapeHtml(tooltipText)}"` : "";
      return `<li${titleAttr}>${escapeHtml(formatter(entry))}${modePart}${seedPart}${timePart}</li>`;
    })
    .join("");
}

function buildOverallStats() {
  const byMode = [1, 2, 4].map((mode) => ({ mode, stats: getModeStats(mode) }));
  const overall = defaultModeStats();

  for (const entry of byMode) {
    const modeStats = entry.stats;
    overall.completedGames += modeStats.completedGames;
    overall.wins += modeStats.wins;
    overall.losses += modeStats.losses;
    overall.totalPoints += modeStats.totalPoints;
    overall.totalMoves += modeStats.totalMoves;
    overall.totalElapsedMs += modeStats.totalElapsedMs;
    overall.bestWinStreak = Math.max(overall.bestWinStreak, modeStats.bestWinStreak || 0);
    overall.bestLossStreak = Math.max(overall.bestLossStreak, modeStats.bestLossStreak || 0);
  }

  // The current win/loss streak is mode-specific by definition (winning at
  // 1-suit doesn't affect a 4-suit loss streak), so "Overall" can't take the
  // max of both without showing a nonzero win AND loss streak at once. Show
  // whichever mode was actually played most recently instead.
  const lastGame = progressionState.lastGame;
  if (lastGame && byMode.some((entry) => entry.mode === lastGame.mode)) {
    const lastModeStats = byMode.find((entry) => entry.mode === lastGame.mode).stats;
    overall.currentWinStreak = lastModeStats.currentWinStreak || 0;
    overall.currentLossStreak = lastModeStats.currentLossStreak || 0;
  }

  const mergeAndRank = (key, comparator) => {
    const merged = [];
    for (const entry of byMode) {
      const list = entry.stats.highScores[key] || [];
      for (const item of list) {
        merged.push({ ...item, mode: entry.mode });
      }
    }
    return merged.sort(comparator).slice(0, 10);
  };

  overall.highScores.bestPoints = mergeAndRank("bestPoints", (a, b) => b.points - a.points);
  overall.highScores.fastestTime = mergeAndRank("fastestTime", (a, b) => a.elapsedMs - b.elapsedMs);
  overall.highScores.leastMoves = mergeAndRank("leastMoves", (a, b) => a.moves - b.moves);

  return overall;
}

const LAST_GAME_RANK_LABELS = [
  { key: "fastestTime", label: "Fastest games" },
  { key: "leastMoves", label: "Fewest moves" },
  { key: "bestPoints", label: "Highest scores" }
];

// `positions` is the rank map recordGameResult stores on a won lastGame (null for losses).
function formatLastGamePositions(positions, mode) {
  if (!positions) return [];
  return LAST_GAME_RANK_LABELS.flatMap(({ key, label }) => {
    const rank = positions[key];
    if (!rank) return [];
    const suffix = rank === 1 ? "st" : rank === 2 ? "nd" : rank === 3 ? "rd" : "th";
    return [`${rank}${suffix} in ${label} (${formatModeLabel(mode)})`];
  });
}

// Every achievement with its stats-dialog label, in display order.
function achievementList(achievements) {
  return [
    { key: "wins10", unlocked: !!achievements.wins10, label: "Win 10 total games" },
    { key: "wins100", unlocked: !!achievements.wins100, label: "Win 100 total games" },
    { key: "elite95After20", unlocked: !!achievements.elite95After20, label: "Stay above 95% wins after 20 games" },
    { key: "winStreak5", unlocked: !!achievements.winStreak5, label: "Win 5 games in a row" },
    { key: "winStreak10", unlocked: !!achievements.winStreak10, label: "Win 10 games in a row" },
    { key: "speedster", unlocked: !!achievements.speedster, label: "Win a game in under 3 minutes" },
    { key: "efficient", unlocked: !!achievements.efficient, label: "Win a game in 100 moves or fewer" },
    ...[1, 2, 4].flatMap((mode) => [
      { key: `speed${mode}`, unlocked: !!achievements[`speed${mode}`], label: `Win a ${mode}-suit game in under ${SUIT_TARGETS[mode].timeMs / 60000} minutes` },
      { key: `moves${mode}`, unlocked: !!achievements[`moves${mode}`], label: `Win a ${mode}-suit game in ${SUIT_TARGETS[mode].moves} moves or fewer` }
    ]),
    { key: "allRounder", unlocked: !!achievements.allRounder, label: "Win at least one game in every mode (1, 2 and 4 suits)" },
    { key: "dedicated", unlocked: !!achievements.dedicated, label: "Complete 50 games" },
    { key: "noHintHero", unlocked: !!achievements.noHintHero, label: "Win a game without using a hint" },
    { key: "comeback", unlocked: !!achievements.comeback, label: "Win a game right after losing 3 in a row" }
  ];
}

function renderStatisticsDialog() {
  if (!statsDialogBodyEl) {
    return;
  }

  const activeTab = statsDialogActiveTab || "overall";
  const cacheKey = `${activeTab}:${progressionRevision}`;
  if (statsDialogRenderKey === cacheKey) {
    return;
  }
  const isOverallTab = activeTab === "overall";
  const activeMode = isOverallTab ? Number(modeSelectEl.value || state?.mode || 1) : Number(activeTab);
  const currentStats = isOverallTab ? buildOverallStats() : getModeStats(activeMode);
  const headerLabel = isOverallTab ? "Overall" : formatModeLabel(activeMode);
  const winRate = currentStats.completedGames === 0 ? "-" : formatPercent(currentStats.wins / currentStats.completedGames);
  const pointsValue = isOverallTab
    ? currentStats.totalPoints.toLocaleString()
    : (currentStats.completedGames === 0 ? "-" : Math.round(currentStats.totalPoints / currentStats.completedGames).toLocaleString());
  const pointsLabel = isOverallTab ? "Total Points" : "Average Score";
  const pointsSubtext = isOverallTab ? "Across all completed games" : "Across completed games";
  const movesValue = isOverallTab
    ? currentStats.totalMoves.toLocaleString()
    : (currentStats.completedGames === 0 ? "-" : Math.round(currentStats.totalMoves / currentStats.completedGames).toLocaleString());
  const movesLabel = isOverallTab ? "Total Moves" : "Average Moves";
  const movesSubtext = isOverallTab ? "Across all completed games" : "Average time";
  const averageTime = currentStats.completedGames === 0
    ? "-"
    : formatElapsed(currentStats.totalElapsedMs / currentStats.completedGames);
  const modeRows = [1, 2, 4]
    .map((mode) => {
      const modeStats = getModeStats(mode);
      const modeWinRate = modeStats.completedGames === 0
        ? "-"
        : formatPercent(modeStats.wins / modeStats.completedGames);
      const streakText = modeStats.currentWinStreak > 0
        ? `${modeStats.currentWinStreak}W`
        : (modeStats.currentLossStreak > 0 ? `${modeStats.currentLossStreak}L` : "-");
      const streakClass = modeStats.currentWinStreak > 0
        ? " stats-streak-win"
        : (modeStats.currentLossStreak > 0 ? " stats-streak-loss" : "");
      return `
        <tr>
          <td>${escapeHtml(formatModeLabel(mode))}</td>
          <td>${modeStats.completedGames}</td>
          <td>${modeStats.wins}</td>
          <td>${modeStats.losses}</td>
          <td>${escapeHtml(modeWinRate)}</td>
          <td class="${streakClass.trim()}">${escapeHtml(streakText)}</td>
        </tr>
      `;
    })
    .join("");
  const tabButtons = [
    { id: "overall", label: "Overall" },
    { id: "1", label: "1 Suit" },
    { id: "2", label: "2 Suits" },
    { id: "4", label: "4 Suits" }
  ].map((tab) => {
    const activeClass = tab.id === activeTab ? " is-active" : "";
    return `<button type="button" class="stats-tab${activeClass}" data-stats-tab="${tab.id}">${escapeHtml(tab.label)}</button>`;
  }).join("");
  const achievements = achievementList(progressionState.achievements);

  const lastGame = progressionState.lastGame;
  const lastGameSection = isOverallTab && lastGame
    ? `
    <section class="stats-section">
      <h3>Last Game</h3>
      <div class="stats-last-game ${lastGame.won ? "is-win" : "is-loss"}">
        <span class="stats-last-game-badge">${lastGame.won ? "WIN" : "LOSS"}</span>
        <span>${escapeHtml(formatModeLabel(lastGame.mode))}</span>
        <span>${lastGame.points} points</span>
        <span>${lastGame.moves} moves</span>
        <span>${escapeHtml(formatElapsed(lastGame.elapsedMs))}</span>
        ${lastGame.timestamp ? `<span>${escapeHtml(formatDateTime(lastGame.timestamp))}</span>` : ""}
        ${formatLastGamePositions(lastGame.positions, lastGame.mode).map((position) => `<span>${escapeHtml(position)}</span>`).join("")}
      </div>
    </section>
  `
    : "";

  statsDialogBodyEl.innerHTML = `
    <section class="stats-tabs" role="tablist" aria-label="Statistics tabs">
      ${tabButtons}
    </section>

    ${lastGameSection}

    <section class="stats-section">
      <div class="stats-grid">
        <div class="stats-card">
          <h3>${escapeHtml(headerLabel)}</h3>
          <p>${currentStats.completedGames}</p>
          <span>Completed games</span>
        </div>
        <div class="stats-card">
          <h3>Wins</h3>
          <p>${currentStats.wins}</p>
          <span>${winRate} win rate</span>
        </div>
        <div class="stats-card">
          <h3>${escapeHtml(pointsLabel)}</h3>
          <p>${pointsValue}</p>
          <span>${escapeHtml(pointsSubtext)}</span>
        </div>
        <div class="stats-card">
          <h3>${escapeHtml(movesLabel)}</h3>
          <p>${movesValue}</p>
          <span>${isOverallTab ? `${escapeHtml(movesSubtext)}` : `Average time ${averageTime}`}</span>
        </div>
        <div class="stats-card">
          <h3>Win Streak</h3>
          <p>${currentStats.currentWinStreak ?? 0}</p>
          <span>Best: ${currentStats.bestWinStreak ?? 0}</span>
        </div>
        <div class="stats-card">
          <h3>Loss Streak</h3>
          <p>${currentStats.currentLossStreak ?? 0}</p>
          <span>Most in a row: ${currentStats.bestLossStreak ?? 0}</span>
        </div>
      </div>
    </section>

    <section class="stats-section">
      <h3>High Scores</h3>
      <div class="score-lists">
        <section class="score-list">
          <h4>Best Points</h4>
          <ol>${formatScoreList(currentStats.highScores.bestPoints, (entry) => `${entry.points} points`, {
            showMode: isOverallTab,
            tooltip: (entry) => (Number.isFinite(entry.elapsedMs) && Number.isFinite(entry.moves))
              ? `Time: ${formatElapsed(entry.elapsedMs)} · Moves: ${entry.moves}`
              : ""
          })}</ol>
        </section>
        <section class="score-list">
          <h4>Fastest Wins</h4>
          <ol>${formatScoreList(currentStats.highScores.fastestTime, (entry) => formatElapsed(entry.elapsedMs), { showMode: isOverallTab })}</ol>
        </section>
        <section class="score-list">
          <h4>Least Moves</h4>
          <ol>${formatScoreList(currentStats.highScores.leastMoves, (entry) => `${entry.moves} moves`, { showMode: isOverallTab })}</ol>
        </section>
      </div>
    </section>

    <section class="stats-section" ${isOverallTab ? "" : "hidden"}>
      <h3>All Modes</h3>
      <table class="stats-mode-summary">
        <thead>
          <tr>
            <th>Mode</th>
            <th>Games</th>
            <th>Wins</th>
            <th>Losses</th>
            <th>Win Rate</th>
            <th>Streak</th>
          </tr>
        </thead>
        <tbody>${modeRows}</tbody>
      </table>
    </section>

    <section class="stats-section">
      <h3>Achievements</h3>
      <ul class="achievements-list">
        ${achievements.map((achievement) => `<li class="${achievement.unlocked ? "is-unlocked" : ""}">${achievement.unlocked ? "Unlocked" : "Locked"}: ${escapeHtml(achievement.label)}</li>`).join("")}
      </ul>
    </section>
  `;
  statsDialogRenderKey = cacheKey;
}

async function startNewGame(seedInput, options?: { isRestart?: boolean }) {
  cancelAutoFinish();
  // Ignore re-entrant calls (e.g. double-pressing "New Game") while a new
  // game is already being prepared; the awaits below can take a while.
  if (newGameInFlight) {
    return;
  }
  newGameInFlight = true;
  setNewGameBusy(true);
  try {
    await startNewGameNow(seedInput, options);
  } catch (err) {
    // Don't leave "Finding a winnable deal…" showing over the old board.
    setStatusDetail('');
    throw err;
  } finally {
    newGameInFlight = false;
    setNewGameBusy(false);
  }
}

// Shows that a new game is being prepared (a winnable-seed search can take
// several seconds). Further New Game presses are ignored by the in-flight
// guard; aria-disabled (not `disabled`) keeps keyboard focus on the button.
// The suit select is disabled so its value can't change under the pending deal.
function setNewGameBusy(busy: boolean) {
  if (newGameButtonEl) {
    newGameButtonEl.setAttribute('aria-disabled', String(busy));
    newGameButtonEl.setAttribute('aria-busy', String(busy));
    newGameButtonEl.classList.toggle('is-busy', busy);
  }
  if (modeSelectEl) modeSelectEl.disabled = busy;
  document.body.classList.toggle('new-game-busy', busy);
}

async function startNewGameNow(seedInput, options?: { isRestart?: boolean }) {
  // seedInput may be a plain seed string, a {seed, analysis} pool entry, a
  // Promise of either, or a function returning one. Callers pass
  // getSeedForNewGame itself so a pooled seed is only taken once the new game
  // actually starts (not when a press is ignored or the confirm is cancelled).
  // Read the mode before awaiting, matching the mode getSeedForNewGame uses.
  const mode = Number(modeSelectEl.value);
  const resolvedInput = await (typeof seedInput === 'function' ? seedInput() : seedInput);
  const seed = (resolvedInput && typeof resolvedInput === 'object') ? resolvedInput.seed : resolvedInput;
  let presetAnalysis = (resolvedInput && typeof resolvedInput === 'object') ? (resolvedInput.analysis || null) : null;

  const isRestart = !!(options && options.isRestart);

  // Winnable analysis: use the seed pool's precomputed result when supplied,
  // otherwise fall back to an on-demand analysis (or a live search in
  // guarantee mode) so the seed still ends up with a difficulty estimate.
  // A restart replays the given seed, so it never runs the guarantee search.
  let resolvedSeed = seed;
  let winnabilityResult = presetAnalysis;
  if (!winnabilityResult && isRestart && state && seed === activeSeed && mode === state.mode) {
    winnabilityResult = currentWinnabilityAnalysis;
  }

  if (!winnabilityResult) {
    if (winnableGuaranteeMode && !isRestart) {
      // Need a seed the rollout-based estimate doesn't reject. The background
      // pool had none ready, so this live search can take a while.
      setStatusDetail('Finding a winnable deal…');
      if (window.spiderEngine && window.spiderEngine.findWinnableSeedAsync) {
        const found = await window.spiderEngine.findWinnableSeedAsync(mode, 25);
        if (found) {
          resolvedSeed = found.seed;
          winnabilityResult = found.analysis;
        }
      } else if (window.spiderEngine && window.spiderEngine.findWinnableSeed) {
        const found = window.spiderEngine.findWinnableSeed(mode, randomSeed, 25);
        resolvedSeed = found.seed;
        winnabilityResult = found.analysis;
      }
    } else if (window.spiderEngine) {
      if (window.spiderEngine.analyzeWinnabilityAsync) {
        try {
          winnabilityResult = await window.spiderEngine.analyzeWinnabilityAsync(mode, resolvedSeed);
        } catch (err) {
          console.warn('analyzeWinnabilityAsync failed:', err);
          winnabilityResult = null;
        }
      } else if (window.spiderEngine.analyzeWinnability) {
        winnabilityResult = window.spiderEngine.analyzeWinnability(mode, resolvedSeed);
      }
    }
  }

  // All awaits above are done. Now, synchronously (no await before the new
  // state is swapped in below): if the game that was in progress before we
  // started preparing this one is still in progress — i.e. it wasn't won or
  // lost while we were waiting on the seed search/analysis above — count
  // abandoning it as a loss. Restarting the same deal never does; the seed and
  // mode checks are a safeguard so anything else is treated as a new game.
  const sameDeal = isRestart && !!state && resolvedSeed === activeSeed && mode === state.mode;
  if (state && willAbandonRecordLoss(sameDeal)) {
    if (window.spiderProgression && window.spiderProgression.recordGameResult) {
      progressionState = window.spiderProgression.recordGameResult(progressionState, {
        mode: state.mode,
        won: false,
        points: state.score,
        moves: state.moves,
        elapsedMs: elapsedMs(),
        seed: activeSeed,
        hintsUsed: hintCount,
        timestamp: Date.now()
      });
      persistProgression();
    }
    completionRecorded = true;
  }

  // A restart replays the same deal: keep its "played" and "loss recorded"
  // marks so New Game after a restart still counts the abandon, at most once.
  // The loss-revert snapshot is carried so winning the replay still overturns
  // the loss, but it no longer offers the free restart: that is only for
  // undoing out of the dead end itself, not for a replay from the start.
  const carried = dealFlagsAfterRestart({
    sameDeal,
    status: state && state.status,
    moves: state ? state.moves : 0,
    playedBeforeRestart: dealPlayedBeforeRestart,
    lossRecordedForDeal
  });

  activeSeed = resolvedSeed;
  // Remember the analysis for the currently active seed so UI (help) can display it.
  currentWinnabilityAnalysis = winnabilityResult || null;
  state = ensureStateShape(window.spiderEngine.createInitialState({ mode, seed: activeSeed }));
  clearTransientUiState();
  historyPast = [];
  historyFuture = [];
  lastLossRevertState = (sameDeal && lastLossRevertState)
    ? { ...lastLossRevertState, allowFreeRestart: false }
    : null;
  hintCount = 0;
  elapsedBaseMs = 0;
  elapsedStartedAtMs = Date.now();
  timerPaused = false;
  lastRenderedElapsedSecond = -1;
  completionRecorded = false;
  lossRecordedForDeal = carried.lossRecordedForDeal;
  dealPlayedBeforeRestart = carried.playedBeforeRestart;
  // Clear any previous victory flyers so a fresh board is shown for the new game.
  removeAllVictoryFlyers();
  pendingVictoryReturnAnimation = null;
  pendingVictoryInfo = null;
  victoryReturnAnimationRunning = false;
  victoryAnimationRequested = false;
  activeCompletionAnimations = 0;
  // Reset run slot visibility in case it was hidden by victory animation
  if (completeRunSlotsEl) {
    completeRunSlotsEl.style.visibility = '';
  }
  // Invalidate card node cache so new-game cards get fresh elements.
  invalidateCardCache();
  boardColumnEls = null;

  // Show a difficulty estimate in the detail bar. This is a calibrated
  // estimate, not a winnability proof, so the copy stays neutral \u2014 harder
  // deals are flagged as "challenging", never as "unwinnable".
  if (winnabilityResult && winnabilityResult.difficulty && mode !== 1) {
    const hard = winnabilityResult.difficulty === 'hard' || winnabilityResult.difficulty === 'very_hard';
    setStatusDetail(hard ? '\u2139\ufe0f This deal looks challenging \u2014 plan ahead and use Undo freely.' : '');
  } else {
    setStatusDetail('');
  }

  // Also update the short status element for screen-readers and quick glance.
  if (statusEl) {
    statusEl.textContent = (winnabilityResult && winnabilityResult.difficulty)
      ? formatDifficultyLabel(winnabilityResult)
      : '';
  }

  updateSuitBadge();
  syncTimerToWindowState();
  queueSave();
  render();

  // Clear any persisted "last completed game" marker since a new
  // game has been explicitly started by the user.
  try {
    if (window.spiderApi && window.spiderApi.setWindowState) {
      window.spiderApi.setWindowState({ lastGameCompleted: false });
    }
  } catch (e) { void e; }
}

// Pulls a ready, already-analyzed seed from the main process's background
// pool (10 per mode, refilled continuously) so starting a new game doesn't
// have to wait on a fresh rollout analysis. Falls back to a fresh random
// seed (analyzed on demand by startNewGame) if the pool is momentarily empty.
async function getSeedForNewGame() {
  const mode = Number(modeSelectEl.value);
  if (window.spiderEngine && window.spiderEngine.getNextSeedAsync) {
    try {
      const entry = await window.spiderEngine.getNextSeedAsync(mode, winnableGuaranteeMode);
      if (entry && entry.seed) return entry;
    } catch (err) {
      console.warn('getNextSeedAsync failed:', err);
    }
  }
  return randomSeed();
}

// History snapshots omit commandLog to avoid O(nÂ²) memory growth.
// commandLog is append-only and never read back for gameplay decisions.
// Excluding it from the clone (rather than deep-cloning and then emptying it)
// also keeps the cost independent of how many moves have been played.
function snapshotForHistory(s) {
  const { commandLog, ...rest } = s;
  void commandLog;
  const snap = structuredClone(rest);
  snap.commandLog = [];
  return snap;
}

function invalidateCardCache() {
  cardNodeCache.clear();
  artImageCache.clear();
  stockArtGeneration += 1;
}

// Every spiderEngine call copies its arguments across the context bridge, and
// commandLog grows with every move (most of the state's size late in a game).
// The engine never reads the log, so pass a view without it.
function engineView(s) {
  return s.commandLog && s.commandLog.length ? { ...s, commandLog: [] } : s;
}

// state is replaced (never mutated in place) on every change, so the hash
// only needs recomputing when the object changes.
let _boardHashState = null;
let _boardHash = null;
function getBoardHash() {
  if (_boardHashState !== state) {
    _boardHash = window.spiderEngine.stateHash(engineView(state));
    _boardHashState = state;
  }
  return _boardHash;
}

function isSameSuitDescendingRun(column, startIndex) {
  if (!state || !state.columns[column]) {
    return false;
  }

  const cards = state.columns[column].up.slice(startIndex);
  if (cards.length === 0) {
    return false;
  }

  for (let i = 0; i < cards.length - 1; i += 1) {
    const current = cards[i];
    const next = cards[i + 1];
    if (current.suit !== next.suit || current.rank !== next.rank + 1) {
      return false;
    }
  }

  return true;
}

function runFromCard(column, index) {
  if (index < 0 || !state.columns[column]) {
    return null;
  }
  if (!isSameSuitDescendingRun(column, index)) {
    setStatusDetail("You cannot move this stack because it is not a continuous same-suit run.");
    return null;
  }
  return { sourceColumn: column, startIndex: index };
}

function ensureMoveCache() {
  const hash = getBoardHash();
  if (hash === _moveCacheBoardHash) return;
  _moveCacheRankedMoves = window.spiderEngine.getRankedMoves(engineView(state));
  // Hints are ranked on demand (showHint): most boards never ask for one.
  _moveCacheRankedHints = null;
  _moveCacheBoardHash = hash;
}

function ensureHintCache() {
  ensureMoveCache();
  if (!_moveCacheRankedHints) {
    _moveCacheRankedHints = window.spiderEngine.getRankedHints(engineView(state));
  }
}

function legalMovesForSource(sourceColumn, startIndex) {
  ensureMoveCache();
  return _moveCacheRankedMoves.filter((move) => {
    return move.sourceColumn === sourceColumn && move.startIndex === startIndex;
  });
}

function applyMove(move) {
  if (newGameInFlight) {
    return;
  }
  const previousStatus = state.status;
  // One clone serves both the history entry and the animation plan: the plan
  // only reads it, and the live state is never mutated in place.
  const previousState = snapshotForHistory(state);
  const beforeCardRects = move.type === "MOVE"
    ? captureCardRects([move.sourceColumn, move.targetColumn])
    : captureCardRects();

  // Execute engine command FIRST â€” only mutate history if it succeeds.
  const result = window.spiderEngine.applyCommand(engineView(state), move);
  result.state.commandLog = state.commandLog.concat(result.logEntry);

  // Commit to history after confirmed success.
  historyPast.push(previousState);
  if (historyPast.length > MAX_HISTORY_DEPTH) {
    historyPast.shift();
  }
  historyFuture = [];
  debugLog('[debug] applyMove: historyPast pushed, length=', historyPast.length, 'move=', move && move.type, 'prevMoves=', previousState && previousState.moves);

  state = ensureStateShape(result.state);
  try {
    pendingAnimationPlan = buildAnimationPlan(move, previousState, state, beforeCardRects);
  } catch (err) {
    debugWarn('[debug] buildAnimationPlan failed during applyMove', err);
    pendingAnimationPlan = null;
  }
  clearTransientUiState();
  setStatusDetail("");
  debugLog('[debug] applyMove pre-handleCompletion', { previousStatus, prevCompletedRuns: previousState.completedRuns, newCompletedRuns: state.completedRuns, completedRunCardsLen: (state.completedRunCards||[]).length });
  handleCompletion(previousStatus);
  queueSave();
  render();
}

function handleDealStock() {
  if (autoFinishRunning) {
    return;
  }
  if (!state || state.status !== "in_progress") {
    setStatusDetail("Cannot deal stock right now.");
    return;
  }

  if (!Array.isArray(state.stockDeals) || state.stockDeals.length === 0) {
    setStatusDetail("You cannot deal anymore. There are no cards left to deal.");
    return;
  }

  const hasEmptyColumn = state.columns.some((column) => {
    return (!Array.isArray(column.down) || column.down.length === 0)
      && (!Array.isArray(column.up) || column.up.length === 0);
  });
  if (hasEmptyColumn) {
    setStatusDetail("You cannot deal until you fill the empty column.");
    return;
  }

  try {
    applyMove({ type: "DEAL_STOCK" });
  } catch {
    setStatusDetail("Cannot deal stock right now.");
  }
}

// Local mirror of the engine's isAutoFinishCandidate, so non-candidate states
// never cross the bridge (each call structured-clones the whole state).
function isLocalAutoFinishCandidate() {
  return !!state && state.status === "in_progress" && state.stockDeals.length === 0 &&
    state.columns.every((column) => column.down.length === 0);
}

// Returns the auto-finish plan for the current state, or null, running the
// search now if this state hasn't been searched yet.
function currentAutoFinishPlan() {
  if (!isLocalAutoFinishCandidate()) return null;
  if (_autoFinishPlanState !== state) {
    _autoFinishPlanState = state;
    _autoFinishPlan = window.spiderEngine.findAutoFinishPlan(engineView(state));
  }
  return _autoFinishPlan;
}

function updateAutoFinishControl() {
  if (!autoFinishButtonEl) return;
  const idle = !autoFinishRunning && !newGameInFlight;
  // The search can take tens of ms, so run it off the render path and
  // update the button once it's done rather than delaying this frame.
  if (idle && isLocalAutoFinishCandidate() && _autoFinishPlanState !== state && !_autoFinishSearchQueued) {
    _autoFinishSearchQueued = true;
    const runSearch = () => {
      _autoFinishSearchQueued = false;
      currentAutoFinishPlan();
      updateAutoFinishControl();
    };
    if (window.requestIdleCallback) window.requestIdleCallback(runSearch, { timeout: 500 });
    else window.setTimeout(runSearch, 0);
  }
  const available = idle && isLocalAutoFinishCandidate() && _autoFinishPlanState === state && !!_autoFinishPlan;
  autoFinishButtonEl.hidden = !available;
  // Don't overwrite a message the move/undo that got us here just set.
  if (available && !autoFinishWasAvailable && statusDetailEl && !statusDetailEl.textContent) {
    setStatusDetail("All cards are face up. Press Auto-finish to play out the win.");
  }
  autoFinishWasAvailable = available;
}

function cancelAutoFinish() {
  if (autoFinishTimer !== null) {
    window.clearTimeout(autoFinishTimer);
    autoFinishTimer = null;
  }
  if (!autoFinishRunning) return;
  autoFinishRunning = false;
  autoFinishExpectedState = null;
  updateAutoFinishControl();
}

// Plays the cached plan one move at a time through applyMove — the same path
// a manual move takes — so history, score, stats and win handling all behave
// as if the player had made each move.
function startAutoFinish() {
  if (autoFinishRunning || newGameInFlight) return;
  const plan = currentAutoFinishPlan();
  if (!plan || plan.length === 0) return;
  autoFinishRunning = true;
  autoFinishExpectedState = state;
  updateAutoFinishControl();
  runAutoFinishStep(plan.slice(), 0);
}

function runAutoFinishStep(plan, index) {
  autoFinishTimer = null;
  if (!autoFinishRunning) return;
  if (state !== autoFinishExpectedState || newGameInFlight || state.status !== "in_progress") {
    cancelAutoFinish();
    return;
  }
  const runsBefore = state.completedRuns;
  try {
    applyMove(plan[index]);
  } catch (err) {
    debugWarn('[debug] auto-finish move failed', err);
    cancelAutoFinish();
    setStatusDetail("Auto-finish stopped.");
    return;
  }
  autoFinishExpectedState = state;
  const nextIndex = index + 1;
  if (nextIndex >= plan.length || state.status !== "in_progress") {
    autoFinishRunning = false;
    autoFinishExpectedState = null;
    updateAutoFinishControl();
    return;
  }
  // Keep any message this move set (e.g. a completed run).
  if (statusDetailEl && !statusDetailEl.textContent) setStatusDetail("Auto-finishing...");
  let delayMs = 0;
  const scale = getAnimationScale();
  if (!isReducedMotionPreferred() && scale > 0) {
    delayMs = AUTO_FINISH_STEP_MS * scale;
    // Let a completed run's fly-to-slot animation finish before moving on.
    if (state.completedRuns > runsBefore) delayMs += COMPLETION_MOVE_DURATION_MS * scale;
  }
  autoFinishTimer = window.setTimeout(() => runAutoFinishStep(plan, nextIndex), Math.round(delayMs));
}

// Restarts the current seed and reverts the loss recorded for this deal
// (lastLossRevertState, set when the engine detected no legal moves left).
// Restarting never records an abandon loss itself; skipConfirm suppresses the
// prompt since the player already chose this in the "Out of undos" dialog.
function restartSeedWithoutLoss(revertLoss) {
  // Don't revert the loss unless the restart can actually start.
  if (newGameInFlight) {
    setStatusDetail("A new game is already starting; the loss was not removed.");
    return;
  }
  const seedToRestart = activeSeed;
  if (revertLoss && lastLossRevertState) {
    progressionState = lastLossRevertState.progression;
    lastLossRevertState = null;
    // The loss is gone, so the restarted deal starts with a clean slate.
    lossRecordedForDeal = false;
    dealPlayedBeforeRestart = false;
    persistProgression();
    renderStatisticsDialog();
  }
  confirmAndStartNewGame(seedToRestart, { isRestart: true, skipConfirm: true });
}

function showRestartWithoutLossDialog(revertLoss) {
  let dlg = document.getElementById('restartWithoutLossDialog') as any;
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'restartWithoutLossDialog';
    dlg.className = 'settings-dialog';
    dlg.innerHTML = `
      <form method="dialog" class="settings-panel">
        <div class="settings-header">
          <h2>Out of undos</h2>
          <div class="settings-header-actions">
            <button type="submit" value="cancel" class="settings-close" aria-label="Close">✕</button>
          </div>
        </div>
        <div class="settings-columns">
          <div class="settings-col-left">
            <p class="restart-without-loss-text"></p>
          </div>
        </div>
        <menu class="dialog-actions">
          <button type="submit" value="restart" class="primary">Restart Seed (Free)</button>
          <button type="submit" value="cancel">Keep Playing</button>
        </menu>
      </form>
    `;
    document.body.appendChild(dlg);
  }

  if (dlg.open) return;

  dlg.querySelector('.restart-without-loss-text').textContent = revertLoss
    ? "You're out of undo history for this deal, which already reached a dead end. You can restart this same seed and have that loss removed from your record, or keep playing (the loss stays recorded)."
    : "You're out of undo history but not back at the start of this deal. You can restart this same seed from the beginning (not counted as a loss), or keep playing.";

  // Reset so Escape/backdrop close doesn't reuse a previous 'restart' choice.
  dlg.returnValue = '';

  try {
    dlg.showModal();
    dlg.addEventListener('close', function onclose() {
      dlg.removeEventListener('close', onclose);
      if (dlg.returnValue === 'restart') {
        restartSeedWithoutLoss(revertLoss);
      } else {
        setStatusDetail("No undo history.");
      }
    }, { once: true });
  } catch (err) {
    // Fallback if <dialog> is unavailable.
    if (window.confirm(revertLoss
      ? 'No undo history left. Restart this seed and remove the recorded loss?'
      : 'No undo history left. Restart this seed from the beginning?')) {
      restartSeedWithoutLoss(revertLoss);
    } else {
      setStatusDetail("No undo history.");
    }
  }
}

function undoMove() {
  cancelAutoFinish();
  if (newGameInFlight) {
    return;
  }
  debugLog('[debug] undoMove start: historyPast=', historyPast.length, 'historyFuture=', historyFuture.length);
  if (historyPast.length === 0) {
    // Undo history can run out before the start of the deal (only the last
    // MAX_PERSISTED_HISTORY entries survive a save/restore), so offer a free
    // restart of the seed. Removing a recorded loss as well is only allowed
    // after a genuine engine-detected dead end whose loss can still be
    // reverted, once the player has undone back out of it (redo history).
    const revertLoss = !!lastLossRevertState && lastLossRevertState.allowFreeRestart !== false && historyFuture.length > 0;
    const atDealStart = state.moves === 0 && state.stockDeals.length === STOCK_DEAL_COUNT;
    if (revertLoss || !atDealStart) {
      showRestartWithoutLossDialog(revertLoss);
    } else {
      setStatusDetail("No undo history.");
    }
    return;
  }
  // Capture geometry of current DOM so we can animate from these rects
  // into the post-undo layout, reducing visual flicker.
  const beforeCardRects = captureCardRects();
  const prevSnapshot = snapshotForHistory(state);
  historyFuture.push(prevSnapshot);
  debugLog('[debug] undoMove: pushed prevSnapshot to historyFuture, historyFuture=', historyFuture.length);
  const nextState = ensureStateShape(historyPast.pop());
  let plan = null;
  try {
    plan = buildDiffAnimationPlan(prevSnapshot, nextState, beforeCardRects);
  } catch (err) {
    debugWarn('[debug] buildDiffAnimationPlan failed during undo', err);
    plan = null;
  }
  debugLog('[debug] undoMove: popped nextState, nextState.status=', nextState && nextState.status, 'moves=', nextState && nextState.moves, 'planExists=', !!plan);
  state = nextState;
  clearTransientUiState();
  completionRecorded = state.status !== "in_progress";
  pendingAnimationPlan = plan || null;
  pendingVictoryReturnAnimation = null;
  pendingVictoryInfo = null;
  victoryReturnAnimationRunning = false;
  victoryAnimationRequested = false;
  
  // If there's an animation plan, mark the UI as in a history transition
  // so sizing/layout recalculation is suppressed until animations finish.
  if (plan) {
    try { document.body.classList.add('history-transition'); } catch (e) { void e; }
    if (historyTransitionTimeout) {
      window.clearTimeout(historyTransitionTimeout);
      historyTransitionTimeout = null;
    }
    // Pin run-slot positions to avoid them shifting while we animate.
    try { freezeRunSlots(); } catch (e) { void e; }
  }
  setStatusDetail("Undid the last move.");
  queueSave();
  render();
}

function redoMove() {
  cancelAutoFinish();
  if (newGameInFlight) {
    return;
  }
  debugLog('[debug] redoMove start: historyPast=', historyPast.length, 'historyFuture=', historyFuture.length);
  if (historyFuture.length === 0) {
    setStatusDetail("No redo history.");
    return;
  }
  const beforeCardRects = captureCardRects();
  const prevSnapshot = snapshotForHistory(state);
  historyPast.push(prevSnapshot);
  if (historyPast.length > MAX_HISTORY_DEPTH) {
    historyPast.shift();
  }
  const nextState = ensureStateShape(historyFuture.pop());
  let plan = null;
  try {
    plan = buildDiffAnimationPlan(prevSnapshot, nextState, beforeCardRects);
  } catch (err) {
    debugWarn('[debug] buildDiffAnimationPlan failed during redo', err);
    plan = null;
  }
  debugLog('[debug] redoMove: applied nextState, status=', nextState && nextState.status, 'moves=', nextState && nextState.moves, 'planExists=', !!plan);
  state = nextState;
  clearTransientUiState();
  completionRecorded = state.status !== "in_progress";
  pendingAnimationPlan = plan || null;
  pendingVictoryReturnAnimation = null;
  pendingVictoryInfo = null;
  victoryReturnAnimationRunning = false;
  victoryAnimationRequested = false;
  if (plan) {
    try { document.body.classList.add('history-transition'); } catch (e) { void e; }
    if (historyTransitionTimeout) {
      window.clearTimeout(historyTransitionTimeout);
      historyTransitionTimeout = null;
    }
    try { freezeRunSlots(); } catch (e) { void e; }
  }
  setStatusDetail("Redid the move.");
  queueSave();
  render();
}

function showHint() {
  // Auto-finish is playing the moves; a hint would count against the player
  // and paint highlights the next auto move immediately invalidates.
  if (newGameInFlight || autoFinishRunning) {
    return;
  }
  ensureHintCache();
  const rankedMoves = _moveCacheRankedHints;
  const boardHash = _moveCacheBoardHash;
  const resolution = window.spiderInteraction.resolveCycledHint({
    rankedMoves,
    boardHash,
    priorCycle: hintCycle
  });

  if (!resolution.move) {
    setStatusDetail("No legal hint available.");
    return;
  }

  hintCycle = resolution.cycle;
  const hint = {
    ...resolution.move,
    cycleIndex: resolution.cycle.cycleIndex,
    totalOptions: resolution.cycle.totalOptions
  };

  selection = {
    sourceColumn: hint.sourceColumn,
    startIndex: hint.startIndex
  };
  hintPreview = {
    sourceColumn: hint.sourceColumn,
    startIndex: hint.startIndex,
    targetColumn: hint.targetColumn,
    cycleIndex: hint.cycleIndex,
    totalOptions: hint.totalOptions
  };
  hintCount += 1;
  queueSave();
  setStatusDetail(describeHintMove(hint));
  render();
}

function persistProgression() {
  if (!window.spiderApi) {
    return;
  }
  progressionRevision += 1;
  statsDialogRenderKey = "";
  try {
    if (typeof window.spiderApi.saveProgression === 'function') {
      window.spiderApi.saveProgression({ stats: progressionState.byMode, lastGame: progressionState.lastGame, achievements: progressionState.achievements });
    } else {
      // Fallback for builds where the combined channel is not yet available
      if (typeof window.spiderApi.saveStats === 'function') window.spiderApi.saveStats({ byMode: progressionState.byMode, lastGame: progressionState.lastGame });
      if (typeof window.spiderApi.saveAchievements === 'function') window.spiderApi.saveAchievements(progressionState.achievements);
    }
  } catch (err) {
    console.warn('[persistence] persistProgression failed:', err);
  }
}

// Labels of achievements the game that just ended unlocked, for the
// end-of-game dialog.
let unlockedThisGame: string[] = [];
// Rank lines for the game that just ended; empty unless it was newly recorded as a win.
let lastWinPositions: string[] = [];
let endOfGameDialogTimer = null;

// Offers the next deal once the game has ended, after any completion/victory
// animation has played out. Dropped if the player undoes or starts another
// game before then.
function scheduleEndOfGameDialog() {
  const endedState = state;
  if (endOfGameDialogTimer) window.clearTimeout(endOfGameDialogTimer);
  const startedAt = Date.now();
  const check = () => {
    endOfGameDialogTimer = null;
    if (state !== endedState) return;
    // Reduced motion never plays the victory animation, so its pending
    // request can stay set.
    const animating = victoryReturnAnimationRunning || activeCompletionAnimations > 0 ||
      (endedState.status === 'won' && !isReducedMotionPreferred() && (pendingVictoryReturnAnimation || pendingVictoryInfo));
    if (animating && Date.now() - startedAt < 15000) {
      endOfGameDialogTimer = window.setTimeout(check, 250);
      return;
    }
    const won = endedState.status === 'won';
    showNewGamePrompt(
      won
        ? `You won! Score ${endedState.score} · ${endedState.moves} moves · ${formatElapsed(elapsedMs())}.${lastWinPositions.length ? ` Top 10: ${lastWinPositions.join("; ")}.` : ""}`
        : 'No more legal moves. Close this to undo and keep trying, or start a new deal.',
      String(endedState.mode || modeSelectEl.value || 1),
      'after game end',
      {
        title: won ? 'Congratulations!' : 'Game over',
        achievements: unlockedThisGame,
        cancelMessage: won ? 'Start a new game when you are ready.' : ''
      }
    );
  };
  // A short pause first so the final move is seen before anything pops up.
  endOfGameDialogTimer = window.setTimeout(check, 900);
}

function handleCompletion(previousStatus) {
  debugLog('[debug] handleCompletion entry', { previousStatus, currentStatus: state && state.status, completionRecorded, activeSeed });
  if (previousStatus !== "in_progress") {
    debugLog('[debug] handleCompletion early exit: previousStatus !== in_progress', { previousStatus });
    return;
  }
  if (state.status === "in_progress" || completionRecorded) {
    debugLog('[debug] handleCompletion early exit: state in_progress or completionRecorded', { stateStatus: state && state.status, completionRecorded });
    return;
  }

  unlockedThisGame = [];
  lastWinPositions = [];
  scheduleEndOfGameDialog();

  if (!window.spiderProgression || !window.spiderProgression.recordGameResult) {
    completionRecorded = true;
    return;
  }

  // If we've already recorded a win for this seed in this mode, skip recording again
  if (state.status === 'won' && activeSeed && recordedSeeds.has(`${state.mode}:${activeSeed}`)) {
    completionRecorded = true;
    renderStatisticsDialog();
    setStatusDetail("Game won. This result was already recorded earlier and won't be added again.");
    return;
  }

  // One deal records at most one loss, even if the player undoes out of a
  // dead end and reaches another. Keeps lastLossRevertState pointing at the
  // first (only) recorded loss.
  if (state.status === 'lost' && lossRecordedForDeal) {
    completionRecorded = true;
    setStatusDetail(`No more legal moves. Score ${state.score} · ${state.moves} moves · ${formatElapsed(elapsedMs())}.`);
    return;
  }

  // A win after undoing out of this deal's dead end overturns that loss:
  // revert it so the deal counts once, as a win.
  if (state.status === 'won' && lastLossRevertState) {
    progressionState = lastLossRevertState.progression;
  }

  // Keep a way to revert this loss's stats: if the player later undoes all
  // the way back to an empty history and is still stuck, they never had a
  // real chance to avoid this result, so let them restart the seed for free.
  lastLossRevertState = (state.status === "lost")
    ? { progression: structuredClone(progressionState) }
    : null;

  const achievementsBefore = { ...progressionState.achievements };
  progressionState = window.spiderProgression.recordGameResult(progressionState, {
    mode: state.mode,
    won: state.status === "won",
    points: state.score,
    moves: state.moves,
    elapsedMs: elapsedMs(),
    seed: activeSeed,
    hintsUsed: hintCount,
    timestamp: Date.now()
  });
  completionRecorded = true;
  unlockedThisGame = achievementList(progressionState.achievements)
    .filter((a) => a.unlocked && !achievementsBefore[a.key])
    .map((a) => a.label);
  lastWinPositions = formatLastGamePositions(progressionState.lastGame.positions, state.mode);
  if (state.status === 'lost') {
    lossRecordedForDeal = true;
  }
  persistProgression();
  // Mark this seed as won in this mode so subsequent re-wins (after undo) are
  // ignored. Losses are not tracked here so they can't block a later win.
  try {
    if (activeSeed && state.status === 'won') {
      recordedSeeds.add(`${state.mode}:${activeSeed}`);
      recordedSeedsRevision++;
    }
    // Persist the game snapshot so recordedSeeds is stored on disk
    queueSave();
  } catch (e) { void e; }
  renderStatisticsDialog();

  if (state.status === "won") {
    // Capture the completed runs at the moment of completion so playback is
    // deterministic. Request the full run card count so the celebration shows
    // a complete Kâ†’A spread per pile.
    pendingVictoryInfo = {
      completedRunCards: (state.completedRunCards || []).slice(0, 8),
      options: { runCardCount: COMPLETION_RUN_CARD_COUNT }
    };
    debugLog('[debug] handleCompletion set pendingVictoryInfo', { len: (state.completedRunCards||[]).length, sample: (state.completedRunCards||[]).slice(0,4) });
    const winStreak = (progressionState.byMode[state.mode] || {}).currentWinStreak || 0;
    const streakNote = winStreak > 1 ? ` Win streak: ${winStreak}.` : "";
    setStatusDetail(`You won! Score ${state.score} · ${state.moves} moves · ${formatElapsed(elapsedMs())}.${streakNote}`);
    victoryAnimationRequested = true;
    try {
      if (window.spiderApi && window.spiderApi.setWindowState) {
        debugLog('[debug] handleCompletion: setting lastGameCompleted', { activeSeed, mode: state.mode });
        window.spiderApi.setWindowState({ lastGameCompleted: true, lastGameMode: state.mode })
          .then((res) => debugLog('[debug] setWindowState result', res))
          .catch((err) => debugWarn('[debug] setWindowState failed', err));
      } else {
        debugLog('[debug] handleCompletion: spiderApi.setWindowState not available');
      }
    } catch (e) {
      debugWarn('[debug] handleCompletion: setWindowState threw', e);
    }
  } else if (state.status === "lost") {
    const lossStreak = (progressionState.byMode[state.mode] || {}).currentLossStreak || 0;
    const streakNote = lossStreak > 1 ? ` Loss streak: ${lossStreak}.` : "";
    setStatusDetail(`No more legal moves. Score ${state.score} · ${state.moves} moves · ${formatElapsed(elapsedMs())}.${streakNote}`);
  }
}

const VALID_STATUSES = new Set(['in_progress', 'won', 'lost']);

// Structural/shape checks only — no deck-integrity walk (no full card scan,
// duplicate-id Set, or suit-count accounting). Used for history entries on
// restore: those snapshots were produced and validated by our own engine
// when written, so re-running the expensive deck-integrity pass on every
// one of them (up to MAX_PERSISTED_HISTORY per save) is pure repeated work.
// The live `state` still gets the full check via validateRestoredState.
function validateRestoredStateShape(s) {
  if (!s || typeof s !== 'object') return false;
  if (![1, 2, 4].includes(s.mode)) return false;
  if (!VALID_STATUSES.has(s.status)) return false;
  if (!Array.isArray(s.columns) || s.columns.length !== 10) return false;
  for (const col of s.columns) {
    if (!col || !Array.isArray(col.down) || !Array.isArray(col.up)) return false;
    for (const card of col.down) { if (!validateCard(card)) return false; }
    for (const card of col.up)   { if (!validateCard(card)) return false; }
  }
  if (!Array.isArray(s.stockDeals)) return false;
  // Validate stock deal card entries as well
  for (const deal of s.stockDeals) {
    if (!Array.isArray(deal)) return false;
    for (const card of deal) {
      if (!validateCard(card)) return false;
    }
  }
  if (typeof s.score !== 'number' || !Number.isFinite(s.score)) return false;
  if (typeof s.moves !== 'number' || !Number.isFinite(s.moves)) return false;
  if (typeof s.completedRuns !== 'number' || s.completedRuns < 0 || s.completedRuns > 8) return false;
  if (typeof s.commandSequence !== 'number') return false;
  if (!Array.isArray(s.commandLog)) return false;
  return true;
}

function validateRestoredState(s) {
  return validateRestoredStateShape(s) && hasCompleteDeck(s);
}

function sanitizeRestoredHistoryEntries(entries, label) {
  if (!Array.isArray(entries)) {
    return [];
  }

  const next = [];
  let dropped = 0;
  for (const entry of entries) {
    if (!validateRestoredStateShape(entry)) {
      dropped += 1;
      continue;
    }
    next.push(ensureStateShape(entry));
  }

  if (dropped > 0) {
    console.warn(`[persistence] Dropped ${dropped} invalid ${label} history snapshot(s).`);
  }

  return next;
}

/** Pure helper — caps history arrays to the persisted slice. Exported for testing. */
export function boundHistoryForPersistence<T>(entries: T[], max: number): T[] {
  return entries.slice(-max);
}

function buildSnapshot() {
  return {
    version: CURRENT_SAVE_VERSION,
    // commandLog is append-only and never read back on restore (only its
    // presence as an array is validated), so it is dropped here rather than
    // written to disk — it was 93% of the serialized state after 400 moves.
    state: { ...state, commandLog: [] },
    activeSeed,
    selection,
    clickCycle,
    historyPast: boundHistoryForPersistence(historyPast, MAX_PERSISTED_HISTORY),
    historyFuture: boundHistoryForPersistence(historyFuture, MAX_PERSISTED_HISTORY),
    hintCount,
    elapsedMs: elapsedMs(),
    theme: themeSelectEl.value,
    cardFrontSet: CARD_ASSET_SET || 'builtin',
    cardBackSet: CARD_BACK_SET || 'builtin',
    stackingMode,
    maxFaceUpCards,
    winnableGuaranteeMode
    ,
    recordedSeeds: Array.from(recordedSeeds),
    lossRecordedForDeal,
    dealPlayedBeforeRestart,
    lastLossRevertState
  };
}

// Gathers every field the save dedup key must cover, matching buildSnapshot().
function buildPersistKeyArgs() {
  return {
    boardHash: getBoardHash(),
    pastLen: historyPast.length,
    futureLen: historyFuture.length,
    hintCnt: hintCount,
    seed: activeSeed,
    theme: themeSelectEl.value,
    cardFrontSet: CARD_ASSET_SET || 'builtin',
    cardBackSet: CARD_BACK_SET || 'builtin',
    stackingMode,
    maxFaceUpCards,
    winnableGuaranteeMode,
    recordedSeedsRevision,
    lossTracking: `${lossRecordedForDeal}|${dealPlayedBeforeRestart}|${!!lastLossRevertState}`
  };
}

// Serialize here rather than handing the snapshot object to saveGame(): the
// payload grows with undo history (>1 MB after a few hundred moves) and an
// object would be structured-cloned twice on this thread (contextBridge, then
// IPC). JSON.stringify once is roughly 6x cheaper and main can write the text
// straight to disk.
function buildSnapshotJson() {
  return JSON.stringify(buildSnapshot());
}

function queueSave() {
  if (!window.spiderApi) {
    return;
  }
  const key = computePersistKey(buildPersistKeyArgs());
  if (key === lastPersistedKey) {
    return;
  }
  cancelPendingSave();
  saveTimeout = window.setTimeout(() => {
    saveTimeout = null;
    // Serializing undo history takes tens of ms on slow machines; wait for an
    // idle slot so it doesn't land in the middle of a move animation or click.
    const write = () => {
      saveIdleHandle = null;
      const currentKey = computePersistKey(buildPersistKeyArgs());
      window.spiderApi.saveGame(buildSnapshotJson());
      lastPersistedKey = currentKey;
    };
    if (typeof window.requestIdleCallback === 'function') {
      saveIdleHandle = window.requestIdleCallback(write, { timeout: 2000 });
    } else {
      write();
    }
  }, 300);
}

function cancelPendingSave() {
  if (saveTimeout) {
    window.clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  if (saveIdleHandle !== null) {
    window.cancelIdleCallback(saveIdleHandle);
    saveIdleHandle = null;
  }
}

// Set once beforeunload has written the final save. Closing also fires pagehide
// and visibilitychange, which would otherwise write the same save again.
let finalSaveWritten = false;

function flushPendingSave() {
  if (!window.spiderApi || finalSaveWritten) {
    return;
  }
  cancelPendingSave();
  window.spiderApi.saveGame(buildSnapshotJson());
  lastPersistedKey = computePersistKey(buildPersistKeyArgs());
}

// Expose lightweight debug getters to the DevTools global so we can
// inspect module-scoped runtime values without changing app flow.
// This is intentionally minimal and safe for temporary debugging.
try {
  if (RENDERER_DEBUG && typeof window !== 'undefined') {
    window.__spiderDebug = window.__spiderDebug || {};
    window.__spiderDebug.getState = () => state;
    window.__spiderDebug.getPendingVictoryReturnAnimation = () => pendingVictoryReturnAnimation;
    window.__spiderDebug.getPendingAnimationPlan = () => pendingAnimationPlan;
    window.__spiderDebug.isVictoryReturnAnimationRunning = () => victoryReturnAnimationRunning;
    window.__spiderDebug.forceDevVictory = () => devTestVictoryButtonEl && devTestVictoryButtonEl.click && devTestVictoryButtonEl.click();
  }
} catch (e) { /* ignore errors in debug shim */ }

async function restoreFromPersistence() {
  if (!window.spiderApi) {
    return false;
  }
  const [savedGame, savedStats, savedAchievements] = await Promise.all([
    window.spiderApi.loadGame(),
    window.spiderApi.loadStats(),
    window.spiderApi.loadAchievements()
  ]);

  if (window.spiderProgression && window.spiderProgression.createDefaultProgression) {
    progressionState = window.spiderProgression.createDefaultProgression();
  }
  if (savedStats) {
    // Older saves stored the byMode map directly; newer saves wrap it as
    // { byMode, lastGame }. Support both.
    progressionState.byMode = savedStats.byMode || savedStats;
    if (savedStats.lastGame) {
      progressionState.lastGame = savedStats.lastGame;
    }
  }
  if (savedAchievements) {
    progressionState.achievements = savedAchievements;
  }
  progressionRevision += 1;
  statsDialogRenderKey = "";

  if (!savedGame || !savedGame.state) {
    return false;
  }

  // Version guard — accept v1 (larger history arrays, compatible), v2, and current v3.
  // Unknown/future versions are not safe to restore.
  const SUPPORTED_SAVE_VERSIONS = [1, 2, 3];
  if (!SUPPORTED_SAVE_VERSIONS.includes(savedGame.version)) {
    console.warn(`[persistence] Unsupported save version ${savedGame.version}. Starting new game.`);
    return false;
  }

  // Structural validation â€” corrupt files fall back to a fresh game.
  if (!validateRestoredState(savedGame.state)) {
    console.warn('[persistence] Saved state failed validation. Starting new game.');
    return false;
  }

  state = savedGame.state;
  state = ensureStateShape(state);
  activeSeed = savedGame.activeSeed;
  selection = savedGame.selection;
  clickCycle = savedGame.clickCycle;
  hintPreview = null;
  historyPast = sanitizeRestoredHistoryEntries(savedGame.historyPast, 'undo');
  historyFuture = sanitizeRestoredHistoryEntries(savedGame.historyFuture, 'redo');
  hintCount = savedGame.hintCount || 0;
  elapsedBaseMs = savedGame.elapsedMs || 0;
  elapsedStartedAtMs = Date.now();
  timerPaused = false;
  lastRenderedElapsedSecond = -1;
  completionRecorded = state.status !== "in_progress";
  // Per-deal loss tracking (older saves fall back to the restored history).
  ({ lastLossRevertState, lossRecordedForDeal, dealPlayedBeforeRestart } = restoreDealLossTracking(
    savedGame,
    [state, ...historyPast, ...historyFuture].some((s) => s && s.status === 'lost')
  ));
  // Restore recordedSeeds so we don't double-count wins on undo/replay
  // Version < 3 used bare seed strings; version >= 3 uses "${mode}:${seed}" keys.
  // Drop legacy entries on restore (they lack mode information).
  try {
    if (savedGame.version >= 3 && Array.isArray(savedGame.recordedSeeds)) {
      recordedSeeds = new Set(savedGame.recordedSeeds);
    } else {
      recordedSeeds = new Set();
    }
  } catch {
    recordedSeeds = new Set();
  }
  pendingVictoryReturnAnimation = null;
  pendingVictoryInfo = null;
  victoryReturnAnimationRunning = false;
  activeCompletionAnimations = 0;
  // A restored winning board should not replay the victory animation.
  victoryAnimationRequested = state.status === 'won';
  if (savedGame.theme) {
    themeSelectEl.value = savedGame.theme;
  }
  if (savedGame.cardFrontSet !== undefined) {
    CARD_ASSET_SET = savedGame.cardFrontSet === 'builtin' ? null : savedGame.cardFrontSet;
    // These sets were removed; send saves that still name them to hayeah-hq.
    if (CARD_ASSET_SET === 'hayeah' || CARD_ASSET_SET === 'external-vectorcards' || CARD_ASSET_SET === 'htdebeer') {
      CARD_ASSET_SET = 'hayeah-hq';
    }
  }
  if (savedGame.cardBackSet !== undefined) {
    CARD_BACK_SET = savedGame.cardBackSet || 'builtin';
  }
  if (savedGame.stackingMode !== undefined) {
    stackingMode = savedGame.stackingMode || 'compact';
  }
  if (savedGame.maxFaceUpCards !== undefined) {
    // 0 disables the cap; otherwise coerce to an integer
    const parsed = Number(savedGame.maxFaceUpCards);
    maxFaceUpCards = Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : maxFaceUpCards;
  }
  if (typeof savedGame.winnableGuaranteeMode === 'boolean') {
    winnableGuaranteeMode = savedGame.winnableGuaranteeMode;
  }
  modeSelectEl.value = String(state.mode);
  setStatusDetail("");
  syncTimerToWindowState();
  return true;
}

function clickToMove(sourceColumn, startIndex) {
  const boardHash = getBoardHash();
  const resolution = window.spiderInteraction.resolveCycledMove({
    rankedMoves: legalMovesForSource(sourceColumn, startIndex),
    sourceColumn,
    startIndex,
    boardHash,
    priorCycle: clickCycle
  });

  if (!resolution.move) {
    setStatusDetail("No legal destination for the selected run.");
    return;
  }
  clickCycle = resolution.cycle;
  applyMove(resolution.move);
}

function onCardActivate(column, index) {
  const source = runFromCard(column, index);
  if (!source) {
    return;
  }

  // Reset hint cycling when user changes focus
  hintCycle = null;

  // If the clicked run has any legal destination, apply the first one immediately
  // (single-click moves rather than selecting for a second click)
  const initialLegal = legalMovesForSource(source.sourceColumn, source.startIndex);
  if (!selection && initialLegal.length >= 1) {
    try {
      // Pick the legal move that would produce the longest same-suit
      // continuation after the move. Break ties by the engine's rankScore
      // ordering (moves are already ranked by getRankedMoves).
      const computeContinuation = (move) => {
        const src = state.columns[move.sourceColumn];
        const dst = state.columns[move.targetColumn];
        const movingHead = src.up[move.startIndex];

        // Count same-suit prefix in moved run (starting at movingHead)
        const movedRun = src.up.slice(move.startIndex);
        let movedSameSuitPrefix = 1;
        for (let i = 1; i < movedRun.length; i += 1) {
          const prev = movedRun[i - 1];
          const curr = movedRun[i];
          if (curr.suit === prev.suit && curr.rank === prev.rank - 1 && curr.suit === movingHead.suit) {
            movedSameSuitPrefix += 1;
          } else {
            break;
          }
        }

        // Count contiguous same-suit suffix in destination.up (starting at top)
        let destSuffixCount = 0;
        for (let i = dst.up.length - 1, lastRank = null; i >= 0; i -= 1) {
          const c = dst.up[i];
          if (c.suit !== movingHead.suit) {
            break;
          }
          if (destSuffixCount === 0) {
            if (c.rank === movingHead.rank + 1) {
              destSuffixCount = 1;
              lastRank = c.rank;
            } else {
              break;
            }
          } else {
            if (c.rank === lastRank + 1) {
              destSuffixCount += 1;
              lastRank = c.rank;
            } else {
              break;
            }
          }
        }

        return {
          continuation: destSuffixCount + movedSameSuitPrefix,
          destSuffixCount,
          movedSameSuitPrefix
        };
      };

      if (RENDERER_DEBUG) {
        const clickedSrc = state.columns[source.sourceColumn];
        const clickedCard = clickedSrc.up[source.startIndex];
        debugLog(`[click-to-move] clicked run ${safeStringify({
          sourceColumn: source.sourceColumn,
          startIndex: source.startIndex,
          movingHead: clickedCard && { suit: clickedCard.suit, rank: clickedCard.rank }
        })}`);
      }

      let bestMove = initialLegal[0];
      let bestContinuation = computeContinuation(bestMove);
      if (RENDERER_DEBUG) {
        for (let i = 0; i < initialLegal.length; i += 1) {
          const m = initialLegal[i];
          const contObj = computeContinuation(m);
          const dst = state.columns[m.targetColumn];
          const dstTopCards = dst.up.slice(Math.max(0, dst.up.length - 6)).map(c => ({ suit: c.suit, rank: c.rank }));
          const movingSuit = state.columns[m.sourceColumn].up[m.startIndex] && state.columns[m.sourceColumn].up[m.startIndex].suit;
          const destSameSuitTotal = dst.up.filter(c => c.suit === movingSuit).length;
          debugLog(`[click-to-move] candidate ${safeStringify({
            sourceColumn: m.sourceColumn,
            startIndex: m.startIndex,
            targetColumn: m.targetColumn,
            continuation: contObj.continuation,
            destSuffixCount: contObj.destSuffixCount,
            movedSameSuitPrefix: contObj.movedSameSuitPrefix,
            rankScore: m.rankScore,
            destSameSuitTotal,
            dstTopCards
          })}`);
        }
      }
      for (let i = 1; i < initialLegal.length; i += 1) {
        const m = initialLegal[i];
        const contObj = computeContinuation(m);
        // Tie-break order:
        // 1) larger total continuation
        // 2) larger destination suffix count (prefer stacking onto longer same-suit on target)
        // 3) larger moved same-suit prefix
        // 4) higher engine rankScore
        const bestContObj = computeContinuation(bestMove);
        const bestRank = bestMove.rankScore || 0;
        const thisRank = m.rankScore || 0;
        const movingSuitThis = state.columns[m.sourceColumn].up[m.startIndex] && state.columns[m.sourceColumn].up[m.startIndex].suit;
        const destSameSuitTotal = state.columns[m.targetColumn].up.filter(c => c.suit === movingSuitThis).length;
        const bestMovingSuit = state.columns[bestMove.sourceColumn].up[bestMove.startIndex] && state.columns[bestMove.sourceColumn].up[bestMove.startIndex].suit;
        const bestDestSameSuitTotal = state.columns[bestMove.targetColumn].up.filter(c => c.suit === bestMovingSuit).length;
        // Compute top-rank of destination to prefer higher top cards (K over Q)
        const dstTop = state.columns[m.targetColumn].up[state.columns[m.targetColumn].up.length - 1];
        const bestDstTop = state.columns[bestMove.targetColumn].up[state.columns[bestMove.targetColumn].up.length - 1];
        const dstTopRank = dstTop ? dstTop.rank : -1;
        const bestDstTopRank = bestDstTop ? bestDstTop.rank : -1;

        if (
          contObj.continuation > bestContObj.continuation ||
          (contObj.continuation === bestContObj.continuation && contObj.destSuffixCount > bestContObj.destSuffixCount) ||
          (contObj.continuation === bestContObj.continuation && contObj.destSuffixCount === bestContObj.destSuffixCount && contObj.movedSameSuitPrefix > bestContObj.movedSameSuitPrefix) ||
          (contObj.continuation === bestContObj.continuation && contObj.destSuffixCount === bestContObj.destSuffixCount && contObj.movedSameSuitPrefix === bestContObj.movedSameSuitPrefix && destSameSuitTotal > bestDestSameSuitTotal) ||
          (contObj.continuation === bestContObj.continuation && contObj.destSuffixCount === bestContObj.destSuffixCount && contObj.movedSameSuitPrefix === bestContObj.movedSameSuitPrefix && destSameSuitTotal === bestDestSameSuitTotal && (thisRank > bestRank || (thisRank === bestRank && dstTopRank > bestDstTopRank)))
        ) {
          bestContinuation = contObj.continuation;
          bestMove = m;
        }
      }

      if (RENDERER_DEBUG) {
        const chosenCont = computeContinuation(bestMove);
        debugLog(`[click-to-move] chosen ${safeStringify({
          sourceColumn: bestMove.sourceColumn,
          startIndex: bestMove.startIndex,
          targetColumn: bestMove.targetColumn,
          continuation: chosenCont.continuation,
          destSuffixCount: chosenCont.destSuffixCount,
          movedSameSuitPrefix: chosenCont.movedSameSuitPrefix,
          rankScore: bestMove.rankScore
        })}`);
      }

      applyMove(bestMove);
    } catch {
      setStatusDetail("Illegal move.");
    }
    return;
  }
  // If a run is already selected, treat this click as a potential destination.
  if (selection) {
    // If user clicked the same run again, use existing click-to-move behavior (cycle destinations)
    if (
      selection.sourceColumn === source.sourceColumn &&
      selection.startIndex === source.startIndex
    ) {
      clickToMove(source.sourceColumn, source.startIndex);
      return;
    }

    // Otherwise, check whether the clicked column is a legal target for the previously-selected run
    const legal = legalMovesForSource(selection.sourceColumn, selection.startIndex);
    const moveToClicked = legal.find((m) => m.targetColumn === source.sourceColumn);
    if (moveToClicked) {
      applyMove(moveToClicked);
      return;
    }
  }

  // No active selection or not a legal destination: select the clicked run
  hintPreview = null;
  selection = source;
  render();

  // After selecting a run, expand the clicked run so the suits/ranks of the
  // following cards are easier to inspect. This helps users see whether a
  // run is same-suit before attempting a move.
  try {
    const selectedCardEl = boardEl.querySelector(`.card[data-column="${source.sourceColumn}"][data-index="${source.startIndex}"]`);
    if (selectedCardEl) applyHoverTransforms(selectedCardEl);
  } catch (e) { void e; // best-effort; don't fail selection on UI update issues
  }
}

function onPointerDown(event) {
  const cardEl = event.target.closest(".card[data-face='up']");
  if (!cardEl) {
    return;
  }
  // Touching a card takes over from auto-finish, so a drag's captured
  // column/index can't be invalidated by a later auto move.
  cancelAutoFinish();

  event.preventDefault(); // prevent native drag-and-drop interference

  const rect = cardEl.getBoundingClientRect();
  pointerContext = {
    pointerId: event.pointerId,
    sourceColumn: Number(cardEl.dataset.column),
    startIndex: Number(cardEl.dataset.index),
    cardId: cardEl.dataset.cardId,
    startX: event.clientX,
    startY: event.clientY,
    grabOffsetX: event.clientX - rect.left,
    grabOffsetY: event.clientY - rect.top,
    moved: false,
    isTouch: event.pointerType === "touch",
    touchPeekTimer: null,
    touchPeekActive: false,
    startScrollTop: boardEl.scrollTop,
    gestureMode: null
  };

  if (pointerContext.isTouch) {
    scheduleTouchPeek(pointerContext);
  }

  boardEl.setPointerCapture(event.pointerId);
}

function clearTouchPeek() {
  if (!touchPeekCardId) {
    return;
  }
  const peekEl = boardEl.querySelector(`.card[data-card-id="${touchPeekCardId}"]`);
  if (peekEl) {
    peekEl.classList.remove("touch-peek");
  }
  // Also clear any hover transforms applied for the touch peek
  clearHoverTransforms();
  touchPeekCardId = null;
}

function clearTouchPeekTimer(context) {
  if (!context || !context.touchPeekTimer) {
    return;
  }
  window.clearTimeout(context.touchPeekTimer);
  context.touchPeekTimer = null;
}

function scheduleTouchPeek(context) {
  clearTouchPeekTimer(context);
  context.touchPeekTimer = window.setTimeout(() => {
    if (pointerContext !== context || context.moved) {
      return;
    }
    const peekEl = boardEl.querySelector(`.card[data-card-id="${context.cardId}"]`);
    if (!peekEl) {
      return;
    }
    // Only apply touch-peek expansion for face-up cards
    if (peekEl.dataset.face === 'up') {
      clearTouchPeek();
      peekEl.classList.add("touch-peek");
      touchPeekCardId = context.cardId;
      context.touchPeekActive = true;
      // Apply the same hover expansion logic as mouse hover so touch-peek shows
      // the decaying spacing for subsequent cards.
      applyHoverTransforms(peekEl);
    }
  }, TOUCH_PEEK_DELAY_MS);
}

function onPointerMove(event) {
  if (!pointerContext || event.pointerId !== pointerContext.pointerId) {
    return;
  }

  if (pointerContext.isTouch && pointerContext.gestureMode === null) {
    const dx = event.clientX - pointerContext.startX;
    const dy = event.clientY - pointerContext.startY;
    if (Math.abs(dx) > TOUCH_MOVE_THRESHOLD || Math.abs(dy) > TOUCH_MOVE_THRESHOLD) {
      const boardOverflows = boardEl.scrollHeight > boardEl.clientHeight;
      const direction = window.spiderInteraction.classifyGestureDirection({ dx, dy });
      pointerContext.gestureMode = boardOverflows && direction === "vertical" ? "scroll" : "drag";
      if (pointerContext.gestureMode === "scroll") {
        clearTouchPeekTimer(pointerContext);
        if (pointerContext.touchPeekActive) {
          clearTouchPeek();
          pointerContext.touchPeekActive = false;
        }
      }
    }
  }

  if (pointerContext.gestureMode === "scroll") {
    boardEl.scrollTop = pointerContext.startScrollTop - (event.clientY - pointerContext.startY);
    return;
  }

  const wasDragging = pointerContext.moved;
  pointerContext.moved =
    pointerContext.moved ||
    window.spiderInteraction.classifyPointerAction({
      startX: pointerContext.startX,
      startY: pointerContext.startY,
      endX: event.clientX,
      endY: event.clientY,
      threshold: pointerContext.isTouch ? TOUCH_MOVE_THRESHOLD : 8
    }) === "drag";

  if (pointerContext.moved) {
    clearTouchPeekTimer(pointerContext);
    if (pointerContext.touchPeekActive) {
      clearTouchPeek();
      pointerContext.touchPeekActive = false;
    }
    if (!wasDragging) {
      startDragVisual(pointerContext.sourceColumn, pointerContext.startIndex, event.clientX, event.clientY);
    }
    positionDragGhost(event.clientX, event.clientY);
    updateDragHighlight(event.clientX, event.clientY);
  }
}

function onPointerUp(event) {
  if (!pointerContext || event.pointerId !== pointerContext.pointerId) {
    return;
  }

  const release = pointerContext;
  clearTouchPeekTimer(release);
  pointerContext = null;
  const releasedAfterTouchPeek = release.touchPeekActive;
  clearTouchPeek();
  boardEl.releasePointerCapture(event.pointerId);
  // Resolve the drop column from the drag's cached geometry before
  // endDragVisual() discards it, so the drop lands on the column that was
  // highlighted rather than on a second, independent hit-test.
  const dropHit = release.moved ? dragColumnAtPoint(event.clientX, event.clientY) : null;
  endDragVisual();

  if (release.gestureMode === "scroll") {
    return;
  }

  if (release.moved) {
    // On touch devices, small accidental drifts should be treated as taps.
    if (release.isTouch) {
      const dx = Math.abs(event.clientX - release.startX);
      const dy = Math.abs(event.clientY - release.startY);
      if (dx <= TOUCH_MOVE_THRESHOLD && dy <= TOUCH_MOVE_THRESHOLD) {
        onCardActivate(release.sourceColumn, release.startIndex);
        return;
      }
    }

    if (dropHit) {
      if (!isSameSuitDescendingRun(release.sourceColumn, release.startIndex)) {
        setStatusDetail("You cannot move this stack because it is not a continuous same-suit run.");
        return;
      }
      const move = {
        type: "MOVE",
        sourceColumn: release.sourceColumn,
        startIndex: release.startIndex,
        targetColumn: dropHit.index
      };
      try {
        applyMove(move);
      } catch {
        setStatusDetail("Illegal drag target.");
      }
    }
    return;
  }

  if (releasedAfterTouchPeek) {
    return;
  }

  onCardActivate(release.sourceColumn, release.startIndex);
}

function onPointerCancel(event) {
  if (!pointerContext || event.pointerId !== pointerContext.pointerId) {
    return;
  }
  clearTouchPeekTimer(pointerContext);
  clearTouchPeek();
  pointerContext = null;
  endDragVisual();
}

function bindKeyboard() {
  window.addEventListener("keydown", (event) => {
    // Guard against keyboard shortcuts while editing form controls.
    // Allow the browser to handle text input naturally in these cases.
    if (event.target.matches('input, textarea, select, [contenteditable="true"]')) {
      return;
    }

    // F11: toggle fullscreen
    if (event.key === 'F11') {
      try { event.preventDefault(); } catch (e) { void e; }
      toggleFullscreen();
      return;
    }

    // Don't dispatch game hotkeys while a modal dialog is open.
    if (document.querySelector('dialog[open]')) {
      return;
    }

    const action = window.spiderInteraction.keyboardActionFromEvent({
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey
    });

    if (action) {
      try { event.preventDefault(); } catch (e) { void e; }
    }

    if (action === "undo") {
      undoMove();
    } else if (action === "redo") {
      redoMove();
    } else if (action === "new_game") {
      confirmAndStartNewGame(getSeedForNewGame);
    } else if (action === "restart_seed") {
      confirmAndStartNewGame(activeSeed, { isRestart: true });
    } else if (action === "deal_stock") {
      handleDealStock();
    } else if (action === "hint") {
      showHint();
    }
  });
}

/**
 * Measures the actual rendered card dimensions and computes the optimal
 * card overlap so the tallest column fits within the board without scrolling.
 * Also syncs --card-display-width so stock/completion slots match board cards.
 *
 * Column height formula:
 *   height = downCount Ã— VISIBLE_DOWN_PX + (upCount âˆ’ 1) Ã— visibleUp + cardHeight
 *
 * Solving for the maximum visibleUp that keeps column â‰¤ availableHeight:
 *   visibleUp â‰¤ (availableHeight âˆ’ downCount Ã— VISIBLE_DOWN_PX âˆ’ cardHeight) / (upCount âˆ’ 1)
 *
 * We take the minimum across all columns (most constrained wins), then
 * clamp between [minVisible, defaultVisible].
 */
function optimizeCardSizing() {
  // When a history (undo/redo) transition is in progress we avoid
  // recomputing CSS sizing variables â€” this prevents subtle reflows that
  // can move run-preview elements during the transition.
  if (typeof document !== 'undefined' && document.body && document.body.classList.contains('history-transition')) {
    return;
  }
  if (!state || !state.columns) return;

  // --- Measure/compute card width using user-selected card size ---
  // Compute column width from the board inner area and apply a size
  // factor based on the `ui.cardSize` preference so users can choose
  // Small / Medium / Large card sizing.
  const numCols = state.columns.length || 10;
  // Board padding/gap, --card-min-width, and the overlay height are only
  // re-measured when invalidateSizingConstantsCache() has been called (on
  // resize / density-change) rather than on every render.
  if (!cachedSizingConstants) {
    const boardStyles = getComputedStyle(boardEl);
    const paddingLeft = parseFloat(boardStyles.paddingLeft) || 0;
    const paddingRight = parseFloat(boardStyles.paddingRight) || 0;
    const paddingTop = parseFloat(boardStyles.paddingTop) || 0;
    const paddingBottom = parseFloat(boardStyles.paddingBottom) || 0;
    const gapX = parseFloat(boardStyles.columnGap || boardStyles.gap) || 0;
    const rootStyles = getComputedStyle(document.documentElement);
    const minCard = parseFloat(rootStyles.getPropertyValue('--card-min-width')) || 52;

    // If the control overlay is positioned over the board, subtract its
    // height so the card sizing algorithm avoids overlapping the controls.
    let overlayHeightRaw = 0;
    try {
      if (bottomControlsEl) {
        // Force reflow to ensure CSS changes (e.g. density) have been
        // applied before measuring the element's rendered height. Only
        // happens when this cache is (re)built, not on every render.
        void bottomControlsEl.offsetHeight;
        overlayHeightRaw = bottomControlsEl.getBoundingClientRect().height;
      }
    } catch (e) { void e; overlayHeightRaw = 0; }

    cachedSizingConstants = { paddingLeft, paddingRight, paddingTop, paddingBottom, gapX, minCard, overlayHeightRaw };
  }
  const { paddingLeft, paddingRight, paddingTop, paddingBottom, gapX, minCard, overlayHeightRaw } = cachedSizingConstants;

  const boardInner = Math.max(0, boardEl.clientWidth - paddingLeft - paddingRight);
  const gaps = Math.max(0, (numCols - 1) * gapX);
  const colWidth = (boardInner - gaps) / numCols;
  const cardSizePref = (userPreferences && userPreferences.ui && userPreferences.ui.cardSize) || 'medium';
  const densityPref = (userPreferences && userPreferences.ui && userPreferences.ui.density) || 'normal';
  let sizeFactor = 0.88; // default (medium)
  if (cardSizePref === 'large') {
    sizeFactor = 1.00;
  } else if (cardSizePref === 'medium') {
    sizeFactor = 0.88;
  } else if (cardSizePref === 'small') {
    sizeFactor = 0.72;
  }
  // Side Rails already spends ~2 rails of width on the gutters, and has the
  // full window height for the columns, so use (nearly) the whole column for
  // the card instead of leaving the classic in-column breathing room, which
  // showed up as tinted board gutters.
  const sideRails = isSideRailsActive();
  if (sideRails) {
    sizeFactor = Math.min(1, sizeFactor + 0.18);
  }
  let cardWidth = Math.max(minCard, Math.round(colWidth * sizeFactor));
  // Reused by getCardDimensions()/getVisibleCardOffsets() later in the same
  // render pass (and until sizing changes again) to avoid re-reading
  // --card-display-width via getComputedStyle().
  cachedCardWidth = cardWidth;

  const cardHeight = cardWidth * (250 / 180);

  // Available vertical space inside the board element.
  const boardPad = paddingTop + paddingBottom;
  const overlayHeight = bottomControlsEl ? Math.ceil(overlayHeightRaw) + 8 : 0; // small margin
  const availableHeight = Math.max(0, boardEl.clientHeight - boardPad - overlayHeight);

  // Build a sizing signature bucketed to STACK_SIZING_STEP so that overlap
  // only changes at coarse depth intervals, not on every single move.
  const maxTotalCards = Math.max(0, ...state.columns.map((col) => {
    const d = Array.isArray(col.down) ? col.down.length : 0;
    const u = Array.isArray(col.up)   ? col.up.length   : 0;
    return d + u;
  }));
  const bucketedTotal = Math.max(1, Math.ceil(maxTotalCards / STACK_SIZING_STEP) * STACK_SIZING_STEP);

  // Computed up front (rather than after the signature check) because in
  // Side Rails the fan fills the board height, so the overlap depends on
  // every column's (bucketed) depth, not just the deepest one, and has to be
  // part of the signature. Classic keeps its original deepest-column bucket.
  const overlapUp = availableHeight > cardHeight
    ? computeOverlapUp(cardHeight, availableHeight, densityPref, sideRails)
    : null;

  const sizingSignature = [
    Math.round(cardWidth),
    Math.round(availableHeight),
    bucketedTotal,
    stackingMode,
    maxFaceUpCards,
    densityPref,
    sideRails ? overlapUp : ''
  ].join('|');
  if (sizingSignature === lastSizingSignature) return;
  lastSizingSignature = sizingSignature;

  document.documentElement.style.setProperty('--card-display-width', `${Math.round(cardWidth)}px`);
  const usedWidth = (numCols * cardWidth) + gaps;
  const leftGapWidth = Math.max(0, Math.round((boardInner - usedWidth) + paddingLeft));
  const leftGapBuffer = 16;
  // Tint only occupies half of the out-of-bounds area so visual weight
  // is balanced on each side after splitting. Keep a small buffer to
  // avoid the tint touching the inner board edge.
  const leftGapTintWidth = Math.max(0, Math.round((leftGapWidth - leftGapBuffer) / 2));
  document.documentElement.style.setProperty('--board-left-gap-width', `${leftGapWidth}px`);
  document.documentElement.style.setProperty('--board-left-gap-tint-width', `${leftGapTintWidth}px`);
  // Compute right-side gap as symmetric counterpart so tinting can be mirrored
  const rightGapWidth = Math.max(0, Math.round((boardInner - usedWidth) + paddingRight));
  const rightGapBuffer = 16;
  const rightGapTintWidth = Math.max(0, Math.round((rightGapWidth - rightGapBuffer) / 2));
  document.documentElement.style.setProperty('--board-right-gap-width', `${rightGapWidth}px`);
  document.documentElement.style.setProperty('--board-right-gap-tint-width', `${rightGapTintWidth}px`);
  
  // Keep the top-lane "mini" card sizes in sync with the board card size so
  // stock / run placeholders scale with the viewport. Historically these
  // used fixed CSS vars (--lane-card-width) which caused the placeholders to
  // remain a static pixel size even when the board reflowed (fullscreen,
  // window resize). Calculate a lane width proportionally and clamp to the
  // configured minimum.
  try {
    // Maintain the ratio between lane-card-width and card-display-width.
    // Reduce the factor to make deal/run placeholders noticeably smaller
    // so the main board gains more vertical space for long stacks.
    const laneFactor = 0.60;
    const laneCardWidth = Math.max(minCard, Math.round(cardWidth * laneFactor));
    document.documentElement.style.setProperty('--lane-card-width', `${laneCardWidth}px`);

    // Update derived mini sizes explicitly so CSS calc() doesn't need to wait
    // for recomputation on some browsers â€” keep values stable and predictable.
    document.documentElement.style.setProperty('--stock-card-width', `${Math.round(laneCardWidth * 1.25)}px`);
    document.documentElement.style.setProperty('--run-slot-width', `${Math.round(laneCardWidth * 1.25)}px`);
  } catch (e) {
    // If sizing fails for any reason, we don't want the whole function to fail.
    console.warn('Failed to sync lane/stock/run sizing:', e);
  }
  if (availableHeight <= cardHeight) return;

  document.documentElement.style.setProperty('--card-overlap-up', `${overlapUp}px`);

  // Face-down cards: fixed small strip (enough to count, not more).
  const maxAllowedOverlapDown = Math.max(0, Math.round(cardHeight - 6));
  const overlapDown = Math.min(Math.round(cardHeight - VISIBLE_DOWN_PX), maxAllowedOverlapDown);
  document.documentElement.style.setProperty('--card-overlap-down', `${overlapDown}px`);

  // These vars change here whenever the sizing signature changes (e.g. a
  // column crosses a stack-depth bucket during play), independently of
  // invalidateSizingConstantsCache(). Keep the cached copy in sync so
  // getVisibleCardOffsets()/applyHoverTransforms() don't read a stale value.
  if (cachedFisheyeConstants) {
    cachedFisheyeConstants.overlapUp = overlapUp;
    cachedFisheyeConstants.overlapDown = overlapDown;
  }
}

// Mirrors the styles.css media query: Side Rails falls back to the Classic
// layout below 900px even when it's the selected layout mode.
function isSideRailsActive() {
  return (document.documentElement.dataset.layoutMode || 'classic') === 'side-rails'
    && window.matchMedia('(min-width: 900px)').matches;
}

// Overlap (px) between consecutive face-up cards: the preset visible strip,
// shrunk until the most constraining column fits the board height. In Side
// Rails the strip also grows up to SIDE_RAILS_MAX_VISIBLE_RATIO to fill the
// full-height board, with each column's depth rounded up to the next
// STACK_SIZING_STEP so a few more cards fit before the fan re-tightens.
function computeOverlapUp(cardHeight, availableHeight, densityPref, sideRails) {
  // Default visible strip for face-up cards. Allow user preference to bias
  // the default visible ratio via stackingMode / preferences (compact|normal|expanded).
  let defaultRatio = COMPACT_VISIBLE_RATIO;
  const overlapPref = stackingMode || (userPreferences && userPreferences.board && userPreferences.board.cardOverlapMode) || 'compact';
  // Increase the visible portion for each stacking preset so suits and top
  // labels are much easier to see. 'expanded' shows the most of each card.
  if (overlapPref === 'expanded') {
    defaultRatio = 0.32;
  } else if (overlapPref === 'normal') {
    defaultRatio = 0.22;
  } else {
    defaultRatio = COMPACT_VISIBLE_RATIO;
  }
  // Density should visibly change stack compactness: compact reveals less,
  // large reveals more, normal stays neutral.
  const compactDensityScale = 0.58;
  const largeDensityScale = 1.34;
  const normalDensityScale = (compactDensityScale + largeDensityScale) / 2;
  let densityScale = normalDensityScale;
  if (densityPref === 'compact') {
    densityScale = compactDensityScale;
  } else if (densityPref === 'large') {
    densityScale = largeDensityScale;
  }

  let defaultVisibleUp = cardHeight * defaultRatio * densityScale;
  if (sideRails) {
    defaultVisibleUp = Math.max(defaultVisibleUp, cardHeight * SIDE_RAILS_MAX_VISIBLE_RATIO);
  }
  const minVisiblePx = Math.max(10, Math.round(ABSOLUTE_MIN_VISIBLE_PX * densityScale));
  // Hard legibility floor (not scaled by density) keeps the rank+suit index
  // visible even in the most compressed columns.
  const suitLegibleFloor = Math.round(cardHeight * SUIT_INDEX_VISIBLE_RATIO);
  const minVisibleUp = Math.max(suitLegibleFloor, minVisiblePx, cardHeight * MIN_VISIBLE_UP_RATIO * densityScale);

  // Find the column that most tightly constrains visibleUp.
  let maxAllowedVisibleUp = defaultVisibleUp;

  for (const col of state.columns) {
    const downCount = Array.isArray(col.down) ? col.down.length : 0;
    let upCount     = Array.isArray(col.up)   ? col.up.length   : 0;
    if (typeof maxFaceUpCards === 'number' && maxFaceUpCards > 0) {
      upCount = Math.min(upCount, maxFaceUpCards);
    }
    if (upCount <= 1) continue; // single or empty up-stack: not a constraint
    if (sideRails) {
      upCount = Math.ceil(upCount / STACK_SIZING_STEP) * STACK_SIZING_STEP;
    }

    // Space available for the (upCount âˆ’ 1) inter-card gaps in this column.
    const fixedHeight = downCount * VISIBLE_DOWN_PX + cardHeight;
    const spaceForGaps = availableHeight - fixedHeight;
    if (spaceForGaps <= 0) {
      // Pathologically deep column â€” clamp to absolute minimum.
      maxAllowedVisibleUp = minVisibleUp;
      break;
    }
    const columnLimit = spaceForGaps / (upCount - 1);
    if (columnLimit < maxAllowedVisibleUp) {
      maxAllowedVisibleUp = columnLimit;
    }
  }

  const visibleUp = Math.max(minVisibleUp, maxAllowedVisibleUp);
  return Math.max(0, Math.round(cardHeight - visibleUp));
}

let resizeTimeout = null;

function handleWindowResize() {
  if (resizeTimeout) {
    window.clearTimeout(resizeTimeout);
  }
  resizeTimeout = window.setTimeout(() => {
    invalidateSizingConstantsCache();
    optimizeCardSizing();
    // reposition overlay after sizing changes
    positionBottomControls();
  }, 150);
}

function positionBottomControls() {
  if (!bottomControlsEl || !boardEl) return;
  // When Side Rails is active (>= 900px) the controls are laid out declaratively by the CSS
  // grid (see styles.css) as part of the rails, not floated over the board,
  // so skip the overlay math entirely and clear any stale left/top/width
  // left over from a previous Classic-mode measurement.
  if (isSideRailsActive()) {
    bottomControlsEl.style.removeProperty('left');
    bottomControlsEl.style.removeProperty('top');
    bottomControlsEl.style.removeProperty('width');
    return;
  }
  // Board/overlay geometry only changes on resize or a density change (both
  // invalidate this cache via invalidateSizingConstantsCache()), so avoid
  // re-measuring with three getBoundingClientRect() calls on every render.
  if (!cachedBottomControlsPosition) {
    const container = document.querySelector('.table-shell');
    if (!container) return;
    const boardRect = boardEl.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    const overlayRect = bottomControlsEl.getBoundingClientRect();

    // Compute left/top relative to .table-shell so the overlay visually sits
    // inside the board area with a small margin.
    const left = Math.max(12, boardRect.left - containerRect.left + 12);
    const top = Math.max(12, boardRect.top - containerRect.top + boardRect.height - overlayRect.height - 12);
    const width = Math.max(260, boardRect.width - 24);

    cachedBottomControlsPosition = { left: `${left}px`, top: `${top}px`, width: `${width}px` };
  }

  bottomControlsEl.style.left = cachedBottomControlsPosition.left;
  bottomControlsEl.style.top = cachedBottomControlsPosition.top;
  bottomControlsEl.style.width = cachedBottomControlsPosition.width;
}


// ---------------------------------------------------------------------------
// Keyed reconciliation helpers (Issue #1)
// ---------------------------------------------------------------------------

/**
 * Return an existing cached card element for the given card, creating one if
 * necessary.  Re-uses the same DOM node across renders so images/art are not
 * re-decoded and layout thrashing is minimised.
 *
 * Callers are responsible for updating positional dataset attributes
 * (data-column, data-index) and adding transient CSS classes (selected,
 * hint-target, â€¦) after this call.
 */
function getOrCreateCardEl(card, isFaceDown) {
  const targetFace = isFaceDown ? 'down' : 'up';
  let cardEl = cardNodeCache.get(card.id);

  if (!cardEl) {
    // First time we see this card â€” create a fresh element.
    cardEl = document.createElement('div');
    cardEl.className = 'card';
    cardEl.dataset.cardId = card.id;
    cardEl.dataset.rank = String(card.rank);
    cardEl.dataset.suit = card.suit;
    cardEl.dataset.label = cardFullLabel(card);
    cardEl.dataset.face = targetFace;
    if (shouldUseDeferredArt(isFaceDown)) {
      cardEl.classList.add('pending-art');
    } else {
      cardEl.innerHTML = cardSvgMarkup(card, isFaceDown);
    }
    applyCardArt(cardEl, card, isFaceDown);
    const markSettled = (e) => {
      if (e.animationName === 'cardSettle') cardEl.classList.add('settled');
    };
    cardEl.addEventListener('animationend', markSettled);
    cardEl.addEventListener('animationcancel', markSettled);
    cardNodeCache.set(card.id, cardEl);
  } else if (cardEl.dataset.face !== targetFace) {
    // Card was flipped (face-down revealed as face-up) â€” regenerate content.
    cardEl.dataset.face = targetFace;
    cardEl.className = cardEl.classList.contains('settled') ? 'card settled' : 'card';
    // Replace only the art node to avoid clearing other transient DOM and
    // prevent a visual flash while new art loads.
    if (shouldUseDeferredArt(isFaceDown)) {
      cardEl.classList.add('pending-art');
      applyCardArt(cardEl, card, isFaceDown);
    } else {
      const tmp = document.createElement('div');
      tmp.innerHTML = cardSvgMarkup(card, isFaceDown);
      const svgNode = tmp.firstElementChild;
      const existing = cardEl.querySelector('.card-art');
      if (svgNode) {
        if (existing) existing.replaceWith(svgNode);
        else cardEl.appendChild(svgNode);
      }
    }
  } else {
    // Same face, same card â€” clear only transient state classes so we do
    // not restart the base `card` animation or remove deferred-art state.
    // Keep persistent classes like `pending-art` or any animation-related
    // markers that should survive a simple re-render.
    cardEl.classList.remove('selected', 'hint-target', 'touch-peek', 'dragging-source', 'motion-animating');
    // Ensure base `card` class exists (defensive)
    if (!cardEl.classList.contains('card')) cardEl.classList.add('card');
  }

  return cardEl;
}

/**
 * Ensure the board contains exactly `count` stable column elements,
 * (re-)creating them only when the column count changes.
 */
function ensureBoardColumns(count) {
  if (boardColumnEls && boardColumnEls.length === count) return;

  boardEl.innerHTML = '';
  boardColumnEls = [];
  for (let i = 0; i < count; i += 1) {
    const colEl = document.createElement('div');
    colEl.className = 'column';
    colEl.dataset.column = String(i);
    colEl.setAttribute('role', 'group');
    colEl.setAttribute('aria-label', `Column ${i + 1}`);
    boardEl.appendChild(colEl);
    boardColumnEls.push(colEl);
  }
}

function ensureRunSlots(count = 8) {
  if (runSlotEls && runSlotEls.length === count) return;
  runSlotEls = [];
  // Create stable slot elements once and reuse them across renders.
  completeRunSlotsEl.innerHTML = '';
  for (let i = 0; i < count; i += 1) {
    const slot = document.createElement('div');
    slot.className = 'run-slot';
    slot.dataset.slotIndex = String(i);
    // Track which completed card id is currently rendered here to avoid
    // unnecessary DOM updates that restart animations.
    slot.dataset.completedCardId = '';
    completeRunSlotsEl.appendChild(slot);
    runSlotEls.push(slot);
  }
}

function freezeRunSlots() {
  try {
    ensureRunSlots(8);
    // If an overlay already exists, avoid creating another.
    if (runSlotFreezeOverlay) return;

    const overlay = document.createElement('div');
    overlay.className = 'run-slot-freeze-overlay';
    overlay.style.position = 'fixed';
    overlay.style.left = '0';
    overlay.style.top = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.pointerEvents = 'none';
    overlay.style.zIndex = '10';
    document.body.appendChild(overlay);
    runSlotFreezeOverlay = overlay;

    for (const slot of runSlotEls) {
      const rect = slot.getBoundingClientRect();
      // Create a visual clone to freeze in the overlay while keeping the
      // original slot in the flow so layout doesn't collapse.
      const clone = slot.cloneNode(true);
      clone.dataset._frozenClone = '1';
      clone.style.position = 'fixed';
      // Round coordinates to avoid sub-pixel jitter across frames
      const left = Math.round(rect.left);
      const top = Math.round(rect.top);
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      clone.style.left = `${left}px`;
      clone.style.top = `${top}px`;
      clone.style.width = `${width}px`;
      clone.style.height = `${height}px`;
      clone.style.pointerEvents = 'none';
      clone.style.margin = '0';
      clone.style.willChange = 'transform, left, top';
      clone.style.zIndex = '10';

      // Disable animations and transitions on the clone and its children so
      // it remains visually static while the real slot animates in the DOM.
      try {
        clone.style.animation = 'none';
        clone.style.transition = 'none';
        const descendants = clone.querySelectorAll('*');
        for (const d of descendants) {
          d.style.animation = 'none';
          d.style.transition = 'none';
          // Remove dynamic classes that trigger animations
          d.classList.remove('run-slot-incoming', 'run-slot-landed', 'receiving-complete');
        }
        // Also sanitize root clone classes
        clone.classList.remove('run-slot-landed', 'receiving-complete');
      } catch (e) { void e; }

      overlay.appendChild(clone);

      // Hide original visuals but keep layout space so the header/stats stay
      // stable during the transition.
      slot.dataset._frozen = '1';
      slot.style.visibility = 'hidden';
    }
  } catch (e) { void e; }
}

function unfreezeRunSlots() {
  try {
    // Remove overlay clones
    if (runSlotFreezeOverlay) {
      runSlotFreezeOverlay.remove();
      runSlotFreezeOverlay = null;
    }

    if (!runSlotEls) return;
    for (const slot of runSlotEls) {
      if (!slot || slot.dataset._frozen !== '1') continue;
      delete slot.dataset._frozen;
      slot.style.visibility = '';
      // Clear any leftover inline styles from earlier attempts
      slot.style.position = '';
      slot.style.left = '';
      slot.style.top = '';
      slot.style.width = '';
      slot.style.height = '';
      slot.style.zIndex = '';
      slot.style.pointerEvents = '';
      slot.style.willChange = '';
    }
  } catch (e) { void e; }
}

// Reconcile DOM children to match `newChildren` with minimal moves.
// This avoids removing/recreating nodes which can restart CSS animations
// and cause visible flicker during undo/redo.
function reconcileChildren(parentEl, newChildren) {
  if (!parentEl) return;
  // Quick path: if lengths and ordering already match, do nothing.
  const existing = parentEl.children;
  if (existing.length === newChildren.length) {
    let identical = true;
    for (let i = 0; i < newChildren.length; i += 1) {
      if (existing[i] !== newChildren[i]) { identical = false; break; }
    }
    if (identical) return;
  }

  // Insert or move nodes into the correct position.
  for (let i = 0; i < newChildren.length; i += 1) {
    const desired = newChildren[i];
    const current = parentEl.children[i];
    if (current === desired) continue;
    parentEl.insertBefore(desired, current || null);
  }

  // Remove any trailing nodes that are no longer desired.
  while (parentEl.children.length > newChildren.length) {
    parentEl.removeChild(parentEl.lastElementChild);
  }
}

// ---------------------------------------------------------------------------

function render() {
  // Every state change (move, undo, redo, restore) renders, so keep the clock
  // in step here: undoing out of a lost/won state must restart the tick.
  syncTimerToWindowState();

  // Set CSS overlap variables BEFORE touching the DOM so the browser never
  // paints a frame with stale sizing â€” this eliminates the jitter/scroll flash.
  optimizeCardSizing();

  renderTopLane();

  document.body.classList.toggle("celebrate", state.status === "won");
  if (state.status === 'won') debugLog('[debug] render: celebrate class applied');

  // Fallback: if the game is won but no pending victory animation was
  // recorded (possible race where handleCompletion ran earlier and didn't
  // set the pending object), prepare a pendingVictoryReturnAnimation so
  // the celebration flyers will run during the next animation frame.
  try {
    if (state.status === 'won' && !pendingVictoryReturnAnimation && !victoryReturnAnimationRunning && !isReducedMotionPreferred()) {
        if (!victoryAnimationRequested) {
          pendingVictoryInfo = {
            completedRunCards: (state.completedRunCards || []).slice(0, 8),
            options: { runCardCount: COMPLETION_RUN_CARD_COUNT }
          };
          victoryAnimationRequested = true;
          debugLog('[debug] render set pendingVictoryInfo fallback', { len: (state.completedRunCards||[]).length });
        }
    }
  } catch (e) { void e; }

  ensureBoardColumns(state.columns.length);

  state.columns.forEach((column, columnIndex) => {
    const columnEl = boardColumnEls[columnIndex];
    columnEl.classList.remove('hint-target-empty');

    const newChildren = [];

    column.down.forEach((card, downIndex) => {
      const cardEl = getOrCreateCardEl(card, true);
      cardEl.dataset.column = String(columnIndex);
      cardEl.dataset.index = String(downIndex);
      newChildren.push(cardEl);
    });

    let hintRunEl = null;

    column.up.forEach((card, upIndex) => {
      if (
        hintPreview &&
        hintPreview.sourceColumn === columnIndex &&
        upIndex === hintPreview.startIndex
      ) {
        hintRunEl = document.createElement("div");
        hintRunEl.className = "card-run hint-source-set";
        newChildren.push(hintRunEl);
      }

      const cardEl = getOrCreateCardEl(card, false);
      cardEl.dataset.column = String(columnIndex);
      cardEl.dataset.index = String(upIndex);

      if (
        selection &&
        selection.sourceColumn === columnIndex &&
        upIndex >= selection.startIndex
      ) {
        cardEl.classList.add("selected");
      }

      if (hintRunEl) {
        hintRunEl.appendChild(cardEl);
      } else {
        newChildren.push(cardEl);
      }
    });

    // Hint target: highlight the topmost card (or mark empty column)
    if (hintPreview && hintPreview.targetColumn === columnIndex) {
      const lastChild = newChildren.length ? newChildren[newChildren.length - 1] : null;
      let topCardEl = null;
      if (lastChild) {
        if (lastChild.classList && lastChild.classList.contains('card')) {
          topCardEl = lastChild;
        } else if (lastChild.classList && lastChild.classList.contains('card-run') && lastChild.lastElementChild) {
          topCardEl = lastChild.lastElementChild;
        }
      }
      if (topCardEl) {
        topCardEl.classList.add('hint-target');
      } else {
        columnEl.classList.add('hint-target-empty');
      }
    }

    // Reconcile existing DOM children with the desired set to avoid
    // mass-removal/recreation which can restart animations and cause flicker.
    reconcileChildren(columnEl, newChildren);
  });

  updateElapsedDisplay(true);
  if (statChipScoreValueEl) statChipScoreValueEl.textContent = String(state.score);
  if (statChipMovesValueEl) statChipMovesValueEl.textContent = String(state.moves);
  if (statChipRunsValueEl) statChipRunsValueEl.textContent = `${state.completedRuns}/8`;

  updateAutoFinishControl();

  window.requestAnimationFrame(playPendingAnimations);
  // Position overlay controls so they sit visually inside the board area.
  try { positionBottomControls(); } catch (e) { void e; }
  revealTable();
}

// index.html starts the table hidden, because the controls are only positioned
// once preferences and the saved game have loaded.
function revealTable() {
  document.querySelector('.table-shell')?.removeAttribute('data-booting');
}

function updateSuitBadge() {
  const badgeEl = document.getElementById('suitBadge');
  if (!badgeEl || !state) return;
  const mode = state.mode || Number(modeSelectEl.value);
  badgeEl.textContent = mode === 1 ? '1 Suit' : `${mode} Suits`;
}

function renderTopLane() {
  const dealCount = state.stockDeals.length;
  const stackVisible = Math.min(dealCount, 5);
  const { cardWidth } = getCardDimensions();
  const stackOffset = Math.round(cardWidth * 0.08);
  // The left rail is only a little wider than the stock card, so a
  // horizontal fan would spill into the board; fan downwards instead.
  const vertical = isSideRailsActive();
  stockStackEl.style.height = vertical
    ? `calc(var(--stock-card-width) * 250 / 180 + ${Math.max(0, stackVisible - 1) * stackOffset}px)`
    : '';
  if (stockCountEl) {
    stockCountEl.textContent = dealCount === 1 ? '1 deal left' : `${dealCount} deals left`;
  }
  // Rebuilding the backs means fresh card art each time, so only do it when
  // the pile's look changes (a deal, a resize, or new card art).
  const stockKey = `${stackVisible}|${stackOffset}|${vertical}|${CARD_BACK_SET}|${stockArtGeneration}`;
  if (stockKey !== lastStockKey) {
    lastStockKey = stockKey;
    const stockChildren = [];
    for (let i = 0; i < stackVisible; i += 1) {
      const back = document.createElement("div");
      back.className = "card-back-mini";
      back.style.left = vertical ? `0px` : `${i * stackOffset}px`;
      back.style.top = vertical ? `${i * stackOffset}px` : `0px`;
      const dummyBack = { id: `stock-back-${i}` };
      if (shouldUseDeferredArt(true)) {
        back.classList.add('pending-art');
        applyCardArt(back, dummyBack, true);
      } else {
        back.innerHTML = cardSvgMarkup(dummyBack, true);
      }
      stockChildren.push(back);
    }
    reconcileChildren(stockStackEl, stockChildren);
  }

  const completedRunCards = state.completedRunCards || [];
  // Ensure there are stable slot elements to update in-place. This avoids
  // recreating the DOM nodes every render which restarts the `card` settle
  // animation on the preview ace and causes visual movement.
  ensureRunSlots(8);
  for (let i = 0; i < 8; i += 1) {
    const slot = runSlotEls[i];
    const completedCard = completedRunCards[i];
    const prevId = slot.dataset.completedCardId || '';
    if (completedCard) {
      slot.classList.add('complete');
      slot.setAttribute('aria-label', `Completed run ${i + 1}: ${cardFullLabel(completedCard)}`);
      // If the same completed card is already rendered in this slot, leave it
      // untouched to avoid restarting animations. Otherwise replace the inner
      // preview content with a fresh preview node.
      if (String(prevId) !== String(completedCard.id)) {
        slot.dataset.completedCardId = String(completedCard.id);
        slot.replaceChildren(createCompletedRunPreview(completedCard));
      }
    } else if (i < state.completedRuns) {
      slot.classList.add('complete');
      slot.dataset.completedCardId = '';
      slot.classList.remove('receiving-complete', 'run-slot-landed');
      slot.textContent = 'K-A';
    } else {
      slot.classList.remove('complete');
      slot.dataset.completedCardId = '';
      slot.classList.remove('receiving-complete', 'run-slot-landed');
      slot.replaceChildren();
    }
  }
}

function updateFullscreenButtonState() {
  (async () => {
    let inFullscreen = Boolean(document.fullscreenElement);
    let isMaximized = false;
    let isFullScreen = false;
    try {
      if (window.spiderApi && window.spiderApi.getWindowState) {
        const st = await window.spiderApi.getWindowState();
        isMaximized = Boolean(st && st.isMaximized);
        isFullScreen = Boolean(st && st.isFullScreen);
        inFullscreen = isFullScreen || Boolean(document.fullscreenElement);
      } else {
        inFullscreen = Boolean(document.fullscreenElement);
      }
    } catch (e) {
      inFullscreen = Boolean(document.fullscreenElement);
    }

    document.body.classList.toggle("fullscreen-active", inFullscreen);
    if (!fullscreenButtonEl) return;
    const iconHost = fullscreenButtonEl.querySelector('.btn-icon');
    const expandSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
    const collapseSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3M16 3v3a2 2 0 0 0 2 2h3M3 16h3a2 2 0 0 1 2 2v3M21 16h-3a2 2 0 0 0-2 2v3"/></svg>';
    const maximizeSvg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="1" ry="1"/></svg>';

    // Display order: normal -> maximized -> fullscreen
    // Icon mapping: normal => maximize icon, maximized => enter-fullscreen (expand), fullscreen => collapse (exit)
    let iconHtml = maximizeSvg;
    if (isFullScreen) iconHtml = collapseSvg;
    else if (isMaximized) iconHtml = expandSvg;

    if (iconHost) {
      iconHost.innerHTML = iconHtml;
    } else {
      fullscreenButtonEl.textContent = isFullScreen ? "Exit" : (isMaximized ? "Full" : "Max");
    }
    const aria = isFullScreen ? "Exit fullscreen" : (isMaximized ? "Enter fullscreen" : "Maximize window");
    fullscreenButtonEl.setAttribute("aria-label", aria);
    fullscreenButtonEl.title = aria;
  })();
}

async function toggleFullscreen() {
  try {
    if (window.spiderApi && window.spiderApi.getWindowState && window.spiderApi.setWindowState) {
      const st = await window.spiderApi.getWindowState();
      const isMax = Boolean(st && st.isMaximized);
      const isFull = Boolean(st && st.isFullScreen);
      if (isFull) {
        // fullscreen -> restore windowed
        await window.spiderApi.setWindowState({ state: 'restore' });
      } else if (isMax) {
        // maximized -> enter native fullscreen
        await window.spiderApi.setWindowState({ state: 'fullscreen' });
      } else {
        // windowed -> maximize
        await window.spiderApi.setWindowState({ state: 'maximize' });
      }
    } else {
      // Fallback: use HTML fullscreen API
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    }
  } catch (err) {
    setStatusDetail("Fullscreen is unavailable on this system.");
  } finally {
    // Update UI shortly after the OS/window state change completes
    setTimeout(() => {
      try { updateFullscreenButtonState(); } catch (_e) { void _e; }
    }, 120);
  }
}

// Whether leaving the current deal now (new game, or restart if isRestart)
// would record an abandon loss.
function willAbandonRecordLoss(isRestart) {
  return shouldRecordAbandonLoss({
    isRestart,
    status: state.status,
    moves: state.moves,
    playedBeforeRestart: dealPlayedBeforeRestart,
    completionRecorded,
    lossRecordedForDeal,
    alreadyWon: recordedSeeds.has(`${state.mode}:${activeSeed}`)
  });
}

function isGameActive() {
  return state && state.status === "in_progress" && state.moves > 0;
}

function confirmAndStartNewGame(seed, options?: { isRestart?: boolean; skipConfirm?: boolean }) {
  if (newGameInFlight) {
    return false;
  }
  const isRestart = !!(options && options.isRestart);
  const willRecordLoss = !!state && willAbandonRecordLoss(isRestart);
  if (
    !(options && options.skipConfirm) &&
    userPreferences &&
    userPreferences.accessibility.confirmNewGame &&
    (isGameActive() || willRecordLoss)
  ) {
    const ok = window.confirm(
      isRestart
        ? "Restart this deal? Your current progress will be lost."
        : willRecordLoss
          ? "Start a new game? Your current game will be recorded as a loss."
          : "Start a new game? Your current progress will be lost."
    );
    if (!ok) return false;
  }
  // Start new game and surface any errors to the user rather than failing silently.
  try {
    // startNewGame is async; handle rejections explicitly.
    const p = startNewGame(seed, options);
    if (p && typeof p.catch === 'function') {
      p.catch((err) => {
        console.error('Failed to start new game:', err);
        try { window.alert('Failed to start new game: ' + (err && err.message ? err.message : String(err))); } catch (e) { void e; }
      });
    }
  } catch (err) {
    console.error('Failed to start new game (sync):', err);
    try { window.alert('Failed to start new game: ' + (err && err.message ? err.message : String(err))); } catch (e) { void e; }
  }
  return true;
}

async function maybePromptNewGameAfterRestore() {
  debugLog('[debug] maybePromptNewGameAfterRestore invoked, state:', state && state.status);
  if (!state || state.status !== 'won') {
    debugLog('[debug] maybePromptNewGameAfterRestore early exit: state not won', state && state.status);
    return;
  }

  // Use an in-app dialog so users can pick the number of suits before
  // starting a new game and so starting is robust (with error handling).
  await showNewGamePrompt(
    'You completed your last game. Choose the number of suits for the next deal and start when ready.',
    String(modeSelectEl.value || state.mode || 1),
    'after restore'
  );
}

function bindRepeatableButton(buttonEl: HTMLButtonElement | null, onTrigger: () => void) {
  if (!buttonEl) {
    return;
  }
  const repeater = window.spiderInteraction.createHoldRepeater({
    onTrigger,
    shouldStop: () => newGameInFlight || Boolean(document.querySelector('dialog[open]'))
  });
  // The repeater lives in the preload world, so keep Event objects off the bridge.
  const stop = () => repeater.stop();

  buttonEl.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || !event.isPrimary) {
      return;
    }
    // Touch pointers are implicitly captured, which holds back pointerleave
    // until the finger lifts; release so sliding off the button stops the repeat.
    if (buttonEl.hasPointerCapture(event.pointerId)) {
      buttonEl.releasePointerCapture(event.pointerId);
    }
    repeater.start();
  });
  buttonEl.addEventListener("pointerup", stop);
  buttonEl.addEventListener("pointercancel", stop);
  buttonEl.addEventListener("pointerleave", stop);
  window.addEventListener("blur", stop);
  buttonEl.addEventListener("contextmenu", (event) => {
    event.preventDefault();
  });
  buttonEl.addEventListener("click", (event) => {
    // detail is 0 for keyboard-activated clicks
    if (repeater.shouldSuppressClick(event.detail !== 0)) {
      return;
    }
    onTrigger();
  });
}

function wireControls() {
  newGameButtonEl.addEventListener("click", () => confirmAndStartNewGame(getSeedForNewGame));
  restartButtonEl.addEventListener("click", () => confirmAndStartNewGame(activeSeed, { isRestart: true }));
  dealButtonEl.addEventListener("click", handleDealStock);
  bindRepeatableButton(undoButtonEl, undoMove);
  bindRepeatableButton(redoButtonEl, redoMove);
  hintButtonEl.addEventListener("click", showHint);
  autoFinishButtonEl?.addEventListener("click", startAutoFinish);
  statsButtonEl?.addEventListener("click", () => {
    if (!statsDialogEl) {
      return;
    }
    if (!statsDialogEl.open) {
      statsDialogEl.showModal();
    }
    if (statsDialogRenderFrame) {
      window.cancelAnimationFrame(statsDialogRenderFrame);
    }
    statsDialogRenderFrame = window.requestAnimationFrame(() => {
      statsDialogRenderFrame = 0;
      renderStatisticsDialog();
    });
  });
  statsDialogBodyEl?.addEventListener("click", (event) => {
    const tabButton = event.target.closest("[data-stats-tab]");
    if (!tabButton) {
      return;
    }
    const tabId = tabButton.dataset.statsTab || "overall";
    if (tabId === statsDialogActiveTab) {
      return;
    }
    statsDialogActiveTab = tabId;
    statsDialogRenderKey = "";
    renderStatisticsDialog();
  });
  if (clearStatsButtonEl) {
    clearStatsButtonEl.addEventListener('click', () => {
      try {
        const ok = window.confirm('Clear all statistics? This cannot be undone.');
        if (!ok) return;
        if (window.spiderProgression && window.spiderProgression.createDefaultProgression) {
          progressionState = window.spiderProgression.createDefaultProgression();
        } else {
          progressionState = {
            byMode: {
              1: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, currentWinStreak: 0, currentLossStreak: 0, bestWinStreak: 0, bestLossStreak: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } },
              2: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, currentWinStreak: 0, currentLossStreak: 0, bestWinStreak: 0, bestLossStreak: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } },
              4: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, currentWinStreak: 0, currentLossStreak: 0, bestWinStreak: 0, bestLossStreak: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } }
            },
            achievements: { wins10: false, wins100: false, elite95After20: false }
          };
        }
        // Clear recorded seed tracking; a loss-revert snapshot would restore
        // the pre-reset stats.
        lastLossRevertState = null;
        recordedSeeds.clear();
        recordedSeedsRevision++;
        persistProgression();
        queueSave();
        renderStatisticsDialog();
        setStatusDetail('Statistics cleared.');
      } catch (e) { void e; }
    });
  }
  if (fullscreenButtonEl) {
    fullscreenButtonEl.addEventListener("click", () => {
      toggleFullscreen();
    });
    document.addEventListener("fullscreenchange", updateFullscreenButtonState);
    window.addEventListener("resize", updateFullscreenButtonState);
    updateFullscreenButtonState();
  }
  stockPileEl.addEventListener("click", handleDealStock);
  // The app version is fixed for the process lifetime, so fetch it once for both dialogs
  window.spiderApi?.getAppVersion().then((v) => {
    for (const id of ['helpVersion', 'settingsVersion']) {
      const el = document.getElementById(id);
      if (el) el.textContent = `Version: ${v ?? 'unknown'}`;
    }
  });
  let helpAnalysisInFlight = false;
  helpButtonEl.addEventListener("click", () => {
    (async () => {
      const helpSeedEl = document.getElementById('helpSeed');
      const helpDifficultyEl = document.getElementById('helpDifficulty');
      const helpStatusEl = document.getElementById('helpStatus');
      if (helpSeedEl) {
        helpSeedEl.textContent = activeSeed ? `Seed: ${activeSeed}` : 'Seed: (not set)';
      }

      if (helpStatusEl) {
        helpStatusEl.textContent = statusDetailEl ? statusDetailEl.textContent : '';
      }
      const helpSeedInputEl = document.getElementById('helpSeedInput');
      if (helpSeedInputEl) helpSeedInputEl.value = activeSeed || '';

      if (helpDifficultyEl && currentWinnabilityAnalysis) {
        helpDifficultyEl.textContent = formatDifficultyLabel(currentWinnabilityAnalysis);
      }
      helpDialogEl.showModal();

      if (helpDifficultyEl && !currentWinnabilityAnalysis) {
        if (helpAnalysisInFlight) {
          helpDifficultyEl.textContent = 'Difficulty: analyzing...';
        } else if (window.spiderEngine && window.spiderEngine.analyzeWinnabilityAsync && activeSeed) {
          helpDifficultyEl.textContent = 'Difficulty: analyzing...';
          helpAnalysisInFlight = true;
          try {
            const analysis = await window.spiderEngine.analyzeWinnabilityAsync(Number(modeSelectEl.value), activeSeed);
            if (analysis) {
              currentWinnabilityAnalysis = analysis;
              helpDifficultyEl.textContent = formatDifficultyLabel(analysis);
            } else {
              helpDifficultyEl.textContent = 'Difficulty: unknown';
            }
          } catch (err) {
            console.warn('help analyze failed', err);
            helpDifficultyEl.textContent = 'Difficulty: unknown';
          } finally {
            helpAnalysisInFlight = false;
          }
        } else {
          helpDifficultyEl.textContent = 'Difficulty: unknown';
        }
      }
    })();
  });

  // "Play a specific seed" control in the help dialog: lets the user paste a
  // seed (e.g. one flagged by the rate-seeds CLI) and deal that exact game
  // using the currently selected suit count.
  {
    const helpPlaySeedButtonEl = document.getElementById('helpPlaySeedButton');
    const helpSeedInputEl = document.getElementById('helpSeedInput');
    const playEnteredSeed = () => {
      const seed = helpSeedInputEl && helpSeedInputEl.value ? String(helpSeedInputEl.value).trim() : '';
      if (!seed) return;
      try { helpDialogEl.close(); } catch (e) { void e; }
      confirmAndStartNewGame(seed);
    };
    if (helpPlaySeedButtonEl) helpPlaySeedButtonEl.addEventListener('click', playEnteredSeed);
    if (helpSeedInputEl) {
      helpSeedInputEl.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); playEnteredSeed(); }
      });
    }
  }
  if (exitButtonEl) {
    exitButtonEl.addEventListener('click', () => {
      try {
        if (window.spiderApi && typeof window.spiderApi.exitApp === 'function') {
          window.spiderApi.exitApp();
        }
      } catch (e) { void e; }
    });
  }

  // Dev: temporary test button to play victory animations without finishing a game
  // Hide this control when the app is packaged (show only for development runs)
  (async () => {
    try {
      if (devTestVictoryButtonEl && window.spiderApi && typeof window.spiderApi.getIsPackaged === 'function') {
        const isPackaged = await window.spiderApi.getIsPackaged();
        if (isPackaged === true) {
          devTestVictoryButtonEl.style.display = 'none';
        } else if (isPackaged === false) {
          devTestVictoryButtonEl.style.display = '';
        }
      }
    } catch (e) { void e; }
  })();
  if (devTestVictoryButtonEl) {
    devTestVictoryButtonEl.addEventListener('click', () => {
      // Dev preview of the victory celebration (flyers removed afterwards so it
      // can be replayed). Uses the live completed runs when available.
      const completed = (state && Array.isArray(state.completedRunCards) && state.completedRunCards.length >= 8)
        ? state.completedRunCards.slice(0, 8)
        : generateDevCompletedRunCards(8);

      try { setStatusDetail('Dev: Showing victory celebration.'); } catch (e) { void e; }

      try {
        playVictoryBurst();
        playCelebration(completed, { dev: true, runCardCount: COMPLETION_RUN_CARD_COUNT });
      } catch (e) { console.warn('Dev victory play failed', e); }
    });
  }

}
function createDragGhost(sourceColumn, startIndex) {
  const col = state.columns[sourceColumn];
  const cards = col.up.slice(startIndex);
  const ghost = document.createElement('div');
  ghost.className = 'drag-ghost';
  cards.forEach((card) => {
    const cardEl = document.createElement('div');
    cardEl.className = 'card';
    cardEl.dataset.face = 'up';
    cardEl.dataset.cardId = card.id;
    if (shouldUseDeferredArt(false)) {
      cardEl.classList.add('pending-art');
    } else {
      cardEl.innerHTML = cardSvgMarkup(card, false);
    }
    ghost.appendChild(cardEl);
    applyCardArt(cardEl, card, false);
  });
  document.body.appendChild(ghost);
  return ghost;
}

// Column geometry and the set of legal destinations are measured once per
// drag. The board cannot change while the pointer is captured, so hit-testing
// with elementFromPoint() (a forced layout) and re-deriving legal moves (a
// full stateHash) on every pointermove were both pure overhead.
function captureDragColumnRects() {
  return (boardColumnEls || []).map((colEl) => {
    const rect = colEl.getBoundingClientRect();
    return { colEl, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
  });
}

function dragColumnAtPoint(x, y) {
  if (!dragState) return null;
  const rects = dragState.columnRects;
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i];
    if (x >= r.left && x < r.right && y >= r.top && y < r.bottom) {
      return { index: i, colEl: r.colEl };
    }
  }
  return null;
}

function startDragVisual(sourceColumn, startIndex, x, y) {
  // Drop any hover fisheye offsets first so the cached column rects match
  // what the user sees (applyHoverTransforms already refuses to run mid-drag).
  clearHoverTransforms();
  const ghostEl = createDragGhost(sourceColumn, startIndex);
  dragState = {
    ghostEl,
    sourceColumn,
    startIndex,
    grabOffsetX: pointerContext.grabOffsetX,
    grabOffsetY: pointerContext.grabOffsetY,
    lastTargetColEl: null,
    columnRects: captureDragColumnRects(),
    legalTargets: new Set(
      legalMovesForSource(sourceColumn, startIndex).map((move) => move.targetColumn)
    )
  };
  positionDragGhost(x, y);
  boardEl.querySelectorAll(`.card[data-face="up"][data-column="${sourceColumn}"]`).forEach((el) => {
    if (Number(el.dataset.index) >= startIndex) {
      el.classList.add('dragging-source');
    }
  });
  document.body.classList.add('is-dragging');
}

function positionDragGhost(x, y) {
  if (!dragState || !dragState.ghostEl) return;
  // Transform only: writing left/top invalidated layout and forced a full
  // repaint of the ghost's drop-shadow filter every frame. The tilt lives in
  // CSS (--drag-ghost-tilt) so it stays a single source of truth.
  const dx = x - dragState.grabOffsetX;
  const dy = y - dragState.grabOffsetY;
  dragState.ghostEl.style.transform =
    `translate3d(${dx}px, ${dy}px, 0) rotate(var(--drag-ghost-tilt))`;
}

function updateDragHighlight(x, y) {
  if (!dragState) return;
  const hit = dragColumnAtPoint(x, y);
  const targetColEl = hit && hit.index !== dragState.sourceColumn ? hit.colEl : null;

  // Unchanged target: leave the classes in place. Removing and re-adding them
  // every pointermove restarted the highlight transition continuously.
  if (targetColEl === dragState.lastTargetColEl) return;

  if (dragState.lastTargetColEl) {
    dragState.lastTargetColEl.classList.remove('drop-target-valid', 'drop-target-invalid');
  }
  dragState.lastTargetColEl = targetColEl;
  if (targetColEl) {
    targetColEl.classList.add(
      dragState.legalTargets.has(hit.index) ? 'drop-target-valid' : 'drop-target-invalid'
    );
  }
}

function endDragVisual() {
  if (!dragState) return;
  dragState.ghostEl?.remove();
  boardEl.querySelectorAll('.dragging-source').forEach((el) => el.classList.remove('dragging-source'));
  boardEl.querySelectorAll('.drop-target-valid, .drop-target-invalid').forEach((el) => {
    el.classList.remove('drop-target-valid', 'drop-target-invalid');
  });
  document.body.classList.remove('is-dragging');
  dragState = null;
}

function wirePointer() {
  boardEl.addEventListener("pointerdown", onPointerDown);
  boardEl.addEventListener("pointermove", onPointerMove);
  boardEl.addEventListener("pointerup", onPointerUp);
  boardEl.addEventListener("pointercancel", onPointerCancel);
  // Pointer hover handling for smooth stacked expansion (mouse only).
  boardEl.addEventListener('pointerover', (e) => {
    // Ignore touch hover; touch-peek handles long-press expansions
    if (e.pointerType === 'touch') return;
    // Only consider face-up card elements for hover expansion
    const cardEl = e.target.closest('.card[data-card-id][data-face="up"]');
    if (!cardEl) {
      clearHoverTransforms();
      return;
    }
    if (hoverState.cardId === cardEl.dataset.cardId) return;
    applyHoverTransforms(cardEl);
  });

  boardEl.addEventListener('pointerout', (e) => {
    // Only clear when pointer leaves the board entirely; pointerover
    // will handle switching between cards.
    const to = e.relatedTarget;
    if (to && boardEl.contains(to)) return;
    clearHoverTransforms();
  });
  // Suppress native HTML drag-and-drop so it doesn't show the "no entry" cursor.
  boardEl.addEventListener("dragstart", (e) => e.preventDefault());
}

function wireSettings() {
  const settingsDialogEl   = document.getElementById('settingsDialog');
  const settingsButtonEl   = document.getElementById('settingsButton');
  const settingsFrontSetEl = document.getElementById('settingsFrontSet');
  const settingsBackSetEl  = document.getElementById('settingsBackSet');
  const settingsStackingEl = document.getElementById('settingsStackingMode');
  const settingsMaxFaceUpEl = document.getElementById('settingsMaxFaceUp');
  const settingsWinnableEl  = document.getElementById('settingsWinnableGuarantee');
  const settingsStartFullScreenEl = document.getElementById('settingsStartFullScreen');
  const settingsIconSizeEl = document.getElementById('settingsIconSize');
  const settingsCardSizeEl = document.getElementById('settingsCardSize');
  const settingsShowIconTextEl = document.getElementById('settingsShowIconText');
  const settingsLayoutModeEl = document.getElementById('settingsLayoutMode');

  // Customization preference inputs
  const settingsUIDensityEl         = document.getElementById('settingsUIDensity');
  const settingsAnimationSpeedEl    = document.getElementById('settingsAnimationSpeed');
  const settingsShowCardShadowsEl   = document.getElementById('settingsShowCardShadows');
  const settingsSelectionGlowEl     = document.getElementById('settingsSelectionGlow');
  const settingsVictoryAnimationEl  = document.getElementById('settingsVictoryAnimation');
  const settingsFocusColorEl        = document.getElementById('settingsFocusColor');
  const settingsFocusThicknessEl    = document.getElementById('settingsFocusThickness');
  const settingsConfirmNewGameEl    = document.getElementById('settingsConfirmNewGame');
  const settingsShowShortcutsEl     = document.getElementById('settingsShowKeyboardShortcuts');
  const settingsHighContrastEl      = document.getElementById('settingsHighContrast');
  const settingsFourColorSuitsEl    = document.getElementById('settingsFourColorSuits');
  const settingsResetButtonEl       = document.getElementById('settingsResetButton');

  if (!settingsDialogEl || !settingsButtonEl) return;

  // Allow clicking/tapping outside the settings dialog to close it
  enableDialogBackdropClose(settingsDialogEl);

  function syncPreferenceInputs() {
    if (!userPreferences) return;
    if (settingsUIDensityEl)        settingsUIDensityEl.value = userPreferences.ui.density;
    if (settingsAnimationSpeedEl)   settingsAnimationSpeedEl.value = userPreferences.animation.speed;
    if (settingsShowCardShadowsEl)  settingsShowCardShadowsEl.checked = userPreferences.board.showCardShadows;
    if (settingsSelectionGlowEl)    settingsSelectionGlowEl.checked = userPreferences.animation.selectionGlow;
    if (settingsVictoryAnimationEl) settingsVictoryAnimationEl.checked = userPreferences.animation.victoryAnimation;
    if (settingsFocusColorEl)       settingsFocusColorEl.value = userPreferences.accessibility.focusColor;
    if (settingsFocusThicknessEl)   settingsFocusThicknessEl.value = userPreferences.accessibility.focusThickness;
    if (settingsConfirmNewGameEl)   settingsConfirmNewGameEl.checked = userPreferences.accessibility.confirmNewGame;
    if (settingsShowShortcutsEl)    settingsShowShortcutsEl.checked = userPreferences.accessibility.showKeyboardShortcuts;
    if (settingsHighContrastEl)     settingsHighContrastEl.checked = userPreferences.accessibility.highContrast;
    if (settingsFourColorSuitsEl)   settingsFourColorSuitsEl.checked = userPreferences.accessibility.fourColorSuits;
    if (settingsStartFullScreenEl)  settingsStartFullScreenEl.checked = Boolean(userPreferences.ui.startFullScreen);
    if (settingsIconSizeEl)         settingsIconSizeEl.value = userPreferences.ui.iconSize || 'normal';
    if (settingsCardSizeEl)         settingsCardSizeEl.value = (userPreferences.ui && userPreferences.ui.cardSize) || 'medium';
    if (settingsShowIconTextEl)     settingsShowIconTextEl.checked = Boolean(userPreferences.ui.showIconText);
    if (settingsStackingEl)         settingsStackingEl.value = (userPreferences.board && userPreferences.board.cardOverlapMode) || stackingMode || 'compact';
    if (settingsLayoutModeEl)       settingsLayoutModeEl.value = userPreferences.ui.layoutMode || 'classic';
  }

  settingsButtonEl.addEventListener('click', () => {
    // Sync current values into the dialog before opening
    settingsFrontSetEl.value = CARD_ASSET_SET || 'builtin';
    settingsBackSetEl.value  = CARD_BACK_SET  || 'builtin';
    if (settingsStackingEl) settingsStackingEl.value = stackingMode || 'compact';
    if (settingsMaxFaceUpEl) settingsMaxFaceUpEl.value = String(maxFaceUpCards || '');
    if (settingsWinnableEl) settingsWinnableEl.checked = winnableGuaranteeMode;
    // Sync the newly added preference inputs as well
    syncPreferenceInputs();
    // Enhance selects with themed dropdowns for better readability
    try { enhanceSettingsSelects(); } catch (e) { void e; }
    settingsDialogEl.showModal();
  });

  themeSelectEl.addEventListener('change', () => {
    const theme = themeSelectEl.value;
    document.documentElement.dataset.theme = theme;
    render();
    queueSave();
  });

  settingsFrontSetEl.addEventListener('change', () => {
    CARD_ASSET_SET = settingsFrontSetEl.value === 'builtin' ? null : settingsFrontSetEl.value;
    invalidateCardCache();
    queueSave();
    render();
  });

  settingsBackSetEl.addEventListener('change', () => {
    CARD_BACK_SET = settingsBackSetEl.value || 'builtin';
    invalidateCardCache();
    queueSave();
    render();
  });

  modeSelectEl.addEventListener('change', () => {
    const proceeded = confirmAndStartNewGame(getSeedForNewGame);
    if (proceeded === false && state) {
      // User cancelled the confirmation; revert the select to reflect the active game.
      modeSelectEl.value = String(state.mode);
    }
  });
  if (settingsStackingEl) {
    settingsStackingEl.addEventListener('change', () => {
      const v = settingsStackingEl.value || 'compact';
      // Persist preference and immediately apply sizing changes
      setPreferencePath('board.cardOverlapMode', v);
      stackingMode = v;
      queueSave();
      invalidateSizingConstantsCache();
      optimizeCardSizing();
      render();
    });
  }
  if (settingsMaxFaceUpEl) {
    settingsMaxFaceUpEl.addEventListener('change', () => {
      const v = Number(settingsMaxFaceUpEl.value);
      maxFaceUpCards = Number.isFinite(v) && v > 0 ? Math.max(1, Math.round(v)) : 0;
      queueSave();
      invalidateSizingConstantsCache();
      optimizeCardSizing();
      render();
    });
  }
  if (settingsWinnableEl) {
    settingsWinnableEl.addEventListener('change', () => {
      winnableGuaranteeMode = settingsWinnableEl.checked;
      queueSave();
    });
  }

  // â”€â”€ User preference inputs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (settingsUIDensityEl) {
    settingsUIDensityEl.addEventListener('change', () => {
      setPreferencePath('ui.density', settingsUIDensityEl.value);
      // Defer sizing to next frame so CSS density changes have time to apply
      window.requestAnimationFrame(() => {
        invalidateSizingConstantsCache();
        optimizeCardSizing();
        render();
      });
    });
  }
  if (settingsAnimationSpeedEl) {
    settingsAnimationSpeedEl.addEventListener('change', () => {
      setPreferencePath('animation.speed', settingsAnimationSpeedEl.value);
    });
  }
  if (settingsShowCardShadowsEl) {
    settingsShowCardShadowsEl.addEventListener('change', () => {
      setPreferencePath('board.showCardShadows', settingsShowCardShadowsEl.checked);
    });
  }
  if (settingsSelectionGlowEl) {
    settingsSelectionGlowEl.addEventListener('change', () => {
      setPreferencePath('animation.selectionGlow', settingsSelectionGlowEl.checked);
    });
  }
  if (settingsStartFullScreenEl) {
    settingsStartFullScreenEl.addEventListener('change', () => {
      setPreferencePath('ui.startFullScreen', settingsStartFullScreenEl.checked);
      // Immediately try to toggle fullscreen if user enabled it.
      if (settingsStartFullScreenEl.checked) {
        try { toggleFullscreen(); } catch (e) { void e; }
      }
    });
  }
  if (settingsIconSizeEl) {
    settingsIconSizeEl.addEventListener('change', () => {
      setPreferencePath('ui.iconSize', settingsIconSizeEl.value);
      // Icon size changes the bottom-controls overlay's rendered height;
      // invalidate the cached geometry so the next render re-measures it.
      invalidateSizingConstantsCache();
    });
  }
  if (settingsCardSizeEl) {
    settingsCardSizeEl.addEventListener('change', () => {
      setPreferencePath('ui.cardSize', settingsCardSizeEl.value);
      // Immediately apply sizing change so user sees the effect
      invalidateSizingConstantsCache();
      optimizeCardSizing();
      render();
    });
  }
  if (settingsShowIconTextEl) {
    settingsShowIconTextEl.addEventListener('change', () => {
      setPreferencePath('ui.showIconText', settingsShowIconTextEl.checked);
      // Showing/hiding icon labels changes the bottom-controls overlay's
      // rendered height; invalidate the cached geometry so the next render
      // re-measures it.
      invalidateSizingConstantsCache();
    });
  }
  if (settingsLayoutModeEl) {
    settingsLayoutModeEl.addEventListener('change', () => {
      setPreferencePath('ui.layoutMode', settingsLayoutModeEl.value);
      // Switching layout changes the board's available width/height (rails
      // vs. top bar + floating overlay), so re-measure and reposition.
      invalidateSizingConstantsCache();
      window.requestAnimationFrame(() => {
        optimizeCardSizing();
        positionBottomControls();
        render();
      });
    });
  }
  if (settingsVictoryAnimationEl) {
    settingsVictoryAnimationEl.addEventListener('change', () => {
      setPreferencePath('animation.victoryAnimation', settingsVictoryAnimationEl.checked);
    });
  }
  if (settingsFocusColorEl) {
    settingsFocusColorEl.addEventListener('change', () => {
      setPreferencePath('accessibility.focusColor', settingsFocusColorEl.value);
    });
  }
  if (settingsFocusThicknessEl) {
    settingsFocusThicknessEl.addEventListener('change', () => {
      setPreferencePath('accessibility.focusThickness', settingsFocusThicknessEl.value);
    });
  }
  if (settingsConfirmNewGameEl) {
    settingsConfirmNewGameEl.addEventListener('change', () => {
      setPreferencePath('accessibility.confirmNewGame', settingsConfirmNewGameEl.checked);
    });
  }
  if (settingsShowShortcutsEl) {
    settingsShowShortcutsEl.addEventListener('change', () => {
      setPreferencePath('accessibility.showKeyboardShortcuts', settingsShowShortcutsEl.checked);
    });
  }
  if (settingsHighContrastEl) {
    settingsHighContrastEl.addEventListener('change', () => {
      setPreferencePath('accessibility.highContrast', settingsHighContrastEl.checked);
    });
  }
  if (settingsFourColorSuitsEl) {
    settingsFourColorSuitsEl.addEventListener('change', () => {
      setPreferencePath('accessibility.fourColorSuits', settingsFourColorSuitsEl.checked);
    });
  }
  if (settingsResetButtonEl) {
    settingsResetButtonEl.addEventListener('click', () => {
      if (window.spiderPreferencesSchema) {
        userPreferences = window.spiderPreferencesSchema.createDefaultPreferences();
        applyUserPreferences();
        persistUserPreferences();
        syncPreferenceInputs();
      }
    });
  }

  function enhanceSettingsSelects() {
    if (!settingsDialogEl) return;
    try { enhanceSelects(settingsDialogEl); } catch (e) { void e; }
  }
}

// Enhance select controls inside a given dialog/root with custom themed menus
function enhanceSelects(rootEl) {
  if (!rootEl) return;
  const selects = Array.from(rootEl.querySelectorAll('select'));
  selects.forEach((sel) => {
    if (sel.dataset.themed === '1') {
      // Already enhanced: resync the label/selection in case the value was
      // set programmatically since.
      const themedWrapper = sel.nextElementSibling;
      if (themedWrapper && themedWrapper.classList.contains('themed-select-wrapper')) {
        const themedButton = themedWrapper.querySelector('.themed-select-button');
        if (themedButton) themedButton.textContent = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '';
        themedWrapper.querySelectorAll('.themed-select-option').forEach((it) => {
          if (it.dataset.value === sel.value) it.setAttribute('aria-selected', 'true');
          else it.removeAttribute('aria-selected');
        });
      }
      return;
    }
    // Hide native select visually but keep it in DOM for value/ids
    sel.style.position = 'absolute';
    sel.style.left = '-9999px';
    sel.style.opacity = '0';

    const wrapper = document.createElement('div');
    wrapper.className = 'themed-select-wrapper';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'themed-select-button';
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    const currentText = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '';
    button.textContent = currentText;

    const menu = document.createElement('div');
    menu.className = 'themed-select-menu';
    menu.setAttribute('role', 'listbox');
    menu.tabIndex = -1;
    menu.style.display = 'none';

    Array.from(sel.options).forEach((opt) => {
      const item = document.createElement('div');
      item.className = 'themed-select-option';
      item.textContent = opt.text;
      item.dataset.value = opt.value;
      if (opt.disabled) {
        item.setAttribute('aria-disabled', 'true');
      }
      if (opt.selected) {
        item.setAttribute('aria-selected', 'true');
      }
      item.addEventListener('click', (_ev) => {
        if (opt.disabled) return;
        sel.value = opt.value;
        // Fire native change event so existing listeners react
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        // Update button label and menu selection
        button.textContent = opt.text;
        const prev = menu.querySelector('[aria-selected="true"]');
        if (prev) prev.removeAttribute('aria-selected');
        item.setAttribute('aria-selected', 'true');
        closeMenu();
      });
      menu.appendChild(item);
    });

    function openMenu() {
      menu.style.display = '';
      button.setAttribute('aria-expanded', 'true');
      // small timeout to allow focus
      window.setTimeout(() => menu.focus(), 0);
      document.addEventListener('pointerdown', onDocPointerDown);
    }
    function closeMenu() {
      menu.style.display = 'none';
      button.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', onDocPointerDown);
    }
    function onDocPointerDown(evt) {
      if (!wrapper.contains(evt.target)) closeMenu();
    }

    button.addEventListener('click', () => {
      if (menu.style.display === 'none' || menu.style.display === '') {
        openMenu();
      } else {
        closeMenu();
      }
    });

    // Keyboard navigation
    button.addEventListener('keydown', (ev) => {
      if (ev.key === 'ArrowDown' || ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        openMenu();
      }
    });
    menu.addEventListener('keydown', (ev) => {
      const items = Array.from(menu.querySelectorAll('.themed-select-option:not([aria-disabled="true"])'));
      const focusedIndex = items.findIndex((it) => it === document.activeElement);
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        const next = items[(focusedIndex + 1) % items.length];
        next?.focus();
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        const prev = items[(focusedIndex - 1 + items.length) % items.length];
        prev?.focus();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeMenu();
        button.focus();
      } else if (ev.key === 'Enter' && document.activeElement && document.activeElement.classList.contains('themed-select-option')) {
        document.activeElement.click();
      }
    });

    // Make options focusable for keyboard nav
    Array.from(menu.querySelectorAll('.themed-select-option')).forEach((el) => {
      el.tabIndex = 0;
    });

    wrapper.appendChild(button);
    wrapper.appendChild(menu);
    sel.parentNode.insertBefore(wrapper, sel.nextSibling);
    sel.dataset.themed = '1';
    // Close menu when dialog/root closes
    rootEl.addEventListener('close', () => closeMenu());
  });
}

function wireResize() {
  // Initial optimization on page load and attach resize handler
  optimizeCardSizing();
  window.addEventListener('resize', handleWindowResize);

  // Watch the board for size changes (images, fonts, or layout shifts can
  // change dimensions after initial paint). Use a short-lived observer to
  // re-run sizing and render a few times when changes occur.
  try {
    if (typeof ResizeObserver !== 'undefined' && boardEl) {
      let changeCount = 0;
      const ro = new ResizeObserver(() => {
        try {
          invalidateSizingConstantsCache();
          optimizeCardSizing();
          render();
        } catch (e) {
          console.warn('board ResizeObserver sizing failed', e);
        }
        changeCount += 1;
        if (changeCount > 5) {
          try { ro.disconnect(); } catch (e) { void e; }
        }
      });
      ro.observe(boardEl);
    }
  } catch (e) { void e; /* ignore ResizeObserver failures */ }
}

function wireTimerVisibility() {
  // Pause elapsed timer while the app is hidden/minimized, and resume when visible.
  // Also flush any pending save when the page becomes hidden.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      flushPendingSave();
    }
    syncTimerToWindowState();
    updateElapsedDisplay(true);
  });

  window.addEventListener('pagehide', () => {
    flushPendingSave();
  });

  // Keep the time display moving while a game is in progress and the
  // window is visible; syncTimerToWindowState() starts/stops the 250ms
  // tick as those conditions change (see startTimerTickInterval()).
  syncTimerToWindowState();
  updateElapsedDisplay(true);
}

async function bootstrap() {
  // Load user preferences first so initial render uses correct UI state.
  if (window.spiderApi && window.spiderApi.loadPreferences) {
    try {
      const loaded = await window.spiderApi.loadPreferences();
      if (loaded && window.spiderPreferencesSchema) {
        userPreferences = window.spiderPreferencesSchema.normalizePreferences(loaded);
      }
    } catch (err) {
      console.warn("Failed to load preferences:", err);
    }
  }
  applyUserPreferences();

  // The first render reveals the table. Don't leave the window blank if that is
  // held up, e.g. by a winnable-deal search or the prompt after a finished game.
  window.setTimeout(() => {
    try { positionBottomControls(); } catch (e) { void e; }
    revealTable();
  }, 1000);

  // Card set chooser hookup (if present in the DOM)
  const cardSetSelectEl = document.getElementById('cardSetSelect');
  if (cardSetSelectEl) {
    cardSetSelectEl.value = CARD_ASSET_SET || 'builtin';
    cardSetSelectEl.addEventListener('change', () => {
      const v = cardSetSelectEl.value;
      if (v === 'builtin' || v === 'none') {
        CARD_ASSET_SET = null;
      } else {
        CARD_ASSET_SET = v;
      }
      render();
    });
  }

  wireControls();
  wirePointer();
  wireResize();
  bindKeyboard();
  wireSettings();
  wireTimerVisibility();
  document.documentElement.dataset.theme = themeSelectEl.value || 'midnight';
  if (!themeSelectEl.value) {
    themeSelectEl.value = 'midnight';
  }

  try {
    const restored = await restoreFromPersistence();
    if (!restored) {
      // If a valid saved snapshot wasn't restored, check whether the
      // previous session finished with a win (lastGameCompleted marker).
      // If so, prompt the user instead of automatically starting a new game.
      let lastState = null;
      try {
        if (window.spiderApi && window.spiderApi.getWindowState) {
            debugLog('[debug] startup: calling getWindowState()');
            lastState = await window.spiderApi.getWindowState();
            debugLog('[debug] startup: getWindowState returned', lastState);
        }
      } catch (e) { void e; }

      if (lastState && lastState.lastGameCompleted) {
        debugLog('[debug] startup: lastGameCompleted marker found', lastState);
        try {
          await maybePromptNewGameAfterWinNoSave(lastState.lastGameMode || Number(modeSelectEl.value) || 1);
        } catch (e) {
          console.error('Prompt after completed-marker failed, falling back to new game:', e);
          startNewGame(getSeedForNewGame);
        }
      } else {
        debugLog('[debug] startup: no lastGameCompleted marker, starting new game');
        startNewGame(getSeedForNewGame);
      }
    } else {
      pendingAnimationPlan = null;
      updateSuitBadge();
      render();
      debugLog('[debug] startup: restored snapshot found, calling maybePromptNewGameAfterRestore (state.status=', state && state.status, ')');
      try { maybePromptNewGameAfterRestore(); } catch (e) { debugWarn('[debug] maybePromptNewGameAfterRestore threw', e); }
      // After the initial render the card elements exist - recompute sizing
      // and re-render once real measurements are available, and again
      // whenever layout actually settles further (fonts swapping in, card
      // art images finishing decode, or other late layout shifts). This
      // helps avoid the board showing an incorrect layout until the first
      // move, without firing renders on arbitrary timers.
      try {
        const resettleAfterRestore = () => {
          try { invalidateSizingConstantsCache(); optimizeCardSizing(); render(); } catch (e) { console.warn('post-restore sizing failed', e); }
        };

        // RequestAnimationFrame pass so overlap math uses real measurements
        // from this paint.
        window.requestAnimationFrame(resettleAfterRestore);

        // Fonts can swap in after the initial paint and shift card layout.
        if (document.fonts && document.fonts.ready) {
          document.fonts.ready.then(resettleAfterRestore).catch((e) => void e);
        }

        // Card art images (non-builtin card sets) may still be decoding;
        // re-settle once they've finished.
        if (boardEl) {
          const artImages = Array.from(boardEl.querySelectorAll('img.card-art')) as any[];
          if (artImages.length) {
            Promise.all(artImages.map((img) => (img.decode ? img.decode().catch((e) => void e) : Promise.resolve())))
              .then(resettleAfterRestore);
          }
        }

        // Catch any further layout shifts via ResizeObserver, following the
        // same pattern used in wireResize(): self-disconnect after a few
        // triggers so it doesn't run indefinitely.
        if (typeof ResizeObserver !== 'undefined' && boardEl) {
          let settleCount = 0;
          const settleObserver = new ResizeObserver(() => {
            resettleAfterRestore();
            settleCount += 1;
            if (settleCount > 3) {
              try { settleObserver.disconnect(); } catch (e) { void e; }
            }
          });
          settleObserver.observe(boardEl);
        }
      } catch (e) {
        console.warn('scheduling post-restore sizing retries failed', e);
      }
    }
  } catch {
    startNewGame(randomSeed());
  }

  window.addEventListener('beforeunload', () => {
    if (timerTickIntervalId) {
      window.clearInterval(timerTickIntervalId);
      timerTickIntervalId = null;
    }
    flushPendingSave();
    finalSaveWritten = true;
    persistProgression();
  });
}

bootstrap();

