import type { GameState, RankedMove, WinnabilityResult, WinnabilityStatus } from "./types";
import { createInitialState } from "./state";
import { applyCommand } from "./commands";
import { legalStockDeal } from "./rules";
import { getRankedMoves } from "./hint";

const MAX_GREEDY_STEPS = 500;
const ROLLOUTS_PER_SEED = 3;
const TOP_K_CANDIDATES = 3;

type RolloutResult = { won: boolean; runsCompleted: number };

// Deterministic, fast string hash (xmur3) used to seed each rollout's PRNG so
// repeated calls with the same seed reproduce the same score.
function hashStringToInt(str: string): number {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i += 1) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return (h ^ (h >>> 16)) >>> 0;
}

// mulberry32 PRNG: small, fast, good enough distribution for rollout tie-breaking.
function mulberry32(seed: number): () => number {
  let a = seed;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Picks among the top-ranked moves with weight favoring better-ranked ones,
// instead of always taking moves[0]. This gives rollouts independent paths so
// averaging across rollouts captures variance a single greedy playthrough hides.
function weightedPick(rng: () => number, moves: RankedMove[]): RankedMove {
  const k = Math.min(TOP_K_CANDIDATES, moves.length);
  let total = 0;
  const weights: number[] = [];
  for (let i = 0; i < k; i += 1) {
    const w = 1 / (i + 1);
    weights.push(w);
    total += w;
  }
  let r = rng() * total;
  for (let i = 0; i < k; i += 1) {
    if (r < weights[i]!) return moves[i]!;
    r -= weights[i]!;
  }
  return moves[0]!;
}

function simulateRollout(mode: number, seed: string, rolloutIndex: number): RolloutResult {
  const rng = mulberry32(hashStringToInt(`${seed}:${rolloutIndex}`));
  let state: GameState = createInitialState({ mode, seed });
  let steps = 0;

  while (steps < MAX_GREEDY_STEPS) {
    if (state.status === "won") return { won: true, runsCompleted: 8 };
    if (state.status === "lost") return { won: false, runsCompleted: state.completedRuns || 0 };

    const moves = getRankedMoves(state);
    if (moves.length > 0) {
      const move = weightedPick(rng, moves);
      try {
        state = applyCommand(state, move).state;
      } catch {
        break;
      }
    } else if (legalStockDeal(state)) {
      try {
        state = applyCommand(state, { type: "DEAL_STOCK" }).state;
      } catch {
        break;
      }
    } else {
      break;
    }
    steps += 1;
  }

  return { won: state.status === "won", runsCompleted: state.status === "won" ? 8 : state.completedRuns || 0 };
}

function scoreToDifficulty(score: number): string {
  if (score <= 15) return "easy";
  if (score <= 35) return "moderate";
  if (score <= 60) return "challenging";
  if (score <= 85) return "hard";
  return "very_hard";
}

function scoreToStatus(winRate: number, avgRuns: number): WinnabilityStatus {
  if (winRate >= 0.6) return "likely_winnable";
  if (winRate > 0 || avgRuns >= 3) return "uncertain";
  return "likely_unwinnable";
}

function trivialResult(): WinnabilityResult {
  return { status: "likely_winnable", runsCompleted: 8, difficulty: "easy", score: 0, winRate: 1 };
}

/**
 * Estimates how difficult a deal is by running several independent greedy
 * rollouts (with randomized tie-breaking among the top-ranked moves) and
 * averaging the outcomes. A single greedy playthrough is high-variance: it
 * can stall on a deal that's actually winnable with slightly different play,
 * or scrape out a few runs on a deal that's actually a dud. Averaging several
 * randomized rollouts smooths that out into a more reliable score.
 *
 * Returns a 0-100 `score` (0 = trivial, 100 = very hard), a `winRate` across
 * rollouts, plus the existing `status`/`difficulty`/`runsCompleted` fields for
 * backward compatibility with callers that only look at those.
 *
 * Caveats: still a heuristic, not exhaustive search. A low score does not
 * guarantee a win with perfect play, and a high score does not prove the
 * deal is unsolvable.
 */
export function analyzeWinnability(mode: number, seed: string): WinnabilityResult {
  if (mode === 1) return trivialResult();

  try {
    createInitialState({ mode, seed });
  } catch {
    return { status: "uncertain", runsCompleted: 0, difficulty: "challenging", score: 50, winRate: 0 };
  }

  const rollouts: RolloutResult[] = [];
  for (let i = 0; i < ROLLOUTS_PER_SEED; i += 1) {
    rollouts.push(simulateRollout(mode, seed, i));
  }

  const wins = rollouts.filter((r) => r.won).length;
  const winRate = wins / ROLLOUTS_PER_SEED;
  const avgRuns = rollouts.reduce((sum, r) => sum + r.runsCompleted, 0) / ROLLOUTS_PER_SEED;

  const progress = (avgRuns / 8) * 0.7 + winRate * 0.3;
  const score = Math.round(100 * (1 - progress));
  const difficulty = scoreToDifficulty(score);
  const status = scoreToStatus(winRate, avgRuns);
  const runsCompleted = Math.round(avgRuns);

  return { status, runsCompleted, difficulty, score, winRate };
}

/**
 * Finds a seed the rollout-based estimate rates as winnable (status other
 * than 'likely_unwinnable'). Tries up to `maxAttempts` random seeds, keeping
 * the best-scoring one seen so far as a fallback if none qualify outright.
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

    if (analysis.status !== "likely_unwinnable") {
      return { seed, analysis };
    }

    if (!bestAnalysis || analysis.score < bestAnalysis.score) {
      bestSeed = seed;
      bestAnalysis = analysis;
    }
  }

  return { seed: bestSeed!, analysis: bestAnalysis! };
}
