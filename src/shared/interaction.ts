export type Cycle = {
  sourceColumn?: number;
  startIndex?: number;
  boardHash: string;
  cycleIndex: number;
  totalOptions?: number;
};

export type PointerAction = 'drag' | 'click';
export type KeyboardAction = 'undo' | 'redo' | 'new_game' | 'restart_seed' | 'deal_stock' | 'hint';
export type CycledMoveResult = { move: any | null; cycle: Cycle | null };
export type CycledHintResult = { move: any | null; cycle: Cycle | null };

export function classifyPointerAction({ startX, startY, endX, endY, threshold = 8 }: { startX: number; startY: number; endX: number; endY: number; threshold?: number }): PointerAction {
  const dx = Math.abs(endX - startX);
  const dy = Math.abs(endY - startY);
  return dx > threshold || dy > threshold ? 'drag' : 'click';
}

export type GestureDirection = 'vertical' | 'horizontal';

/**
 * Classifies the dominant direction of a touch gesture's initial vector, used
 * to arbitrate between a vertical board-scroll and a card drag (see issue #74).
 */
export function classifyGestureDirection({ dx, dy }: { dx: number; dy: number }): GestureDirection {
  return Math.abs(dy) >= Math.abs(dx) ? 'vertical' : 'horizontal';
}

export function resolveCycledMove({ rankedMoves, sourceColumn, startIndex, boardHash, priorCycle }: { rankedMoves: any[]; sourceColumn: number; startIndex: number; boardHash: string; priorCycle?: Cycle | null }): CycledMoveResult {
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

export function resolveCycledHint({ rankedMoves, boardHash, priorCycle }: { rankedMoves: any[]; boardHash: string; priorCycle?: Cycle | null }): CycledHintResult {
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

export function keyboardActionFromEvent({ key, ctrlKey, metaKey, shiftKey, altKey }: { key: any; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean }): KeyboardAction | null {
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
  if (ctrlKey || metaKey || altKey) {
    return null;
  }
  if (normalized === 'n') return 'new_game';
  if (normalized === 'r') return 'restart_seed';
  if (normalized === 'd') return 'deal_stock';
  if (normalized === 'h') return 'hint';
  if (normalized === '?' || (normalized === '/' && Boolean(shiftKey))) return 'hint';
  return null;
}

export const DEFAULT_HOLD_REPEAT_DELAY_MS = 450;
export const DEFAULT_HOLD_REPEAT_INTERVAL_MS = 85;

/**
 * Creates a hold-to-repeat timer controller that mirrors keyboard auto-repeat:
 * after an initial hold delay, triggers repeatedly at a fixed interval until stopped.
 */
export function createHoldRepeater({
  onTrigger,
  shouldStop = () => false,
  initialDelayMs = DEFAULT_HOLD_REPEAT_DELAY_MS,
  repeatIntervalMs = DEFAULT_HOLD_REPEAT_INTERVAL_MS
}: {
  onTrigger: () => void;
  shouldStop?: () => boolean;
  initialDelayMs?: number;
  repeatIntervalMs?: number;
}) {
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let repeatTimer: ReturnType<typeof setInterval> | null = null;
  let didRepeat = false;

  function stop() {
    if (holdTimer !== null) {
      clearTimeout(holdTimer);
      holdTimer = null;
    }
    if (repeatTimer !== null) {
      clearInterval(repeatTimer);
      repeatTimer = null;
    }
  }

  function start() {
    stop();
    didRepeat = false;
    if (shouldStop()) {
      return;
    }
    holdTimer = setTimeout(() => {
      holdTimer = null;
      if (shouldStop()) {
        stop();
        return;
      }
      didRepeat = true;
      onTrigger();
      if (shouldStop()) {
        stop();
        return;
      }
      repeatTimer = setInterval(() => {
        if (shouldStop()) {
          stop();
          return;
        }
        onTrigger();
      }, repeatIntervalMs);
    }, initialDelayMs);
  }

  /**
   * Only the pointer click that ends a repeating hold is suppressed. A keyboard
   * click (Enter/Space) is never swallowed, and it clears a flag left behind by
   * a hold that ended without a click (dragged off, long-press, dialog opened).
   */
  function shouldSuppressClick(isPointerClick: boolean) {
    const suppress = didRepeat && isPointerClick;
    didRepeat = false;
    return suppress;
  }

  return {
    start,
    stop,
    shouldSuppressClick
  };
}
