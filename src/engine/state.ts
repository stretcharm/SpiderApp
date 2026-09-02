import type { Column, GameState } from "./types";
import { buildDeck } from "./deck";
import { createSeededRandom } from "./rng";
import { shuffle } from "./shuffle";
import { enumerateLegalMoves, findCompletedRunStart, legalStockDeal } from "./rules";

function createEmptyColumns(): Column[] {
  return Array.from({ length: 10 }, () => ({ down: [], up: [] }));
}

export function cloneState(state: GameState): GameState {
  // commandLog is append-only and its entries are never mutated once logged,
  // so a shallow array copy is enough. Deep-cloning it made every command
  // application cost O(commands so far) — at 400 moves the log was 93% of the
  // state's serialized size and dominated the clone.
  const { commandLog, ...rest } = state;
  const next = structuredClone(rest) as GameState;
  next.commandLog = commandLog.slice();
  return next;
}

export function createInitialState({ mode, seed }: { mode: number; seed: string | number }): GameState {
  const random = createSeededRandom(seed);
  const shuffled = shuffle(buildDeck(mode), random);
  const columns = createEmptyColumns();

  let cursor = 0;
  for (let columnIndex = 0; columnIndex < 10; columnIndex += 1) {
    const cardCount = columnIndex < 4 ? 6 : 5;
    const cards = shuffled.slice(cursor, cursor + cardCount);
    cursor += cardCount;

    const down = cards.slice(0, cards.length - 1);
    const up = [cards[cards.length - 1]!];
    columns[columnIndex] = { down, up };
  }

  const stock = shuffled.slice(cursor);
  const stockDeals = [];
  for (let i = 0; i < stock.length; i += 10) {
    stockDeals.push(stock.slice(i, i + 10));
  }

  const state: GameState = {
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

export function autoRemoveCompletedRuns(state: GameState): void {
  for (let columnIndex = 0; columnIndex < state.columns.length; columnIndex += 1) {
    const column = state.columns[columnIndex]!;
    let start = findCompletedRunStart(column);
    while (start !== -1) {
      const completedRun = column.up.slice(start, start + 13);
      column.up.splice(start, 13);
      state.completedRuns += 1;
      state.completedRunCards = state.completedRunCards || [];
      state.completedRunCards.push(completedRun[completedRun.length - 1]!);
      state.score += 100;
      if (column.up.length === 0 && column.down.length > 0) {
        column.up.push(column.down.pop()!);
      }
      start = findCompletedRunStart(column);
    }
  }
}

export function refreshGameStatus(state: GameState): void {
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
