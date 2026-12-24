import type { GameState, WinnabilityResult, WinnabilityStatus } from "./types";
import { autoRemoveCompletedRuns, createInitialState } from "./state";
import { legalStockDeal } from "./rules";
import { getRankedMoves } from "./hint";

// Beam search parameters. We do NOT try to solve the deal — solving needs
// millions of nodes (the deal is NP-hard). Instead we run a shallow, bounded
// beam and read difficulty off how much board-clearing *progress* it can make. See
// analyzeWinnability for the rationale.
const BEAM_WIDTH = 40;
const BEAM_MAX_DEPTH = 80;
// Deterministic search budget, expressed as a node (frontier-state) expansion
// count rather than wall-clock time, so a given seed rates identically
// regardless of machine speed or load (see CLAUDE.md: "Avoid hidden
// nondeterminism in engine code"). The difficulty mapping below is calibrated
// to this budget, so changing it changes every rating.
const MAX_EXPANDED_NODES = 350;

// Difficulty mapping (calibrated against known human-rated seeds). `peak` is
// the best board-heuristic score the beam reaches; higher = more progress =
// easier. These two constants linearly map peak → a 0-100 difficulty score.
const EASY_PEAK_CEILING = 200; // peak at/above this ⇒ score 0 (trivially open board)
const PEAK_SPAN = 1700; // peak range from easiest to hardest

type AnalysisMetrics = {
  solved: boolean;
  peak: number;
  depthToFirstEmptyColumn: number; // -1 if never reached within budget
};

// Hashes only the board position (columns + remaining stock count + runs).
// Stock is consumed in a fixed order for a given seed, so the count implies
// the contents — no need to serialize the stock cards on every node.
function boardSignature(state: GameState): string {
  let sig = `${state.completedRuns}|${state.stockDeals.length}`;
  for (const col of state.columns) {
    sig += `|${col.down.length}:`;
    for (const card of col.up) sig += card.id;
  }
  return sig;
}

// Board-health heuristic (higher = healthier / closer to a clear board).
// Mirrors the components discussed in documentation/Diff_rating.md:
//  - completed runs and empty columns are the big wins
//  - face-down (hidden) cards are the core obstacle
//  - long same-suit runs are rewarded superlinearly (movable as a unit)
//  - low cards buried under other cards are penalized (hard to use later)
function boardHealth(state: GameState): number {
  let hidden = 0;
  let emptyColumns = 0;
  let sameSuitBonus = 0;
  let buriedLow = 0;

  for (const col of state.columns) {
    hidden += col.down.length;
    if (col.down.length === 0 && col.up.length === 0) emptyColumns += 1;

    const up = col.up;
    for (let i = 0; i < up.length; i += 1) {
      if (up[i]!.rank <= 3) buriedLow += up.length - 1 - i;
    }

    let runLength = up.length > 0 ? 1 : 0;
    for (let i = up.length - 1; i > 0; i -= 1) {
      if (up[i]!.suit === up[i - 1]!.suit && up[i - 1]!.rank === up[i]!.rank + 1) {
        runLength += 1;
      } else {
        break;
      }
    }
    sameSuitBonus += runLength * runLength;
  }

  return state.completedRuns * 5000 + emptyColumns * 1000 - hidden * 40 + sameSuitBonus * 5 - buriedLow * 2;
}

// Copies only what a search step changes. Cards are shared, since the engine
// never mutates them. applyCommand's deep clone, two state hashes and command
// log entry per child made each analysis ~100x slower for data the beam ignores.
function copyBoard(state: GameState): GameState {
  return {
    ...state,
    columns: state.columns.map((column) => ({ down: column.down.slice(), up: column.up.slice() })),
    stockDeals: state.stockDeals.slice(),
    completedRunCards: (state.completedRunCards || []).slice()
  };
}

function settleBoard(state: GameState): GameState {
  autoRemoveCompletedRuns(state);
  if (state.completedRuns >= 8) state.status = "won";
  return state;
}

