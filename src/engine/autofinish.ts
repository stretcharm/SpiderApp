import type { Column, GameState, MoveCommand } from "./types";
import { getRankedMoves } from "./hint";
import { findCompletedRunStart } from "./rules";

// Deterministic search budget, counted in expanded nodes rather than
// wall-clock time so the same position always yields the same answer
// regardless of machine speed (see CLAUDE.md: "Avoid hidden nondeterminism in
// engine code"). See findAutoFinishPlan for measured timings; budgets of
// 1000+ nodes pushed budget-exhausting searches to 40-85ms for little gain.
export const DEFAULT_AUTO_FINISH_MAX_NODES = 300;

/**
 * True when the game is in progress, the stock is empty and every tableau card
 * is face up — the only positions auto-finish will try to solve. Such a
 * position is not necessarily winnable (in 2/4-suit games), so callers must
 * still check findAutoFinishPlan's result.
 */
export function isAutoFinishCandidate(state: GameState): boolean {
  if (!state || state.status !== "in_progress") return false;
  if (!Array.isArray(state.stockDeals) || state.stockDeals.length > 0) return false;
  return state.columns.every((column) => column.down.length === 0);
}

// Search node: just the tableau and the completed-run count. Everything else
// in GameState (score, moves, log, hashes) is irrelevant to whether a win is
// reachable, and maintaining it via applyCommand (full clone + two state
// hashes + legal-move enumeration per move) made each node ~10x slower.
type Board = { columns: Column[]; completedRuns: number };

// Cards are keyed by suit+rank, not id: duplicate copies (8 of each card in
// 1-suit, 4 in 2-suit) are interchangeable, so swapping them isn't a new
// position.
function columnKeys(board: Board): string[] {
  return board.columns.map((column) => column.up.map((card) => `${card.suit}${card.rank}`).join(","));
}

// Board-only signature for memoisation. With no stock and no face-down cards
// the column order doesn't affect solvability, so columns are sorted to
// collapse positions that differ only by which column holds which pile.
function boardSignature(board: Board): string {
  return `${board.completedRuns}|${columnKeys(board).sort().join("|")}`;
}

// Like boardSignature but keeping column order, since plan moves address
// columns by index.
function exactSignature(board: Board): string {
  return `${board.completedRuns}|${columnKeys(board).join("|")}`;
}

function searchMoves(state: GameState, board: Board): MoveCommand[] {
  // getRankedMoves only reads `columns`, so a stand-in state is enough.
  return getRankedMoves({ ...state, columns: board.columns }).map(
    (ranked): MoveCommand => ({
      type: "MOVE",
      sourceColumn: ranked.sourceColumn,
      startIndex: ranked.startIndex,
      targetColumn: ranked.targetColumn
    })
  );
}

// DFS paths can take detours, and every auto move costs a point and counts
// toward moves. Greedily replace stretches of the path with a single move
// wherever one move from an earlier position reaches a later one (or wins).
function shortenPath(state: GameState, root: Board, path: MoveCommand[]): MoveCommand[] {
  const boards = [root];
  for (const move of path) boards.push(applySearchMove(boards[boards.length - 1]!, move));
  const indexBySig = new Map<string, number>();
  boards.forEach((board, i) => indexBySig.set(exactSignature(board), i));

  const shortened: MoveCommand[] = [];
  let i = 0;
  while (i < path.length) {
    let bestIndex = i + 1;
    let bestMove = path[i]!;
    for (const move of searchMoves(state, boards[i]!)) {
      const child = applySearchMove(boards[i]!, move);
      const j = child.completedRuns >= 8 ? path.length : (indexBySig.get(exactSignature(child)) ?? -1);
      if (j > bestIndex) {
        bestIndex = j;
        bestMove = move;
      }
    }
    shortened.push(bestMove);
    i = bestIndex;
  }
  return shortened;
}

// Applies an already-legal move (from getRankedMoves) without touching the
// parent board, then removes completed K-A runs the way the engine does. No
// face-down cards exist in a candidate position, so there is nothing to flip.
function applySearchMove(board: Board, move: MoveCommand): Board {
  const columns = board.columns.slice();
  const source = columns[move.sourceColumn]!;
  const destination = columns[move.targetColumn]!;
  const moving = source.up.slice(move.startIndex);
  columns[move.sourceColumn] = { down: source.down, up: source.up.slice(0, move.startIndex) };
  columns[move.targetColumn] = { down: destination.down, up: destination.up.concat(moving) };

  let completedRuns = board.completedRuns;
  for (let i = 0; i < columns.length; i += 1) {
    let column = columns[i]!;
    let runStart = findCompletedRunStart(column);
    while (runStart !== -1) {
      column = { down: column.down, up: column.up.slice(0, runStart) };
      columns[i] = column;
      completedRuns += 1;
      runStart = findCompletedRunStart(column);
    }
  }
  return { columns, completedRuns };
}

/**
 * Searches for a sequence of MOVE commands that takes a candidate position
 * (see isAutoFinishCandidate) to a win. Depth-first, trying moves in
 * getRankedMoves order, memoised on board signature, and bounded by
 * `maxNodes` expanded positions; a path is only returned once the search has
 * actually reached a position with all 8 runs completed, and is then
 * shortened by cutting out detours (see shortenPath).
 *
 * Returns the commands (in the shape applyCommand accepts) or null if the
 * position isn't a candidate or no win was found within budget. Does not
 * mutate `state`.
 *
 * Timing (reference machine, default budget of 300 nodes): endgames reached
 * by normal play solve in ~1ms (max ~3ms); scrambled-but-solvable layouts in
 * ~1-2ms (max ~30ms); a position that exhausts the whole budget without a win
 * (e.g. a random all-face-up layout) takes ~5-10ms.
 */
export function findAutoFinishPlan(
  state: GameState,
  { maxNodes = DEFAULT_AUTO_FINISH_MAX_NODES }: { maxNodes?: number } = {}
): MoveCommand[] | null {
  if (!isAutoFinishCandidate(state)) return null;

  const root: Board = { columns: state.columns, completedRuns: state.completedRuns };
  const visited = new Set<string>([boardSignature(root)]);
  let expandedNodes = 0;

  // Iterative DFS (a recursive one overflows the stack on long lines of
  // play). path[i] is the move that led from stack[i] to stack[i + 1].
  type Frame = { board: Board; moves: MoveCommand[]; next: number };
  const expand = (board: Board): Frame => {
    expandedNodes += 1;
    return { board, moves: searchMoves(state, board), next: 0 };
  };
  const stack: Frame[] = [expand(root)];
  const path: MoveCommand[] = [];
  let found = false;

  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    if (frame.next >= frame.moves.length) {
      stack.pop();
      path.pop();
      continue;
    }
    const move = frame.moves[frame.next]!;
    frame.next += 1;
    const child = applySearchMove(frame.board, move);
    if (child.completedRuns >= 8) {
      path.push(move);
      found = true;
      break;
    }
    // Out of budget: expand nothing new, but keep checking the moves still
    // pending on the stack in case one of them wins outright.
    if (expandedNodes >= maxNodes) continue;
    const sig = boardSignature(child);
    if (visited.has(sig)) continue;
    visited.add(sig);
    path.push(move);
    stack.push(expand(child));
  }

  // applySearchMove mirrors the engine's move + run-removal rules and the win
  // condition (8 completed runs), so a found path plays out to "won" through
  // applyCommand too (covered by tests/autofinish.spec.js). It isn't replayed
  // here: replaying a long plan through applyCommand costs far more than the
  // search itself.
  return found ? shortenPath(state, root, path) : null;
}
