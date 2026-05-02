function classifyPointerAction({ startX, startY, endX, endY, threshold = 8 }) {
  const dx = Math.abs(endX - startX);
  const dy = Math.abs(endY - startY);
  return dx > threshold || dy > threshold ? "drag" : "click";
}

function resolveCycledMove({ rankedMoves, sourceColumn, startIndex, boardHash, priorCycle }) {
  const moves = rankedMoves.filter(
    (move) => move.sourceColumn === sourceColumn && move.startIndex === startIndex
  );

  if (moves.length === 0) {
    return { move: null, cycle: null };
  }

  let cycleIndex = 0;
  if (
    priorCycle &&
    priorCycle.sourceColumn === sourceColumn &&
    priorCycle.startIndex === startIndex &&
    priorCycle.boardHash === boardHash
  ) {
    cycleIndex = (priorCycle.cycleIndex + 1) % moves.length;
  }

  return {
    move: moves[cycleIndex],
    cycle: {
      sourceColumn,
      startIndex,
      boardHash,
      cycleIndex
    }
  };
}

function resolveCycledHint({ rankedMoves, boardHash, priorCycle }) {
  if (!rankedMoves || rankedMoves.length === 0) {
    return { move: null, cycle: null };
  }

  let cycleIndex = 0;
  if (priorCycle && priorCycle.boardHash === boardHash) {
    cycleIndex = (priorCycle.cycleIndex + 1) % rankedMoves.length;
  }

  return {
    move: rankedMoves[cycleIndex],
    cycle: {
      boardHash,
      cycleIndex,
      totalOptions: rankedMoves.length
    }
  };
}

function keyboardActionFromEvent({ key, ctrlKey, metaKey, shiftKey }) {
  const normalized = String(key || "").toLowerCase();
  if ((ctrlKey || metaKey) && normalized === "z") {
    return "undo";
  }
  // Allow left-arrow as an additional undo shortcut
  if (normalized === "arrowleft") {
    return "undo";
  }
  if ((ctrlKey || metaKey) && normalized === "y") {
    return "redo";
  }
  // Allow right-arrow as an additional redo shortcut
  if (normalized === "arrowright") {
    return "redo";
  }
  if (normalized === "n") {
    return "new_game";
  }
  if (normalized === "r") {
    return "restart_seed";
  }
  if (normalized === "d") {
    return "deal_stock";
  }
  if (normalized === "h") {
    return "hint";
  }
  if (normalized === "?" || (normalized === "/" && Boolean(shiftKey))) {
    return "hint";
  }
  return null;
}

module.exports = {
  classifyPointerAction,
  resolveCycledMove,
  resolveCycledHint,
  keyboardActionFromEvent
};
