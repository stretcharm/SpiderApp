const { enumerateLegalMoves } = require("./rules");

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
      score += 120;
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

function getRankedHints(state) {
  return getRankedMoves(state).filter((move) => {
    return isHintWorthy(state, move);
  });
}

function getBestHint(state) {
  const ranked = getRankedHints(state);
  return ranked.length > 0 ? ranked[0] : null;
}

module.exports = {
  getRankedMoves,
  getRankedHints,
  getBestHint
};
