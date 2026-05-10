/** @typedef {import('./types').GameState} GameState */
/** @typedef {import('./types').Card} Card */
/** @typedef {import('./types').MoveCommand} MoveCommand */

const { buildDeck } = require("./deck");
const { createSeededRandom } = require("./rng");
const { shuffle } = require("./shuffle");
const { enumerateLegalMoves, findCompletedRunStart, legalStockDeal } = require("./rules");

function createEmptyColumns() {
  return Array.from({ length: 10 }, () => ({ down: [], up: [] }));
}

/**
 * @param {GameState} state
 * @returns {GameState}
 */
function cloneState(state) {
  return structuredClone(state);
}

/**
 * @param {{mode:number, seed: string|number}} options
 * @returns {GameState}
 */
function createInitialState({ mode, seed }) {
  const random = createSeededRandom(seed);
  const shuffled = shuffle(buildDeck(mode), random);
  const columns = createEmptyColumns();

  let cursor = 0;
  for (let columnIndex = 0; columnIndex < 10; columnIndex += 1) {
    const cardCount = columnIndex < 4 ? 6 : 5;
    const cards = shuffled.slice(cursor, cursor + cardCount);
    cursor += cardCount;

    const down = cards.slice(0, cards.length - 1);
    const up = [cards[cards.length - 1]];
    columns[columnIndex] = { down, up };
  }

  const stock = shuffled.slice(cursor);
  const stockDeals = [];
  for (let i = 0; i < stock.length; i += 10) {
    stockDeals.push(stock.slice(i, i + 10));
  }

  const state = {
    mode,
    seed: String(seed),
    columns,
    stockDeals,
    completedRuns: 0,
    completedRunCards: [],
    score: 500,
    moves: 0,
    status: "in_progress",
    commandSequence: 0,
    commandLog: []
  };

  return state;
}

/**
 * @param {GameState} state
 */
function autoRemoveCompletedRuns(state) {
  for (let columnIndex = 0; columnIndex < state.columns.length; columnIndex += 1) {
    const column = state.columns[columnIndex];
    let start = findCompletedRunStart(column);
    while (start !== -1) {
      const completedRun = column.up.slice(start, start + 13);
      column.up.splice(start, 13);
      state.completedRuns += 1;
      state.completedRunCards = state.completedRunCards || [];
      state.completedRunCards.push(completedRun[completedRun.length - 1]);
      state.score += 100;
      if (column.up.length === 0 && column.down.length > 0) {
        column.up.push(column.down.pop());
      }
      start = findCompletedRunStart(column);
    }
  }
}

/**
 * @param {GameState} state
 */
function refreshGameStatus(state) {
  if (state.completedRuns >= 8) {
    state.status = "won";
    return;
  }

  const legalMoves = enumerateLegalMoves(state);
  const canDeal = legalStockDeal(state);
  if (legalMoves.length === 0 && !canDeal) {
    state.status = "lost";
    return;
  }

  state.status = "in_progress";
}

module.exports = {
  createInitialState,
  cloneState,
  autoRemoveCompletedRuns,
  refreshGameStatus
};