// Every child is legal by construction (getRankedMoves / legalStockDeal), so
// the moves are applied without re-validating. Mirrors applyCommand's rules;
// score, moves and the "lost" status are not maintained because the beam
// doesn't read them (a dead end simply has no successors).
function successors(state: GameState): GameState[] {
  const out: GameState[] = [];
  for (const move of getRankedMoves(state)) {
    const child = copyBoard(state);
    const source = child.columns[move.sourceColumn]!;
    child.columns[move.targetColumn]!.up.push(...source.up.splice(move.startIndex));
    if (source.up.length === 0 && source.down.length > 0) {
      source.up.push(source.down.pop()!);
    }
    out.push(settleBoard(child));
  }
  if (legalStockDeal(state)) {
    const child = copyBoard(state);
    const deal = child.stockDeals.shift()!;
    child.columns.forEach((column, i) => column.up.push(deal[i]!));
    out.push(settleBoard(child));
  }
  return out;
}

function hasEmptyColumn(state: GameState): boolean {
  return state.columns.some((col) => col.down.length === 0 && col.up.length === 0);
}

/**
 * Runs a shallow, deterministic beam search and reports progress metrics — it
 * does not attempt to find a full solution. At each depth it expands every
 * frontier state, dedupes by board signature, keeps the `BEAM_WIDTH`
 * healthiest boards (per `boardHealth`), and records the best health reached.
 */
function runBeam(mode: number, seed: string): AnalysisMetrics {
  const root = createInitialState({ mode, seed });
  let frontier: GameState[] = [root];
  let peak = boardHealth(root);
  let depthToFirstEmptyColumn = hasEmptyColumn(root) ? 0 : -1;
  let expandedNodes = 0;

  for (let depth = 0; depth < BEAM_MAX_DEPTH; depth += 1) {
    if (expandedNodes >= MAX_EXPANDED_NODES) break;

    const seenThisLayer = new Set<string>();
    const next: { state: GameState; health: number; sig: string }[] = [];

    for (const state of frontier) {
      if (expandedNodes >= MAX_EXPANDED_NODES) break;
      expandedNodes += 1;
      for (const child of successors(state)) {
        if (child.status === "won") {
          return { solved: true, peak: Math.max(peak, boardHealth(child)), depthToFirstEmptyColumn };
        }
        const sig = boardSignature(child);
        if (seenThisLayer.has(sig)) continue;
        seenThisLayer.add(sig);
        next.push({ state: child, health: boardHealth(child), sig });
      }
    }

    if (next.length === 0) break;

    for (const child of next) {
      if (child.health > peak) peak = child.health;
      if (depthToFirstEmptyColumn === -1 && hasEmptyColumn(child.state)) {
        depthToFirstEmptyColumn = depth + 1;
      }
    }

    // Deterministic ordering: by health, then by signature as a stable tiebreak.
    next.sort((a, b) => {
      const diff = b.health - a.health;
      if (diff !== 0) return diff;
      return a.sig < b.sig ? -1 : 1;
    });
    frontier = next.slice(0, BEAM_WIDTH).map((child) => child.state);
  }

  return { solved: false, peak, depthToFirstEmptyColumn };
}

function scoreToDifficulty(score: number): string {
  if (score <= 15) return "easy";
  if (score <= 35) return "moderate";
  if (score <= 60) return "challenging";
  if (score <= 85) return "hard";
  return "very_hard";
}

function trivialResult(): WinnabilityResult {
  return { status: "likely_winnable", runsCompleted: 8, difficulty: "easy", score: 0, winRate: 1 };
}

