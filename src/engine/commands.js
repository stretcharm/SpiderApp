/** @typedef {import('./types').GameState} GameState */
/** @typedef {import('./types').Command} Command */
/** @typedef {import('./types').ApplyCommandResult} ApplyCommandResult */

const { stateHash } = require("./hash");
const {
  canPlaceOnDestination,
  isMovableRun,
  legalStockDeal
} = require("./rules");
const {
  cloneState,
  autoRemoveCompletedRuns,
  refreshGameStatus
} = require("./state");

function logCommand(state, command, beforeHash, afterHash) {
  state.commandSequence += 1;
  state.commandLog.push({
    sequence: state.commandSequence,
    command,
    beforeHash,
    afterHash
  });
}

/**
 * @param {GameState} state
 * @param {import('./types').MoveCommand} command
 */
function applyMove(state, command) {
  const { sourceColumn, startIndex, targetColumn } = command;
  const source = state.columns[sourceColumn];
  const destination = state.columns[targetColumn];

  if (!source || !destination) {
    throw new Error("Invalid source or destination column");
  }

  if (!isMovableRun(source, startIndex)) {
    throw new Error("Illegal move: source run is not movable");
  }

  const movingCards = source.up.slice(startIndex);
  if (!canPlaceOnDestination(movingCards[0], destination)) {
    throw new Error("Illegal move: destination cannot accept run");
  }

  source.up = source.up.slice(0, startIndex);
  destination.up.push(...movingCards);
  state.moves += 1;
  state.score -= 1;

  if (source.up.length === 0 && source.down.length > 0) {
    source.up.push(source.down.pop());
  }
}

/**
 * @param {GameState} state
 */
function applyDealStock(state) {
  if (!legalStockDeal(state)) {
    throw new Error("Illegal stock deal");
  }

  const deal = state.stockDeals.shift();
  for (let i = 0; i < 10; i += 1) {
    state.columns[i].up.push(deal[i]);
  }
}

/**
 * @param {GameState} prevState
 * @param {import('./types').Command} command
 * @returns {ApplyCommandResult}
 */
function applyCommand(prevState, command) {
  const state = cloneState(prevState);
  const beforeHash = stateHash(state);

  if (state.status !== "in_progress") {
    throw new Error("Game is already complete");
  }

  if (command.type === "MOVE") {
    applyMove(state, command);
  } else if (command.type === "DEAL_STOCK") {
    applyDealStock(state);
  } else {
    throw new Error(`Unsupported command type: ${command.type}`);
  }

  autoRemoveCompletedRuns(state);
  refreshGameStatus(state);

  const afterHash = stateHash(state);
  logCommand(state, command, beforeHash, afterHash);

  return {
    state,
    logEntry: state.commandLog[state.commandLog.length - 1]
  };
}

module.exports = {
  applyCommand
};
