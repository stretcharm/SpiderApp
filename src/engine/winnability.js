/** @typedef {import('./types').GameState} GameState */

/**
 * @typedef {{ status: 'likely_winnable'|'uncertain'|'likely_unwinnable', runsCompleted: number, difficulty: string }} WinnabilityResult
 */

const { createInitialState } = require('./state');
const { applyCommand } = require('./commands');
const { legalStockDeal } = require('./rules');
const { getRankedMoves } = require('./hint');

const MAX_GREEDY_STEPS = 700;

function computeDifficulty(mode, status, _runsCompleted) {
  if (mode === 1) return 'winnable';
  if (status === 'likely_winnable') return 'winnable';
  if (status === 'uncertain') return 'challenging';
  if (status === 'likely_unwinnable') {
    // Heuristic search is not exhaustive, so avoid absolute labels like "impossible".
    return 'hard';
  }
  return 'unknown';
}

/**
 * Runs a fast greedy simulation to assess how likely a deal is to be winnable.
 *
 * Returns:
 *   { status: 'likely_winnable' | 'uncertain' | 'likely_unwinnable', runsCompleted: number }
 *
 * Caveats:
 *  - 1-suit mode is treated as always winnable (near-100% empirically).
 *  - For 2/4-suit the greedy solver is not optimal; a game labelled 'likely_unwinnable'
 *    may still be solvable with skilled play. The result is a heuristic only.
 */
/**
 * @param {number} mode
 * @param {string} seed
 * @returns {WinnabilityResult}
 */
function analyzeWinnability(mode, seed) {
  if (mode === 1) {
    return { status: 'likely_winnable', runsCompleted: 8, difficulty: computeDifficulty(mode, 'likely_winnable', 8) };
  }

  let state;
  try {
    state = createInitialState({ mode, seed });
  } catch {
    return { status: 'uncertain', runsCompleted: 0, difficulty: computeDifficulty(mode, 'uncertain', 0) };
  }

  let steps = 0;

  while (steps < MAX_GREEDY_STEPS) {
    if (state.status === 'won') {
      return { status: 'likely_winnable', runsCompleted: 8, difficulty: computeDifficulty(mode, 'likely_winnable', 8) };
    }
    if (state.status === 'lost') {
      const runsCompleted = state.completedRuns || 0;
      return { status: 'likely_unwinnable', runsCompleted, difficulty: computeDifficulty(mode, 'likely_unwinnable', runsCompleted) };
    }

    const moves = getRankedMoves(state);
    if (moves.length > 0) {
      try {
        state = applyCommand(state, moves[0]).state;
      } catch {
        break;
      }
    } else if (legalStockDeal(state)) {
      try {
        state = applyCommand(state, { type: 'DEAL_STOCK' }).state;
      } catch {
        break;
      }
    } else {
      break;
    }
    steps += 1;
  }

  if (state.status === 'won') {
    return { status: 'likely_winnable', runsCompleted: 8, difficulty: computeDifficulty(mode, 'likely_winnable', 8) };
  }

  const runsCompleted = state.completedRuns || 0;

  // Thresholds differ by mode because 4-suit is inherently harder.
  if (mode === 2) {
    if (runsCompleted === 0) {
      return { status: 'likely_unwinnable', runsCompleted, difficulty: computeDifficulty(mode, 'likely_unwinnable', runsCompleted) };
    }
    return { status: 'uncertain', runsCompleted, difficulty: computeDifficulty(mode, 'uncertain', runsCompleted) };
  }

  // mode === 4
  if (runsCompleted === 0) {
    return { status: 'likely_unwinnable', runsCompleted, difficulty: computeDifficulty(mode, 'likely_unwinnable', runsCompleted) };
  }
  if (runsCompleted >= 3) {
    return { status: 'uncertain', runsCompleted, difficulty: computeDifficulty(mode, 'uncertain', runsCompleted) };
  }
  return { status: 'likely_unwinnable', runsCompleted, difficulty: computeDifficulty(mode, 'likely_unwinnable', runsCompleted) };
}

/**
 * Finds a seed that the greedy heuristic does not classify as 'likely_unwinnable'.
 * Tries up to `maxAttempts` random seeds. Falls back to the last seed tried if
 * none pass.
 *
 * @param {number} mode
 * @param {() => string} seedGenerator  - function that returns a new random seed string
 * @param {number} [maxAttempts=20]
 * @returns {{ seed: string, analysis: object }}
 */
/**
 * @param {number} mode
 * @param {() => string} seedGenerator
 * @param {number} [maxAttempts=20]
 * @returns {{ seed: string, analysis: WinnabilityResult }}
 */
function findWinnableSeed(mode, seedGenerator, maxAttempts = 20) {
  if (mode === 1) {
    const seed = seedGenerator();
    return { seed, analysis: { status: 'likely_winnable', runsCompleted: 8, difficulty: computeDifficulty(mode, 'likely_winnable', 8) } };
  }

  let lastSeed = null;
  let lastAnalysis = null;

  for (let i = 0; i < maxAttempts; i += 1) {
    const seed = seedGenerator();
    const analysis = analyzeWinnability(mode, seed);
    lastSeed = seed;
    lastAnalysis = analysis;

    if (analysis.status !== 'likely_unwinnable') {
      return { seed, analysis };
    }
  }

  // Fallback: use whatever we found last
  return { seed: lastSeed, analysis: lastAnalysis };
}

module.exports = { analyzeWinnability, findWinnableSeed };
