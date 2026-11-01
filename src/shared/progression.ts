const MODES = [1, 2, 4] as const;

// Per-suit win targets backing the speedN / movesN achievements.
export const SUIT_TARGETS: Record<number, { timeMs: number; moves: number }> = {
  1: { timeMs: 5 * 60 * 1000, moves: 110 },
  2: { timeMs: 8 * 60 * 1000, moves: 160 },
  4: { timeMs: 10 * 60 * 1000, moves: 220 }
};

export type HighScoreEntry = Record<string, any>;
export type ModeStats = {
  completedGames: number;
  wins: number;
  losses: number;
  totalPoints: number;
  totalMoves: number;
  totalElapsedMs: number;
  currentWinStreak: number;
  currentLossStreak: number;
  bestWinStreak: number;
  bestLossStreak: number;
  highScores: {
    bestPoints: HighScoreEntry[];
    fastestTime: HighScoreEntry[];
    leastMoves: HighScoreEntry[];
  };
};

export function createDefaultModeStats(): ModeStats {
  return {
    completedGames: 0,
    wins: 0,
    losses: 0,
    totalPoints: 0,
    totalMoves: 0,
    totalElapsedMs: 0,
    currentWinStreak: 0,
    currentLossStreak: 0,
    bestWinStreak: 0,
    bestLossStreak: 0,
    highScores: {
      bestPoints: [],
      fastestTime: [],
      leastMoves: []
    }
  };
}

export function createDefaultProgression() {
  return {
    byMode: {
      1: createDefaultModeStats(),
      2: createDefaultModeStats(),
      4: createDefaultModeStats()
    },
    lastGame: null,
    achievements: {
      wins10: false,
      wins100: false,
      elite95After20: false,
      winStreak5: false,
      winStreak10: false,
      speedster: false,
      efficient: false,
      speed1: false,
      speed2: false,
      speed4: false,
      moves1: false,
      moves2: false,
      moves4: false,
      allRounder: false,
      dedicated: false,
      noHintHero: false,
      comeback: false
    }
  } as const;
}

function insertScore(list: any[], entry: any, comparator: (a: any, b: any) => number) {
  const next = list.slice();
  next.push(entry);
  next.sort(comparator);
  return next.slice(0, 10);
}

function computeGlobalWinStats(byMode: Record<number, ModeStats>) {
  const totals = MODES.reduce(
    (acc: { completed: number; wins: number }, mode) => {
      const stats = byMode[mode] as ModeStats;
      acc.completed += stats.completedGames;
      acc.wins += stats.wins;
      return acc;
    },
    { completed: 0, wins: 0 }
  );

  return totals;
}

