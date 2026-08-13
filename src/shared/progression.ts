const MODES = [1, 2, 4] as const;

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
    achievements: {
      wins10: false,
      wins100: false,
      elite95After20: false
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

export function recordGameResult(progression: any, result: { mode: number; won: boolean; points: number; moves: number; elapsedMs: number; seed?: string; timestamp?: number }) {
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

  if (result.won) {
    modeStats.highScores.bestPoints = insertScore(
      modeStats.highScores.bestPoints,
      { points: result.points, seed: result.seed, timestamp: result.timestamp },
      (a, b) => b.points - a.points
    );

    modeStats.highScores.fastestTime = insertScore(
      modeStats.highScores.fastestTime,
      { elapsedMs: result.elapsedMs, seed: result.seed, timestamp: result.timestamp },
      (a, b) => a.elapsedMs - b.elapsedMs
    );

    modeStats.highScores.leastMoves = insertScore(
      modeStats.highScores.leastMoves,
      { moves: result.moves, seed: result.seed, timestamp: result.timestamp },
      (a, b) => a.moves - b.moves
    );
  }

  next.byMode[result.mode] = modeStats;

  const globalStats = computeGlobalWinStats(next.byMode);
  next.achievements.wins10 = globalStats.wins >= 10;
  next.achievements.wins100 = globalStats.wins >= 100;

  if (globalStats.completed >= 20) {
    const winRate = globalStats.wins / globalStats.completed;
    next.achievements.elite95After20 = winRate > 0.95;
  }

  return next;
}

export type Progression = ReturnType<typeof createDefaultProgression>;

export default {
  createDefaultProgression,
  recordGameResult
};
