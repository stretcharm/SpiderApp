// @ts-nocheck
/* global Event, ResizeObserver */
const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const statusDetailEl = document.getElementById("statusDetail");
const stockPileEl = document.getElementById("stockPile");
const stockStackEl = document.getElementById("stockStack");
const completeRunSlotsEl = document.getElementById("completeRunSlots");
const helpDialogEl = document.getElementById("helpDialog");
const statsDialogEl = document.getElementById("statsDialog");
const statsDialogBodyEl = document.getElementById("statsDialogBody");
const clearStatsButtonEl = document.getElementById("clearStatsButton");
const modeSelectEl = document.getElementById("settingsMode");
const themeSelectEl = document.getElementById("settingsTheme");
const newGameButtonEl = document.getElementById("newGameButton");
const restartButtonEl = document.getElementById("restartButton");
const dealButtonEl = document.getElementById("dealButton");
const undoButtonEl = document.getElementById("undoButton");
const redoButtonEl = document.getElementById("redoButton");
const hintButtonEl = document.getElementById("hintButton");
const statsButtonEl = document.getElementById("statsButton");
const fullscreenButtonEl = document.getElementById("fullscreenButton");
const helpButtonEl = document.getElementById("helpButton");
const exitButtonEl = document.getElementById("exitButton");
const statChipScoreValueEl = document.getElementById("statChipScoreValue");
const statChipMovesValueEl = document.getElementById("statChipMovesValue");
const statChipTimeValueEl = document.getElementById("statChipTimeValue");
const statChipRunsValueEl = document.getElementById("statChipRunsValue");
const bottomControlsEl = document.querySelector('.bottom-controls');
const devTestVictoryButtonEl = document.getElementById('devTestVictoryButton');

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
  root.dataset.iconSize = userPreferences.ui.iconSize || 'normal';
  root.dataset.showIconText = userPreferences.ui.showIconText ? 'true' : 'false';
  root.dataset.cardShadows = userPreferences.board.showCardShadows ? "on" : "off";
  root.dataset.selectionGlow = userPreferences.animation.selectionGlow ? "on" : "off";
  root.dataset.victoryAnimation = userPreferences.animation.victoryAnimation ? "on" : "off";
  root.dataset.victoryAnimationType = userPreferences.animation.victoryAnimationType || "return";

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

function persistUserPreferences() {
  if (!window.spiderApi || !window.spiderApi.savePreferences) return;
  window.spiderApi.savePreferences(userPreferences).catch((err) => {
    console.warn("Failed to save preferences:", err);
  });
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
  persistUserPreferences();
}

// Asset configuration — changeable at runtime via the Settings dialog.
// Use relative paths from src/renderer/ so Electron's file:// protocol works.
let CARD_ASSET_SET = 'hayeah';
let CARD_BACK_SET  = 'builtin';

const ASSET_BASE = '../../assets/cards';

// Save format version. Bump this whenever the snapshot schema changes in a
// backwards-incompatible way, and add a migration branch in restoreFromPersistence.
const CURRENT_SAVE_VERSION = 1;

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

// Rank name used by hayeah/mattcain filenames: ace, 2-10 (numeric), jack, queen, king
function rankToFileName(rank) {
  if (rank === 1)  return 'ace';
  if (rank === 11) return 'jack';
  if (rank === 12) return 'queen';
  if (rank === 13) return 'king';
  return String(rank);
}

// Word-form ranks for external-vectorcards (ace, two, three … ten, jack, queen, king)
const RANK_WORDS = ['','ace','two','three','four','five','six','seven','eight','nine','ten','jack','queen','king'];

const SUIT_NAMES    = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
const SUIT_INITIALS = { S: 's',      H: 'h',      C: 'c',     D: 'd'        };

