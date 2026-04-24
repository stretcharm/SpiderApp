const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const stockPileEl = document.getElementById("stockPile");
const stockStackEl = document.getElementById("stockStack");
const stockCountEl = document.getElementById("stockCount");
const completeRunSlotsEl = document.getElementById("completeRunSlots");
const helpDialogEl = document.getElementById("helpDialog");
const modeSelectEl = document.getElementById("modeSelect");
const themeSelectEl = document.getElementById("themeSelect");
const newGameButtonEl = document.getElementById("newGameButton");
const restartButtonEl = document.getElementById("restartButton");
const dealButtonEl = document.getElementById("dealButton");
const undoButtonEl = document.getElementById("undoButton");
const redoButtonEl = document.getElementById("redoButton");
const hintButtonEl = document.getElementById("hintButton");
const helpButtonEl = document.getElementById("helpButton");

// Card asset set (can be changed at runtime by the chooser).
// Supported values: 'builtin' (or null), 'hayeah', 'external-vectorcards', 'htdebeer'
let CARD_ASSET_SET = 'hayeah';

function rankToName(rank) {
  if (rank === 1) return 'ace';
  if (rank === 11) return 'jack';
  if (rank === 12) return 'queen';
  if (rank === 13) return 'king';
  return String(rank);
}

