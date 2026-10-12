/**
 * Decides whether leaving the current deal should be recorded as a loss.
 *
 * Only starting a *new* game (a different deal) counts as abandoning; restarting
 * the current seed never records a loss. An untouched deal (0 moves, and not
 * played before a restart), a deal whose result was already recorded, a deal
 * that already recorded a loss (e.g. the player undid out of a dead end), or a
 * seed already won never records an abandon loss.
 */
export function shouldRecordAbandonLoss({
  isRestart,
  status,
  moves,
  playedBeforeRestart = false,
  completionRecorded,
  lossRecordedForDeal,
  alreadyWon
}: {
  isRestart: boolean;
  status: string | null | undefined;
  moves: number;
  playedBeforeRestart?: boolean;
  completionRecorded: boolean;
  lossRecordedForDeal: boolean;
  alreadyWon: boolean;
}): boolean {
  return !isRestart
    && status === 'in_progress'
    && (moves > 0 || playedBeforeRestart)
    && !completionRecorded
    && !lossRecordedForDeal
    && !alreadyWon;
}

/**
 * Per-deal flags kept when a deal is restarted: a replay of the same deal keeps
 * "played" (so abandoning it later still counts) and "loss recorded" (so it
 * records at most one loss). A different deal starts clean.
 */
export function dealFlagsAfterRestart({
  sameDeal,
  status,
  moves,
  playedBeforeRestart,
  lossRecordedForDeal
}: {
  sameDeal: boolean;
  status: string | null | undefined;
  moves: number;
  playedBeforeRestart: boolean;
  lossRecordedForDeal: boolean;
}): { playedBeforeRestart: boolean; lossRecordedForDeal: boolean } {
  return {
    playedBeforeRestart: sameDeal && (playedBeforeRestart || (status === 'in_progress' && moves > 0)),
    lossRecordedForDeal: sameDeal && lossRecordedForDeal
  };
}

/**
 * Reads the per-deal loss tracking back from a saved game. The revert snapshot
 * is only accepted if its progression looks like one (it replaces the player's
 * stats when used). Saves without the loss flag fall back to historyHasLoss
 * (a lost position in the restored history).
 */
export function restoreDealLossTracking(
  savedGame: any,
  historyHasLoss: boolean
): { lastLossRevertState: any; lossRecordedForDeal: boolean; dealPlayedBeforeRestart: boolean } {
  const snapshot = savedGame && savedGame.lastLossRevertState;
  const progression = snapshot && snapshot.progression;
  const validSnapshot = !!progression
    && typeof progression.byMode === 'object' && progression.byMode !== null
    && typeof progression.achievements === 'object' && progression.achievements !== null;
  return {
    lastLossRevertState: validSnapshot ? snapshot : null,
    lossRecordedForDeal: savedGame && typeof savedGame.lossRecordedForDeal === 'boolean'
      ? savedGame.lossRecordedForDeal
      : historyHasLoss,
    dealPlayedBeforeRestart: !!savedGame && savedGame.dealPlayedBeforeRestart === true
  };
}
