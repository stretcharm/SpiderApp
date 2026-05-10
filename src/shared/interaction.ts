export type Cycle = {
  sourceColumn?: number;
  startIndex?: number;
  boardHash: string;
  cycleIndex: number;
  totalOptions?: number;
};

export function classifyPointerAction({ startX, startY, endX, endY, threshold = 8 }: { startX: number; startY: number; endX: number; endY: number; threshold?: number }): 'drag' | 'click' {
  const dx = Math.abs(endX - startX);
  const dy = Math.abs(endY - startY);
  return dx > threshold || dy > threshold ? 'drag' : 'click';
}

export function resolveCycledMove({ rankedMoves, sourceColumn, startIndex, boardHash, priorCycle }: { rankedMoves: any[]; sourceColumn: number; startIndex: number; boardHash: string; priorCycle?: Cycle | null }) {
  const moves = rankedMoves.filter((move) => move.sourceColumn === sourceColumn && move.startIndex === startIndex);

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

export function resolveCycledHint({ rankedMoves, boardHash, priorCycle }: { rankedMoves: any[]; boardHash: string; priorCycle?: Cycle | null }) {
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

export function keyboardActionFromEvent({ key, ctrlKey, metaKey, shiftKey }: { key: any; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean }): string | null {
  const normalized = String(key || '').toLowerCase();
  if ((ctrlKey || metaKey) && normalized === 'z') {
    return 'undo';
  }
  if (normalized === 'arrowleft') {
    return 'undo';
  }
  if ((ctrlKey || metaKey) && normalized === 'y') {
    return 'redo';
  }
  if (normalized === 'arrowright') {
    return 'redo';
  }
  if (normalized === 'n') return 'new_game';
  if (normalized === 'r') return 'restart_seed';
  if (normalized === 'd') return 'deal_stock';
  if (normalized === 'h') return 'hint';
  if (normalized === '?' || (normalized === '/' && Boolean(shiftKey))) return 'hint';
  return null;
}
