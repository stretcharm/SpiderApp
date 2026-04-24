const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const modeSelectEl = document.getElementById("modeSelect");
const themeSelectEl = document.getElementById("themeSelect");
const newGameButtonEl = document.getElementById("newGameButton");
const restartButtonEl = document.getElementById("restartButton");
const dealButtonEl = document.getElementById("dealButton");
const undoButtonEl = document.getElementById("undoButton");
const redoButtonEl = document.getElementById("redoButton");
const hintButtonEl = document.getElementById("hintButton");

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

function render() {
  boardEl.innerHTML = "";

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
      cardEl.textContent = cardLabel(card);
      columnEl.appendChild(cardEl);
    });

    column.up.forEach((card, upIndex) => {
      const cardEl = document.createElement("div");
      cardEl.className = "card";
      cardEl.dataset.face = "up";
      cardEl.dataset.column = String(columnIndex);
      cardEl.dataset.index = String(upIndex);
      cardEl.textContent = cardLabel(card);

      if (
        selection &&
        selection.sourceColumn === columnIndex &&
        selection.startIndex === upIndex
      ) {
        cardEl.classList.add("selected");
      }

      columnEl.appendChild(cardEl);
    });

    boardEl.appendChild(columnEl);
  });

  statusEl.textContent = `Seed: ${activeSeed} | Mode: ${state.mode} | Score: ${state.score} | Moves: ${state.moves} | Time: ${formatElapsed(elapsedMs())} | Runs: ${state.completedRuns} | Status: ${state.status}`;
}

function wireControls() {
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
}

function wirePointer() {
  boardEl.addEventListener("pointerdown", onPointerDown);
  boardEl.addEventListener("pointermove", onPointerMove);
  boardEl.addEventListener("pointerup", onPointerUp);
}

async function bootstrap() {
  wireControls();
  wirePointer();
  bindKeyboard();
  document.documentElement.dataset.theme = themeSelectEl.value;
  try {
    const restored = await restoreFromPersistence();
    if (!restored) {
      startNewGame(randomSeed());
    } else {
      document.documentElement.dataset.theme = themeSelectEl.value;
      render();
    }
  } catch {
    startNewGame(randomSeed());
  }

  window.addEventListener("beforeunload", () => {
    if (window.spiderApi) {
      window.spiderApi.saveGame(buildSnapshot());
    }
    persistProgression();
  });
}

bootstrap();
