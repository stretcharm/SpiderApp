/** @typedef {import('./types').GameState} GameState */
/** @typedef {import('./types').MoveCommand} MoveCommand */

const { enumerateLegalMoves } = require("./rules");

/**
 * @param {GameState} state
 * @param {import('./types').MoveCommand} move
 * @returns {boolean}
 */
function isHintWorthy(state, move) {
  const source = state.columns[move.sourceColumn];
  const destination = state.columns[move.targetColumn];
  const sourceHasHiddenCards = source.down.length > 0;
  const targetIsEmpty = destination.up.length === 0 && destination.down.length === 0;
  const movingHead = source.up[move.startIndex];
  const sourceCardAbove = move.startIndex > 0 ? source.up[move.startIndex - 1] : null;

  const noHiddenCardsAndTargetEmpty = !sourceHasHiddenCards && targetIsEmpty;
  const splitsSameSuitRun =
    sourceCardAbove &&
    sourceCardAbove.suit === movingHead.suit &&
    sourceCardAbove.rank === movingHead.rank + 1;

  return !noHiddenCardsAndTargetEmpty && !splitsSameSuitRun;
}

/**
 * @param {GameState} state
 * @param {import('./types').MoveCommand} move
 * @returns {number}
 */
function evaluateMove(state, move) {
  const source = state.columns[move.sourceColumn];
  const destination = state.columns[move.targetColumn];
  const movingHead = source.up[move.startIndex];
  const sourceCardAbove = move.startIndex > 0 ? source.up[move.startIndex - 1] : null;

  let score = 0;

  const destinationTop = destination.up[destination.up.length - 1] || null;
  if (destinationTop) {
    score += 80;

    if (destinationTop.suit === movingHead.suit) {
      // Prefer moves that form longer same-suit continuations.
      // Compute how many same-suit consecutive cards we would create by
      // moving this run onto the destination. This counts contiguous same-
      // suit descending cards at the destination top plus the same-suit
      // prefix length of the moved run.
      const movedRun = source.up.slice(move.startIndex);
      // Count same-suit prefix in the moved run (starting at movingHead)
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
      for (let i = destination.up.length - 1, lastRank = null; i >= 0; i -= 1) {
        const c = destination.up[i];
        if (c.suit !== movingHead.suit) {
          break;
        }
        if (destSuffixCount === 0) {
          // Ensure top card is the immediate predecessor of movingHead
          if (c.rank === movingHead.rank + 1) {
            destSuffixCount = 1;
            lastRank = c.rank;
          } else {
            break;
          }
        } else {
          if (c.rank === lastRank - 1) {
            destSuffixCount += 1;
            lastRank = c.rank;
          } else {
            break;
          }
        }
      }

      const continuation = destSuffixCount + movedSameSuitPrefix;
      // Base bonus for same-suit target
      score += 120;
      // Extra bonus per additional card in the same-suit continuation
      const SAME_SUIT_BONUS_PER_CARD = 40;
      if (continuation > 1) {
        score += (continuation - 1) * SAME_SUIT_BONUS_PER_CARD;
      }
    }
  }

  const movesEntireUpStack = move.startIndex === 0;
  if (movesEntireUpStack && source.down.length > 0) {
    score += 70;
  }

  const targetIsEmpty = destination.up.length === 0 && destination.down.length === 0;
  if (targetIsEmpty) {
    if (source.down.length > 0 && movesEntireUpStack) {
      score += 10;
    } else {
      score -= 80;
    }
  }

  const splitsSameSuitRun =
    sourceCardAbove &&
    sourceCardAbove.suit === movingHead.suit &&
    sourceCardAbove.rank === movingHead.rank + 1;
  if (splitsSameSuitRun) {
    score -= 160;
  }

  const runLength = source.up.length - move.startIndex;
  score += Math.min(runLength, 13);

  return score;
}

/**
 * @param {GameState} state
 * @returns {Array<import('./types').MoveCommand & { rankScore: number }>} 
 */
function getRankedMoves(state) {
  return enumerateLegalMoves(state)
    .map((move) => ({
      ...move,
      rankScore: evaluateMove(state, move)
    }))
    .sort((a, b) => {
      if (b.rankScore !== a.rankScore) {
        return b.rankScore - a.rankScore;
      }

      if (a.sourceColumn !== b.sourceColumn) {
        return a.sourceColumn - b.sourceColumn;
      }

      if (a.startIndex !== b.startIndex) {
        return a.startIndex - b.startIndex;
      }

      return a.targetColumn - b.targetColumn;
    });
}

/**
 * @param {GameState} state
 * @returns {Array<import('./types').MoveCommand & { rankScore: number }>} 
 */
function getRankedHints(state) {
  return getRankedMoves(state).filter((move) => {
    return isHintWorthy(state, move);
  });
}

/**
 * @param {GameState} state
 * @returns {import('./types').MoveCommand | null}
 */
function getBestHint(state) {
  const ranked = getRankedHints(state);
  return ranked.length > 0 ? ranked[0] : null;
}

module.exports = {
  getRankedMoves,
  getRankedHints,
  getBestHint
};