export function recordGameResult(progression: any, result: { mode: number; won: boolean; points: number; moves: number; elapsedMs: number; seed?: string; timestamp?: number; hintsUsed?: number }) {
  const next = structuredClone(progression || createDefaultProgression());
  const modeStats = next.byMode[result.mode] || createDefaultModeStats();

  modeStats.completedGames += 1;
  modeStats.wins += result.won ? 1 : 0;
  modeStats.losses += result.won ? 0 : 1;
  modeStats.totalPoints += result.points;
  modeStats.totalMoves += result.moves;
  modeStats.totalElapsedMs += result.elapsedMs;

  if (typeof modeStats.currentWinStreak !== 'number') modeStats.currentWinStreak = 0;
  if (typeof modeStats.currentLossStreak !== 'number') modeStats.currentLossStreak = 0;
  if (typeof modeStats.bestWinStreak !== 'number') modeStats.bestWinStreak = 0;
  if (typeof modeStats.bestLossStreak !== 'number') modeStats.bestLossStreak = 0;

  // Captured before the streak counters below are updated, so a win can tell
  // whether it snapped a loss streak of 3+ (for the "comeback" achievement).
  const priorLossStreak = modeStats.currentLossStreak;

  if (result.won) {
    modeStats.currentWinStreak += 1;
    modeStats.currentLossStreak = 0;
    if (modeStats.currentWinStreak > modeStats.bestWinStreak) {
      modeStats.bestWinStreak = modeStats.currentWinStreak;
    }
  } else {
    modeStats.currentLossStreak += 1;
    modeStats.currentWinStreak = 0;
    if (modeStats.currentLossStreak > modeStats.bestLossStreak) {
      modeStats.bestLossStreak = modeStats.currentLossStreak;
    }
  }

  let positions: Record<string, number | null> | null = null;
  if (result.won) {
    // Every entry carries the full tuple (points/moves/elapsedMs) regardless of
    // which list it's ranked in, so the UI can show e.g. time+moves alongside
    // a best-points entry without a separate lookup.
    const scoreEntry = {
      points: result.points,
      moves: result.moves,
      elapsedMs: result.elapsedMs,
      seed: result.seed,
      timestamp: result.timestamp
    };

    modeStats.highScores.bestPoints = insertScore(
      modeStats.highScores.bestPoints,
      scoreEntry,
      (a, b) => b.points - a.points
    );

    modeStats.highScores.fastestTime = insertScore(
      modeStats.highScores.fastestTime,
      scoreEntry,
      (a, b) => a.elapsedMs - b.elapsedMs
    );

    modeStats.highScores.leastMoves = insertScore(
      modeStats.highScores.leastMoves,
      scoreEntry,
      (a, b) => a.moves - b.moves
    );

    // 1-based rank of this win in each top-10 list, or null if it missed the cut.
    const rankOf = (list: any[]) => {
      const index = list.indexOf(scoreEntry);
      return index < 0 ? null : index + 1;
    };
    positions = {
      bestPoints: rankOf(modeStats.highScores.bestPoints),
      fastestTime: rankOf(modeStats.highScores.fastestTime),
      leastMoves: rankOf(modeStats.highScores.leastMoves)
    };
  }

  next.byMode[result.mode] = modeStats;
  next.lastGame = {
    mode: result.mode,
    won: result.won,
    points: result.points,
    moves: result.moves,
    elapsedMs: result.elapsedMs,
    seed: result.seed,
    timestamp: result.timestamp,
    positions
  };

  const globalStats = computeGlobalWinStats(next.byMode);
  next.achievements.wins10 = globalStats.wins >= 10;
  next.achievements.wins100 = globalStats.wins >= 100;

  if (globalStats.completed >= 20) {
    const winRate = globalStats.wins / globalStats.completed;
    next.achievements.elite95After20 = next.achievements.elite95After20 || winRate > 0.95;
  }

  const bestWinStreakAny = MODES.reduce((best, mode) => Math.max(best, (next.byMode[mode] as ModeStats).bestWinStreak || 0), 0);
  next.achievements.winStreak5 = bestWinStreakAny >= 5;
  next.achievements.winStreak10 = bestWinStreakAny >= 10;

  const bestFastestMs = MODES.reduce((best, mode) => {
    const list = (next.byMode[mode] as ModeStats).highScores.fastestTime;
    return list.length ? Math.min(best, list[0]!.elapsedMs) : best;
  }, Infinity);
  next.achievements.speedster = bestFastestMs <= 3 * 60 * 1000;

  const bestLeastMoves = MODES.reduce((best, mode) => {
    const list = (next.byMode[mode] as ModeStats).highScores.leastMoves;
    return list.length ? Math.min(best, list[0]!.moves) : best;
  }, Infinity);
  next.achievements.efficient = bestLeastMoves <= 100;

  for (const mode of MODES) {
    const { highScores } = next.byMode[mode] as ModeStats;
    const target = SUIT_TARGETS[mode]!;
    next.achievements[`speed${mode}`] = highScores.fastestTime.length > 0 && highScores.fastestTime[0]!.elapsedMs <= target.timeMs;
    next.achievements[`moves${mode}`] = highScores.leastMoves.length > 0 && highScores.leastMoves[0]!.moves <= target.moves;
  }

  next.achievements.allRounder = MODES.every((mode) => (next.byMode[mode] as ModeStats).wins >= 1);
  next.achievements.dedicated = globalStats.completed >= 50;

  // These two depend on a single game's circumstances rather than a running
  // aggregate, so once true they stay true instead of being recomputed.
  if (result.won && (result.hintsUsed || 0) === 0) {
    next.achievements.noHintHero = true;
  }
  if (result.won && priorLossStreak >= 3) {
    next.achievements.comeback = true;
  }

  return next;
}

export type Progression = ReturnType<typeof createDefaultProgression>;

export default {
  createDefaultProgression,
  recordGameResult
};