function getCardFrontUrl(card) {
  const suit     = SUIT_NAMES[card.suit]    || card.suit;
  const suitInit = SUIT_INITIALS[card.suit] || card.suit;
  const rank     = card.rank;

  switch (CARD_ASSET_SET) {
    case 'hayeah':
    case 'mattcain': {
      const r       = rankToFileName(rank);
      const subdir  = CARD_ASSET_SET === 'hayeah' ? 'svg-cards' : 'imgs';
      return `${ASSET_BASE}/${CARD_ASSET_SET}/${subdir}/${r}_of_${suit}.svg`;
    }
    case 'external-vectorcards': {
      const r = RANK_WORDS[rank];
      return `${ASSET_BASE}/external-vectorcards/svg/${suit}-${r}.svg`;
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
        if (existing) {
          existing.replaceWith(svgNode);
        } else cardEl.appendChild(svgNode);
      }
      cardEl.classList.remove('pending-art');
    });
    return;
  }

  if (!CARD_ASSET_SET || CARD_ASSET_SET === 'builtin') return;

  // htdebeer is a single combined SVG file — render via inline <use> reference
  if (CARD_ASSET_SET === 'htdebeer') {
    const suitMap = { S: 'spade', H: 'heart', C: 'club', D: 'diamond' };
    const s  = suitMap[card.suit] || card.suit;
    let r;
    if (card.rank === 11)      r = 'jack';
    else if (card.rank === 12) r = 'queen';
    else if (card.rank === 13) r = 'king';
    else                       r = String(card.rank);
    cardEl.innerHTML = `<svg class="card-art" viewBox="0 0 169 245" preserveAspectRatio="none" aria-hidden="true"><use href="${ASSET_BASE}/htdebeer/svg-cards.svg#${s}_${r}"></use></svg>`;
    return;
  }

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

  return Boolean(CARD_ASSET_SET && CARD_ASSET_SET !== 'builtin' && CARD_ASSET_SET !== 'htdebeer');
}

const MAX_HISTORY_DEPTH = 200;

// Keyed card element cache — maps cardId -> HTMLElement so DOM nodes are reused
// across renders instead of being destroyed and recreated every frame.
const cardNodeCache = new Map();
// Cached decoded card images keyed by URL.
// Cleared when card-front/card-back configuration changes.
// Browser-level URL caching still applies; this avoids repeated Image setup.

// Stable column element references — created once, reused every render.
let boardColumnEls = null;
let lastSizingSignature = null;
let runSlotEls = null;
let runSlotFreezeOverlay = null;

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
// Face-down cards always show a fixed-pixel strip regardless of stack depth.
const VISIBLE_DOWN_PX = 12;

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
let hintCount = 0;
let elapsedBaseMs = 0;
let elapsedStartedAtMs = Date.now();
let timerPaused = false;
let progressionState = {
  byMode: {
    1: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } },
    2: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } },
    4: { completedGames: 0, wins: 0, losses: 0, totalPoints: 0, totalMoves: 0, totalElapsedMs: 0, highScores: { bestPoints: [], fastestTime: [], leastMoves: [] } }
  },
  achievements: {
    wins10: false,
    wins100: false,
    elite95After20: false
  }
};
// Track seeds for which we've already recorded progression to avoid double-counting
let recordedSeeds = new Set();
let completionRecorded = false;
let saveTimeout = null;
let stackingMode = 'compact';
let maxFaceUpCards = 16; // user-configurable target for face-up cards to fit (0 = disabled)
let winnableGuaranteeMode = false; // only deal games estimated to be winnable
let pendingAnimationPlan = null;
let pendingVictoryReturnAnimation = null;
let victoryReturnAnimationRunning = false;
let historyTransitionTimeout = null;
let progressionRevision = 0;
let statsDialogRenderKey = "";
let statsDialogRenderFrame = 0;

// Precomputed next-game analysis (non-blocking background work)
let precomputedNextGame = null; // { mode, seed, analysis }
let precomputeRequestToken = 0;
let currentWinnabilityAnalysis = null; // analysis for the activeSeed

const COMPLETION_RUN_CARD_COUNT = 13;
const COMPLETION_CARD_STAGGER_MS = 55;
const COMPLETION_MOVE_DURATION_MS = 820;