/**
 * Estimates how hard a deal is from cheap proxy metrics rather than by solving
 * it. Solving is intractable here (NP-hard), and earlier attempts to derive
 * difficulty from "runs completed by a greedy playthrough" produced constant
 * false "very_hard / unwinnable" labels because shallow play rarely completes
 * a full run.
 *
 * Instead `runBeam` measures how much board-clearing *progress* a shallow beam
 * can make — chiefly the best board-health it reaches (`peak`), which tracks
 * the strongest human-difficulty signal from documentation/Diff_rating.md
 * (how readily the board opens up / a column empties). Higher peak ⇒ easier,
 * mapped linearly to a 0-100 `score` and difficulty tier.
 *
 * This is a calibrated *estimate only*: it never proves a deal winnable or
 * unwinnable. Status is therefore only ever `likely_winnable` (clear progress
 * or an outright solution stumbled upon) or `uncertain` (little progress) —
 * never `likely_unwinnable`.
 */
export function analyzeWinnability(mode: number, seed: string): WinnabilityResult {
  return analyzeWinnabilityDetailed(mode, seed).result;
}

export interface DetailedWinnability {
  result: WinnabilityResult;
  /** Best board-health the beam reached (higher = more progress = easier). */
  peak: number;
  /** Depth at which a column first emptied during the beam, or -1 if never. */
  depthToFirstEmptyColumn: number;
  /** True if the beam happened to stumble onto a full solution. */
  solved: boolean;
}

/**
 * Same estimate as analyzeWinnability, but also returns the underlying beam
 * metrics (`peak`, `depthToFirstEmptyColumn`, `solved`). Intended for tooling
 * such as the rate-seeds CLI; the game UI only needs `result`.
 */
export function analyzeWinnabilityDetailed(mode: number, seed: string): DetailedWinnability {
  if (mode === 1) {
    return { result: trivialResult(), peak: Infinity, depthToFirstEmptyColumn: 0, solved: true };
  }

  let metrics: AnalysisMetrics;
  try {
    metrics = runBeam(mode, seed);
  } catch {
    return {
      result: { status: "uncertain", runsCompleted: 0, difficulty: "challenging", score: 50, winRate: 0 },
      peak: NaN,
      depthToFirstEmptyColumn: -1,
      solved: false
    };
  }

  if (metrics.solved) {
    return {
      result: { status: "likely_winnable", runsCompleted: 8, difficulty: "easy", score: 5, winRate: 1 },
      peak: metrics.peak,
      depthToFirstEmptyColumn: metrics.depthToFirstEmptyColumn,
      solved: true
    };
  }

  const score = Math.min(100, Math.max(0, Math.round((100 * (EASY_PEAK_CEILING - metrics.peak)) / PEAK_SPAN)));
  const difficulty = scoreToDifficulty(score);
  // Only the hardest-looking deals (little progress made) are flagged uncertain;
  // everything else is presented as a winnable deal of varying difficulty.
  const status: WinnabilityStatus = score <= 60 ? "likely_winnable" : "uncertain";

  return {
    result: { status, runsCompleted: 0, difficulty, score, winRate: 0 },
    peak: metrics.peak,
    depthToFirstEmptyColumn: metrics.depthToFirstEmptyColumn,
    solved: false
  };
}

/**
 * Picks the easiest of several random seeds. Since difficulty is now an
 * estimate (not a winnability proof), "winnable mode" simply means biasing the
 * deal toward the easier end: it samples `maxAttempts` seeds and returns the
 * lowest-scoring (easiest) one, short-circuiting on anything rated `easy`.
 *
 * @param seedGenerator function that returns a new random seed string
 */
export function findWinnableSeed(
  mode: number,
  seedGenerator: () => string,
  maxAttempts = 20
): { seed: string; analysis: WinnabilityResult } {
  if (mode === 1) {
    return { seed: seedGenerator(), analysis: trivialResult() };
  }

  let bestSeed: string | null = null;
  let bestAnalysis: WinnabilityResult | null = null;

  for (let i = 0; i < maxAttempts; i += 1) {
    const seed = seedGenerator();
    const analysis = analyzeWinnability(mode, seed);

    if (!bestAnalysis || analysis.score < bestAnalysis.score) {
      bestSeed = seed;
      bestAnalysis = analysis;
    }

    if (analysis.difficulty === "easy") break;
  }

  return { seed: bestSeed!, analysis: bestAnalysis! };
}
