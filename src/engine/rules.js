/** @typedef {import('./types').Card} Card */
/** @typedef {import('./types').Column} Column */
/** @typedef {import('./types').GameState} GameState */

/**
 * @param {Column} column
 * @returns {Card | null}
 */
function topCard(column) {
  return column.up[column.up.length - 1] || null;
}

/**
 * @param {Card[]} cards
 * @returns {boolean}
 */
function isDescendingSameSuit(cards) {
  if (cards.length <= 1) {
    return true;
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

/**
 * @param {Column} column
 * @param {number} startIndex
 * @returns {boolean}
 */
function isMovableRun(column, startIndex) {
  const cards = column.up.slice(startIndex);
  return cards.length > 0 && isDescendingSameSuit(cards);
}

/**
 * @param {Card} movingHead
 * @param {Column} destinationColumn
 * @returns {boolean}
 */
function canPlaceOnDestination(movingHead, destinationColumn) {
  const destinationTop = topCard(destinationColumn);
  if (!destinationTop) {
    return true;
  }

  return destinationTop.rank === movingHead.rank + 1;
}

/**
 * @param {GameState} state
 * @returns {boolean}
 */
function legalStockDeal(state) {
  if (state.stockDeals.length === 0) {
    return false;
  }

  return state.columns.every((column) => column.up.length > 0 || column.down.length > 0);
}

/**
 * @param {Column} column
 * @returns {number}
 */
function findCompletedRunStart(column) {
  if (column.up.length < 13) {
    return -1;
  }

  const candidate = column.up.slice(column.up.length - 13);
  const isRun = isDescendingSameSuit(candidate) && candidate[0].rank === 13 && candidate[12].rank === 1;
  return isRun ? column.up.length - 13 : -1;
}

/**
 * @param {GameState} state
 * @returns {import('./types').MoveCommand[]}
 */
function enumerateLegalMoves(state) {
  const moves = [];

  for (let sourceIndex = 0; sourceIndex < state.columns.length; sourceIndex += 1) {
    const source = state.columns[sourceIndex];
    for (let startIndex = 0; startIndex < source.up.length; startIndex += 1) {
      if (!isMovableRun(source, startIndex)) {
        continue;
      }

      const movingHead = source.up[startIndex];
      for (let targetIndex = 0; targetIndex < state.columns.length; targetIndex += 1) {
        if (sourceIndex === targetIndex) {
          continue;
        }

        const destination = state.columns[targetIndex];
        if (canPlaceOnDestination(movingHead, destination)) {
          moves.push({
            type: "MOVE",
            sourceColumn: sourceIndex,
            startIndex,
            targetColumn: targetIndex
          });
        }
      }
    }
  }

  return moves;
}

module.exports = {
  topCard,
  isDescendingSameSuit,
  isMovableRun,
  canPlaceOnDestination,
  legalStockDeal,
  findCompletedRunStart,
  enumerateLegalMoves
};