// Dev animation cycling list and index for the test button
const DEV_ANIMATIONS = ['return','waterfall','fanout','royalMarch','reverseBuild','waterwheel','shuffle'];
let devAnimationIndex = 0;

function getVictoryAnimationDisplayName(key) {
  switch (key) {
    case 'waterfall': return 'Waterfall / Cascade';
    case 'fanout': return 'Fanning Out by Suit';
    case 'royalMarch': return 'Royal March';
    case 'reverseBuild': return 'Reverse Build';
    case 'waterwheel': return 'Waterwheel';
    case 'shuffle': return 'Shuffle';
    case 'return':
    default:
      return 'Return (classic)';
  }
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

if (window.spiderProgression && window.spiderProgression.createDefaultProgression) {
  progressionState = window.spiderProgression.createDefaultProgression();
}

function randomSeed() {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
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

function formatElapsed(totalMs) {
  const totalSeconds = Math.floor(totalMs / 1000);
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function setStatusDetail(message = "") {
  if (statusDetailEl) {
    statusDetailEl.textContent = message;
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
    S: "♠",
    H: "♥",
    C: "♣",
    D: "♦"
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
      <svg class="card-art" viewBox="0 0 180 250" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="frontGrad-${gid}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--card-front-a)" />
            <stop offset="100%" stop-color="var(--card-front-b)" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="172" height="242" rx="14" fill="url(#frontGrad-${gid})" />
        <rect x="14" y="14" width="152" height="30" rx="8" fill="rgba(0,0,0,0.04)" />
        <text x="26" y="35" font-size="24" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}${suit}</text>
        <text x="90" y="146" text-anchor="middle" font-size="82" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}</text>
        <text x="90" y="198" text-anchor="middle" font-size="34" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" fill="${suitColor}">${suit}</text>
        <text x="154" y="222" text-anchor="end" font-size="24" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}${suit}</text>
      </svg>
    `;
  }

  return `
    <svg class="card-art" viewBox="0 0 180 250" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="frontGrad-${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--card-front-a)" />
          <stop offset="100%" stop-color="var(--card-front-b)" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="172" height="242" rx="14" fill="url(#frontGrad-${gid})" />
      <rect x="14" y="14" width="152" height="30" rx="8" fill="rgba(0,0,0,0.04)" />
      <text x="26" y="35" font-size="24" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" font-weight="700" fill="${suitColor}">${rank}${suit}</text>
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
    S: "♠",
    H: "♥",
    C: "♣",
    D: "♦"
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

function isReducedMotionPreferred() {
  return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function captureCardRects() {
  const rects = new Map();
  const cards = boardEl.querySelectorAll(".card[data-card-id]");
  cards.forEach((cardEl) => {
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
  const rootStyles = getComputedStyle(document.documentElement);
  const overlapUp = parseFloat(rootStyles.getPropertyValue("--card-overlap-up")) || 0;
  const overlapDown = parseFloat(rootStyles.getPropertyValue("--card-overlap-down")) || 0;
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
  // Don't apply hover transforms while a drag visual is active — avoids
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
  const hoveredIndex = faceUpCards.findIndex((el) => el.dataset.cardId === cardEl.dataset.cardId);
  if (hoveredIndex < 0) return;
  // If hovering the bottom-most face-up card, nothing to reveal below
  if (hoveredIndex === faceUpCards.length - 1) return;
  const maxDown = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-hover-expand-down')) || 18;

  // Move all face-up cards after the hovered card downward by the same amount
  // so their spacing remains unchanged. Do not move the hovered card itself.
  const translateAll = Math.round(maxDown);
  for (let i = hoveredIndex + 1; i < faceUpCards.length; i += 1) {
    const el = faceUpCards[i];
    el.style.transform = `translateY(${translateAll}px)`;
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
      '.victory-return-flyer',
      '.victory-waterfall-flyer',
      '.victory-fan-flyer',
      '.victory-royal-flyer',
      '.victory-reverse-flyer',
      '.victory-wheel-flyer',
      '.victory-shuffle-flyer',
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
  // prefer it — it's the most accurate source to animate from and prevents
  // visual "jumps" when we later compute column-based positions.
  if (fallbackRect) {
    return fallbackRect;
  }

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
  const top = columnRect.top + (destinationColumn.down.length * offsets.down) + (nextUpIndex * offsets.up);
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
          delayMs: index * 16,
          durationMs: 260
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
          delayMs: columnIndex * 22,
          durationMs: 300,
          className: "dealt-card"
        });
      }
    }
  }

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
        delayMs: 240 + index * 160,
        durationMs: COMPLETION_MOVE_DURATION_MS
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
        moveAnimations.push({ cardId, fromRect, delayMs: delayIndex * 16, durationMs: 260 });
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

  const delayMs = options.delayMs || 0;
  const durationMs = options.durationMs || 260;
  const easing = options.easing || "cubic-bezier(0.2, 0.75, 0.2, 1)";
  const toRect = element.getBoundingClientRect();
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
  const { card, slotIndex, fromRect, delayMs, durationMs } = completionAnimation;
  const slotEl = completeRunSlotsEl.querySelector(`.run-slot[data-slot-index="${slotIndex}"]`);
  const targetCardEl = slotEl?.querySelector(`.run-slot-card[data-card-id="${card.id}"]`);
  if (!slotEl || !targetCardEl || !fromRect) {
    return;
  }

  targetCardEl.classList.add("run-slot-incoming");
  slotEl.classList.add("receiving-complete");

  const toRect = targetCardEl.getBoundingClientRect();
  for (let i = 0; i < COMPLETION_RUN_CARD_COUNT; i += 1) {
    const rank = COMPLETION_RUN_CARD_COUNT - i;
    const animCard = {
      ...card,
      rank,
      id: `${card.id}-complete-anim-${rank}`
    };
    const isFaceDown = rank !== 1;

    const flyer = document.createElement("div");
    flyer.className = "card completion-flyer completion-flyer-run";
    flyer.dataset.face = isFaceDown ? "down" : "up";
    flyer.dataset.rank = String(animCard.rank);
    flyer.dataset.suit = animCard.suit;
    if (shouldUseDeferredArt(isFaceDown)) {
      flyer.classList.add("pending-art");
    } else {
      flyer.innerHTML = cardSvgMarkup(animCard, isFaceDown);
    }
    applyCardArt(flyer, animCard, isFaceDown);

    const fromOffsetX = (i % 3) * 2;
    const fromOffsetY = -i * 2;
    const toOffsetX = Math.min(i, 8) * 0.9;
    const toOffsetY = Math.min(i, 8) * 1.6;

    flyer.style.position = "fixed";
    flyer.style.left = `${fromRect.left + fromOffsetX}px`;
    flyer.style.top = `${fromRect.top + fromOffsetY}px`;
    flyer.style.width = `${fromRect.width}px`;
    flyer.style.height = `${fromRect.height}px`;
    flyer.style.zIndex = String(1200 + i);
    flyer.style.pointerEvents = "none";
    flyer.style.margin = "0";
    flyer.style.transformOrigin = "top left";
    flyer.style.willChange = "transform, opacity";

    const dx = toRect.left - (fromRect.left + fromOffsetX) + toOffsetX;
    const dy = toRect.top - (fromRect.top + fromOffsetY) + toOffsetY;
    const sx = fromRect.width > 0 ? toRect.width / fromRect.width : 1;
    const sy = fromRect.height > 0 ? toRect.height / fromRect.height : 1;
    const cardDelayMs = delayMs + (i * COMPLETION_CARD_STAGGER_MS);
    const targetOpacity = rank === 1 ? 0.24 : 0.34;

    document.body.appendChild(flyer);

    window.requestAnimationFrame(() => {
      flyer.style.transition = `transform ${durationMs}ms cubic-bezier(0.14, 0.92, 0.18, 1) ${cardDelayMs}ms, opacity ${durationMs}ms ease ${cardDelayMs}ms`;
      flyer.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
      flyer.style.opacity = String(targetOpacity);
    });

    window.setTimeout(() => {
      flyer.remove();
    }, durationMs + cardDelayMs + 60);
  }

  const settleDelay = delayMs + ((COMPLETION_RUN_CARD_COUNT - 1) * COMPLETION_CARD_STAGGER_MS);
  window.setTimeout(() => {
    targetCardEl.classList.remove("run-slot-incoming");
    slotEl.classList.remove("receiving-complete");
    slotEl.classList.add("run-slot-landed");
    window.setTimeout(() => slotEl.classList.remove("run-slot-landed"), 700);
  }, durationMs + settleDelay + 80);
}

function pickVictoryAnimationChoice() {
  if (!userPreferences || !userPreferences.animation) return 'return';
  const t = userPreferences.animation.victoryAnimationType || 'return';
  if (t === 'random') {
    const pool = ['return', 'waterfall', 'fanout', 'royalMarch', 'reverseBuild', 'waterwheel', 'shuffle'];
    return pool[Math.floor(Math.random() * pool.length)];
  }
  return t;
}

function playReturnAnimation(completedRunCards, options = {}) {
  if (!completedRunCards || completedRunCards.length === 0) return;
  const boardRect = boardEl.getBoundingClientRect();
  if (boardRect.width < 120 || boardRect.height < 120) return;

  const runCount = getAnimRunCount(options);

  victoryReturnAnimationRunning = true;
  let latestEndMs = 0;
  const columnEls = Array.from(boardEl.querySelectorAll('.column'));

  completedRunCards.forEach((card, slotIndex) => {
    const slotEl = completeRunSlotsEl.querySelector(`.run-slot[data-slot-index="${slotIndex}"]`);
    if (!slotEl) return;

    const targetColumnIndex = slotIndex % columnEls.length;
    const targetColumn = columnEls[targetColumnIndex];
    if (!targetColumn) return;

    const slotRect = slotEl.getBoundingClientRect();
    slotEl.classList.remove('complete', 'receiving-complete', 'run-slot-landed');
    slotEl.replaceChildren();
    const columnRect = targetColumn.getBoundingClientRect();
    const { cardWidth, cardHeight } = getCardDimensions();
    // Compute flyer origin so the flyer matches the board card display size
    const initialLeft = slotRect.left + (slotRect.width - cardWidth) / 2;
    const initialTop = slotRect.top + (slotRect.height - cardHeight) / 2;

    for (let i = 0; i < runCount; i += 1) {
      const rank = runCount - i;
      const animCard = { ...card, rank, id: `${card.id}-victory-anim-${rank}` };

      const flyer = document.createElement('div');
      flyer.className = 'card victory-return-flyer';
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
      flyer.style.zIndex = String(1000 + slotIndex * 20 + i);
      flyer.style.pointerEvents = 'none';
      flyer.style.margin = '0';
      flyer.style.transformOrigin = 'top left';
      flyer.style.willChange = 'transform';

      const dx = columnRect.left - initialLeft;
      const dy = columnRect.top - initialTop;
      const sx = cardWidth > 0 ? columnRect.width / cardWidth : 1;
      const sy = cardHeight > 0 ? columnRect.height / cardHeight : 1;

      const cardDelayMs = slotIndex * 110 + i * 35;
      const durationMs = 1100;

      document.body.appendChild(flyer);
      void flyer.offsetHeight; // force reflow so initial position is committed before transition starts

      window.requestAnimationFrame(() => {
        flyer.style.transition = `transform ${durationMs}ms cubic-bezier(0.2, 0.75, 0.2, 1) ${cardDelayMs}ms`;
        flyer.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
      });

      window.setTimeout(() => {
        if (!options.dev) {
          // Don't remove the flyer; keep it visible as the final result
          flyer.style.transition = 'none';
          flyer.style.willChange = '';
        } else {
          flyer.remove();
        }
      }, durationMs + cardDelayMs + 60);

      latestEndMs = Math.max(latestEndMs, cardDelayMs + durationMs);
    }
  });

  window.setTimeout(() => {
    // Hide run slot previews so they don't show behind the animated cards
    if (completeRunSlotsEl) {
      completeRunSlotsEl.style.visibility = 'hidden';
    }
    victoryReturnAnimationRunning = false;
  }, latestEndMs + 260);
}

function animateWaterfall(completedRunCards, options = {}) {
  const runCount = getAnimRunCount(options);
  victoryReturnAnimationRunning = true;
  const boardRect = boardEl.getBoundingClientRect();
  // Use broader areas of the board for gathering and final pile so the
  // celebration uses more of the table space instead of clustering near
  // the top; this produces a more expansive, less static effect.
  const gatherPoint = { x: boardRect.left + boardRect.width / 2, y: boardRect.top + boardRect.height * 0.35 };
  const finalPile = { x: boardRect.left + boardRect.width / 2 - 40, y: boardRect.top + boardRect.height * 0.7 };
  let latest = 0;

  completedRunCards.forEach((card, slotIndex) => {
    const slotEl = completeRunSlotsEl.querySelector(`.run-slot[data-slot-index="${slotIndex}"]`);
    if (!slotEl) return;
    const slotRect = slotEl.getBoundingClientRect();

    const { cardWidth, cardHeight } = getCardDimensions();
    const initialLeft = slotRect.left + (slotRect.width - cardWidth) / 2;
    const initialTop = slotRect.top + (slotRect.height - cardHeight) / 2;

    for (let i = 0; i < runCount; i += 1) {
      const rank = runCount - i;
      const animCard = { ...card, rank, id: `${card.id}-waterfall-${rank}` };
      const flyer = document.createElement('div');
      flyer.className = 'card victory-waterfall-flyer';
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
      flyer.style.zIndex = String(2000 + slotIndex * 50 + i);
      flyer.style.pointerEvents = 'none';
      flyer.style.margin = '0';
      flyer.style.transformOrigin = 'top left';
      flyer.style.willChange = 'transform, opacity';

      document.body.appendChild(flyer);
      void flyer.offsetHeight; // force reflow so initial position is committed before transition starts

      const delay1 = slotIndex * 60 + i * 15;
      const dur1 = 420;
      const dur2 = 320;

      window.requestAnimationFrame(() => {
        flyer.style.transition = `transform ${dur1}ms cubic-bezier(0.2,0.8,0.2,1) ${delay1}ms, opacity ${dur1}ms linear ${delay1}ms`;
        const dx1 = gatherPoint.x - initialLeft + (Math.random() * 12 - 6);
        const dy1 = gatherPoint.y - initialTop + (Math.random() * 6 - 3);
        flyer.style.transform = `translate(${dx1}px, ${dy1}px) scale(0.95)`;
      });

      window.setTimeout(() => {
        window.requestAnimationFrame(() => {
          flyer.style.transition = `transform ${dur2}ms cubic-bezier(0.2,0.8,0.2,1) 0ms, opacity ${dur2}ms linear 0ms`;
          const dx2 = finalPile.x - initialLeft + (Math.random() * 40 - 20);
          const dy2 = finalPile.y - initialTop + (Math.random() * 40 - 20);
          flyer.style.transform = `translate(${dx2}px, ${dy2}px) scale(0.6)`;
          flyer.style.opacity = '0.9';
        });
      }, delay1 + dur1 + 20);

      window.setTimeout(() => {
        flyer.remove();
      }, delay1 + dur1 + dur2 + 240);

      latest = Math.max(latest, delay1 + dur1 + dur2 + 240);
    }
  });

  window.setTimeout(() => {
    // Hide run slot previews so they don't show behind the animated cards
    if (completeRunSlotsEl) {
      completeRunSlotsEl.style.visibility = 'hidden';
    }
    window.setTimeout(() => { victoryReturnAnimationRunning = false; }, 300);
  }, latest + 300);
}

// (rest of file omitted for brevity)