function suitToName(suit) {
  return { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' }[suit] || suit;
}

function hayeahFilenameForCard(card) {
  const rankName = rankToName(card.rank);
  const suitName = suitToName(card.suit);
  return `${rankName}_of_${suitName}.svg`;
}

function externalVectorFilenameForCard(card) {
  // external-vectorcards uses filenames like 'spades-ace.svg' and 'clubs-10.svg'
  const suit = suitToName(card.suit); // 'spades', 'hearts', 'clubs', 'diamonds'
  const rankName = rankToName(card.rank);
  return `${suit}-${rankName}.svg`;
}

function htdebeerIdForCard(card) {
  // htdebeer/svg-cards.svg exposes ids like 'spade_10', 'diamond_queen', 'club_1'
  const suitMap = { S: 'spade', H: 'heart', C: 'club', D: 'diamond' };
  const suit = suitMap[card.suit] || card.suit;
  let rankPart;
  if (card.rank === 1) rankPart = '1';
  else if (card.rank === 11) rankPart = 'jack';
  else if (card.rank === 12) rankPart = 'queen';
  else if (card.rank === 13) rankPart = 'king';
  else rankPart = String(card.rank);
  return `${suit}_${rankPart}`;
}

// Try to replace the inline SVG with an external SVG/image from the selected set.
function tryLoadExternalArt(cardEl, card, isFaceDown) {
  if (!CARD_ASSET_SET || CARD_ASSET_SET === 'builtin') return;
  if (isFaceDown) return; // keep built-in back design for now

  try {
    if (CARD_ASSET_SET === 'hayeah') {
      const base = `/assets/cards/hayeah/svg-cards`;
      const filename = hayeahFilenameForCard(card);
      const url = `${base}/${filename}`;
      const img = new Image();
      img.className = 'card-art';
      img.alt = cardFullLabel(card);
      img.onload = function () {
        cardEl.innerHTML = '';
        cardEl.appendChild(img);
      };
      img.onerror = function () {
        // fallback to built-in
      };
      img.src = url;
    } else if (CARD_ASSET_SET === 'external-vectorcards') {
      const base = `/assets/cards/external-vectorcards/svg`;
      const filename = externalVectorFilenameForCard(card);
      const url = `${base}/${filename}`;
      const img = new Image();
      img.className = 'card-art';
      img.alt = cardFullLabel(card);
      img.onload = function () {
        cardEl.innerHTML = '';
        cardEl.appendChild(img);
      };
      img.onerror = function () {
        // fallback to built-in
      };
      img.src = url;
    } else if (CARD_ASSET_SET === 'htdebeer') {
      const id = htdebeerIdForCard(card);
      const svg = `<svg class="card-art" viewBox="0 0 169 244" preserveAspectRatio="none" aria-hidden="true"><use href="/assets/cards/htdebeer/svg-cards.svg#${id}"></use></svg>`;
      cardEl.innerHTML = svg;
    }
  } catch (err) {
    // ignore and keep builtin
  }
}

let state = null;
let activeSeed = "";
let selection = null;
let clickCycle = null;
let pointerContext = null;
let historyPast = [];
let historyFuture = [];
let hintCount = 0;
let elapsedBaseMs = 0;
let elapsedStartedAtMs = Date.now();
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
let completionRecorded = false;
let saveTimeout = null;

if (window.spiderProgression && window.spiderProgression.createDefaultProgression) {
  progressionState = window.spiderProgression.createDefaultProgression();
}

function randomSeed() {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

function elapsedMs() {
  return elapsedBaseMs + (Date.now() - elapsedStartedAtMs);
}

function formatElapsed(totalMs) {
  const totalSeconds = Math.floor(totalMs / 1000);
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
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
  const map = {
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
  return map[rank] || [];
}

function cardSvgMarkup(card, isFaceDown) {
  if (isFaceDown) {
    return `
      <svg class="card-art" viewBox="0 0 180 250" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="backGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--card-back-a)" />
            <stop offset="100%" stop-color="var(--card-back-b)" />
          </linearGradient>
          <pattern id="cross" width="18" height="18" patternUnits="userSpaceOnUse">
            <path d="M0 0 L18 18 M18 0 L0 18" stroke="rgba(255,255,255,0.22)" stroke-width="2" />
          </pattern>
        </defs>
        <rect x="4" y="4" width="172" height="242" rx="14" fill="url(#backGrad)" />
        <rect x="14" y="14" width="152" height="222" rx="10" fill="url(#cross)" />
      </svg>
    `;
  }

  const rank = cardLabel(card);
  const suit = cardSuitSymbol(card);
  const suitColor = cardSuitColor(card);
  const pips = getPipPositions(card.rank);
  const pipMarkup = pips
    .map(([x, y]) => {
      return `<text x="${x}" y="${y}" text-anchor="middle" font-size="26" font-family="'Trebuchet MS', 'Segoe UI', sans-serif" fill="${suitColor}">${suit}</text>`;
    })
    .join("");

  if (card.rank >= 11) {
    return `
      <svg class="card-art" viewBox="0 0 180 250" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="frontGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--card-front-a)" />
            <stop offset="100%" stop-color="var(--card-front-b)" />
          </linearGradient>
        </defs>
        <rect x="4" y="4" width="172" height="242" rx="14" fill="url(#frontGrad)" />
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
        <linearGradient id="frontGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--card-front-a)" />
          <stop offset="100%" stop-color="var(--card-front-b)" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="172" height="242" rx="14" fill="url(#frontGrad)" />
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

function startNewGame(seed) {
  const mode = Number(modeSelectEl.value);
  activeSeed = seed;
  state = window.spiderEngine.createInitialState({ mode, seed: activeSeed });
  selection = null;
  clickCycle = null;
  historyPast = [];
  historyFuture = [];
  hintCount = 0;
  elapsedBaseMs = 0;
  elapsedStartedAtMs = Date.now();
  completionRecorded = false;
  queueSave();
  render();
}

function cloneState(value) {
  return JSON.parse(JSON.stringify(value));
}

function getBoardHash() {
  return window.spiderEngine.stateHash(state);
}

function runFromCard(column, index) {
  if (index < 0 || !state.columns[column]) {
    return null;
  }
  return { sourceColumn: column, startIndex: index };
}

function legalMovesForSource(sourceColumn, startIndex) {
  return window.spiderEngine.getRankedMoves(state).filter((move) => {
    return move.sourceColumn === sourceColumn && move.startIndex === startIndex;
  });
}

function applyMove(move) {
  const previousStatus = state.status;
  historyPast.push(cloneState(state));
  historyFuture = [];
  const result = window.spiderEngine.applyCommand(state, move);
  state = result.state;
  selection = null;
  clickCycle = null;
  handleCompletion(previousStatus);
  queueSave();
  render();
}

function undoMove() {
  if (historyPast.length === 0) {
    statusEl.textContent = "No undo history.";
    return;
  }
  historyFuture.push(cloneState(state));
  state = historyPast.pop();
  selection = null;
  clickCycle = null;
  completionRecorded = state.status !== "in_progress";
  queueSave();
  render();
}

function redoMove() {
  if (historyFuture.length === 0) {
    statusEl.textContent = "No redo history.";
    return;
  }
  historyPast.push(cloneState(state));
  state = historyFuture.pop();
  selection = null;
  clickCycle = null;
  completionRecorded = state.status !== "in_progress";
  queueSave();
  render();
}

function showHint() {
  const hint = window.spiderEngine.getBestHint(state);
  if (!hint) {
    statusEl.textContent = "No legal hint available.";
    return;
  }
  selection = {
    sourceColumn: hint.sourceColumn,
    startIndex: hint.startIndex
  };
  hintCount += 1;
  queueSave();
  statusEl.textContent = `Hint: move column ${hint.sourceColumn + 1} to column ${hint.targetColumn + 1}.`;
  render();
}

function persistProgression() {
  if (!window.spiderApi) {
    return;
  }
  window.spiderApi.saveStats(progressionState.byMode);
  window.spiderApi.saveAchievements(progressionState.achievements);
}

function handleCompletion(previousStatus) {
  if (previousStatus !== "in_progress") {
    return;
  }
  if (state.status === "in_progress" || completionRecorded) {
    return;
  }

  if (!window.spiderProgression || !window.spiderProgression.recordGameResult) {
    completionRecorded = true;
    return;
  }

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
  persistProgression();
}

function buildSnapshot() {
  return {
    version: 1,
    state,
    activeSeed,
    selection,
    clickCycle,
    historyPast,
    historyFuture,
    hintCount,
    elapsedMs: elapsedMs(),
    theme: themeSelectEl.value
  };
}

function queueSave() {
  if (!window.spiderApi) {
    return;
  }
  if (saveTimeout) {
    window.clearTimeout(saveTimeout);
  }
  saveTimeout = window.setTimeout(() => {
    window.spiderApi.saveGame(buildSnapshot());
  }, 150);
}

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
    progressionState.byMode = savedStats;
  }
  if (savedAchievements) {
    progressionState.achievements = savedAchievements;
  }

  if (!savedGame || !savedGame.state) {
    return false;
  }

  state = savedGame.state;
  activeSeed = savedGame.activeSeed;
  selection = savedGame.selection;
  clickCycle = savedGame.clickCycle;
  historyPast = savedGame.historyPast || [];
  historyFuture = savedGame.historyFuture || [];
  hintCount = savedGame.hintCount || 0;
  elapsedBaseMs = savedGame.elapsedMs || 0;
  elapsedStartedAtMs = Date.now();
  completionRecorded = state.status !== "in_progress";
  if (savedGame.theme) {
    themeSelectEl.value = savedGame.theme;
  }
  modeSelectEl.value = String(state.mode);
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
    statusEl.textContent = "No legal destination for selected run.";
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

  if (
    selection &&
    selection.sourceColumn === source.sourceColumn &&
    selection.startIndex === source.startIndex
  ) {
    clickToMove(source.sourceColumn, source.startIndex);
    return;
  }

  selection = source;
  render();
}

function onPointerDown(event) {
  const cardEl = event.target.closest(".card[data-face='up']");
  if (!cardEl) {
    return;
  }

  pointerContext = {
    pointerId: event.pointerId,
    sourceColumn: Number(cardEl.dataset.column),
    startIndex: Number(cardEl.dataset.index),
    startX: event.clientX,
    startY: event.clientY,
    moved: false
  };

  boardEl.setPointerCapture(event.pointerId);
}

function onPointerMove(event) {
  if (!pointerContext || event.pointerId !== pointerContext.pointerId) {
    return;
  }

  pointerContext.moved =
    pointerContext.moved ||
    window.spiderInteraction.classifyPointerAction({
      startX: pointerContext.startX,
      startY: pointerContext.startY,
      endX: event.clientX,
      endY: event.clientY,
      threshold: 8
    }) === "drag";
}

function onPointerUp(event) {
  if (!pointerContext || event.pointerId !== pointerContext.pointerId) {
    return;
  }

  let handled = false;
  const release = pointerContext;
  pointerContext = null;
  boardEl.releasePointerCapture(event.pointerId);

  if (release.moved) {
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const targetCol = element?.closest(".column");
    if (targetCol) {
      const move = {
        type: "MOVE",
        sourceColumn: release.sourceColumn,
        startIndex: release.startIndex,
        targetColumn: Number(targetCol.dataset.column)
      };
      try {
        applyMove(move);
        handled = true;
      } catch {
        statusEl.textContent = "Illegal drag target.";
      }
    }
  }

  if (!handled) {
    onCardActivate(release.sourceColumn, release.startIndex);
  }
}

function bindKeyboard() {
  window.addEventListener("keydown", (event) => {
    const action = window.spiderInteraction.keyboardActionFromEvent({
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey
    });

    if (action === "undo") {
      undoMove();
    } else if (action === "redo") {
      redoMove();
    } else if (action === "new_game") {
      startNewGame(randomSeed());
    } else if (action === "restart_seed") {
      startNewGame(activeSeed);
    } else if (action === "deal_stock") {
      try {
        applyMove({ type: "DEAL_STOCK" });
      } catch {
        statusEl.textContent = "Cannot deal stock right now.";
      }
    } else if (action === "hint") {
      showHint();
    }
  });
}

/**
 * Optimizes card sizing for responsive layout based on available space and stack heights
 * Maintains proportions and overlap while maximizing card size
 */
function optimizeCardSizing() {
  const windowWidth = window.innerWidth;
  const windowHeight = window.innerHeight;
  const boardEl = document.getElementById("board");
  
  // Calculate available space (accounting for UI elements)
  const availableWidth = windowWidth - 32; // padding
  const availableHeight = windowHeight - 290; // header + margins
  
  // Get current grid settings
  const boardColumns = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--board-columns") || "10");
  const boardGap = 10;
  
  // Calculate theoretical column width based on available space
  const totalGapWidth = (boardColumns - 1) * boardGap + 28; // 14px padding on each side
  const availableColumnsWidth = availableWidth - totalGapWidth;
  const columnWidth = availableColumnsWidth / boardColumns;
  
  // Calculate card height based on 180:250 aspect ratio (0.72)
  const cardHeight = columnWidth / (180 / 250);
  
  // Get the longest stack to ensure most content is visible without scrolling
  let maxStackHeight = 0;
  if (state && state.columns) {
    state.columns.forEach((column) => {
      const stackSize = column.down.length + column.up.length;
      maxStackHeight = Math.max(maxStackHeight, stackSize);
    });
  }
  
  // Calculate overlap based on column width and available height
  // Default overlap is ~72% of card height, adjust based on stack depth
  let overlapPercent = 0.73;
  
  if (maxStackHeight > 0) {
    // For very deep stacks, reduce overlap to fit more cards in viewport
    // Common max stack: ~15-20 cards; target ~3-4 full heights of content max
    const targetVisibleHeight = availableHeight * 0.85; // Use 85% of available height
    const cardHeightWithOverlap = cardHeight * (1 - overlapPercent);
    const estimatedStackHeight = cardHeight + (maxStackHeight - 1) * cardHeightWithOverlap;
    
    // If stack is too tall, increase overlap to compress vertically
    if (estimatedStackHeight > targetVisibleHeight && maxStackHeight > 8) {
      // Progressive increase in overlap for deeper stacks
      // At 15 cards with 80px cards: each additional depth costs ~22px with 73% overlap
      // Target: fit in available height
      const needToFit = (cardHeight + (maxStackHeight - 1) * cardHeightWithOverlap) / targetVisibleHeight;
      if (needToFit > 1) {
        overlapPercent = Math.min(0.88, 0.73 + (needToFit - 1) * 0.15);
      }
    }
  }
  
  // Update CSS variables for responsive scaling
  const overlapPixels = Math.round(cardHeight * overlapPercent);
  document.documentElement.style.setProperty("--card-overlap", `${overlapPixels}px`);
  document.documentElement.style.setProperty("--card-overlap-percent", String(overlapPercent));
}

let resizeTimeout = null;

function handleWindowResize() {
  if (resizeTimeout) {
    clearTimeout(resizeTimeout);
  }
  
  // Debounce resize calculations (150ms)
  resizeTimeout = setTimeout(() => {
    optimizeCardSizing();
  }, 150);
}


function render() {
  boardEl.innerHTML = "";
  renderTopLane();

  document.body.classList.toggle("celebrate", state.status === "won");

  state.columns.forEach((column, columnIndex) => {
    const columnEl = document.createElement("div");
    columnEl.className = "column";
    columnEl.dataset.column = String(columnIndex);

    column.down.forEach((card, downIndex) => {
      const cardEl = document.createElement("div");
      cardEl.className = "card";
      cardEl.dataset.face = "down";
      cardEl.dataset.column = String(columnIndex);
      cardEl.dataset.index = String(downIndex);
      cardEl.dataset.rank = String(card.rank);
      cardEl.dataset.suit = card.suit;
      cardEl.dataset.label = cardFullLabel(card);
      cardEl.innerHTML = cardSvgMarkup(card, true);
      columnEl.appendChild(cardEl);
      tryLoadExternalArt(cardEl, card, true);
    });

    column.up.forEach((card, upIndex) => {
      const cardEl = document.createElement("div");
      cardEl.className = "card";
      cardEl.dataset.face = "up";
      cardEl.dataset.column = String(columnIndex);
      cardEl.dataset.index = String(upIndex);
      cardEl.dataset.rank = String(card.rank);
      cardEl.dataset.suit = card.suit;
      cardEl.dataset.label = cardFullLabel(card);
      cardEl.innerHTML = cardSvgMarkup(card, false);

      if (
        selection &&
        selection.sourceColumn === columnIndex &&
        selection.startIndex === upIndex
      ) {
        cardEl.classList.add("selected");
      }

      columnEl.appendChild(cardEl);
      tryLoadExternalArt(cardEl, card, false);
    });

    boardEl.appendChild(columnEl);
  });

  statusEl.textContent = `Seed: ${activeSeed} | Mode: ${state.mode} | Score: ${state.score} | Moves: ${state.moves} | Time: ${formatElapsed(elapsedMs())} | Runs: ${state.completedRuns} | Status: ${state.status}`;
  
  // Optimize card sizing after render
  optimizeCardSizing();
}

function renderTopLane() {
  stockStackEl.innerHTML = "";
  const dealCount = state.stockDeals.length;
  const stackVisible = Math.min(dealCount, 5);
  for (let i = 0; i < stackVisible; i += 1) {
    const back = document.createElement("div");
    back.className = "card-back-mini";
    back.style.left = `${i * 6}px`;
    back.style.top = `${i * 2}px`;
    stockStackEl.appendChild(back);
  }
  stockCountEl.textContent = `${dealCount} deal${dealCount === 1 ? "" : "s"} left`;

  completeRunSlotsEl.innerHTML = "";
  for (let i = 0; i < 8; i += 1) {
    const slot = document.createElement("div");
    slot.className = "run-slot";
    if (i < state.completedRuns) {
      slot.classList.add("complete");
      slot.textContent = "K-A";
    }
    completeRunSlotsEl.appendChild(slot);
  }
}

function wireControls() {
  modeSelectEl.addEventListener("change", () => {
    startNewGame(randomSeed());
  });
  themeSelectEl.addEventListener("change", () => {
    document.documentElement.dataset.theme = themeSelectEl.value;
  });
  newGameButtonEl.addEventListener("click", () => startNewGame(randomSeed()));
  restartButtonEl.addEventListener("click", () => startNewGame(activeSeed));
  dealButtonEl.addEventListener("click", () => {
    try {
      applyMove({ type: "DEAL_STOCK" });
    } catch {
      statusEl.textContent = "Cannot deal stock right now.";
    }
  });
  undoButtonEl.addEventListener("click", undoMove);
  redoButtonEl.addEventListener("click", redoMove);
  hintButtonEl.addEventListener("click", showHint);
  stockPileEl.addEventListener("click", () => {
    try {
      applyMove({ type: "DEAL_STOCK" });
    } catch {
      statusEl.textContent = "Cannot deal stock right now.";
    }
  });
  helpButtonEl.addEventListener("click", () => {
    helpDialogEl.showModal();
  });
}

function wirePointer() {
  boardEl.addEventListener("pointerdown", onPointerDown);
  boardEl.addEventListener("pointermove", onPointerMove);
  boardEl.addEventListener("pointerup", onPointerUp);
}

function wireResize() {
  // Initial optimization on page load and attach resize handler
  optimizeCardSizing();
  window.addEventListener('resize', handleWindowResize);
}

async function bootstrap() {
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
  document.documentElement.dataset.theme = themeSelectEl.value;

  try {
    const restored = await restoreFromPersistence();
    if (!restored) {
      startNewGame(randomSeed());
    } else {
      render();
    }
  } catch (e) {
    startNewGame(randomSeed());
  }

  window.addEventListener('beforeunload', () => {
    if (window.spiderApi) {
      window.spiderApi.saveGame(buildSnapshot());
    }
    persistProgression();
  });
}

bootstrap();
