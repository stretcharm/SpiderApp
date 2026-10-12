/**
 * Decides whether leaving the current deal should be recorded as a loss.
 *
 * Only starting a *new* game (a different deal) counts as abandoning; restarting
 * the current seed never records a loss. An untouched deal (0 moves), a deal
 * whose result was already recorded, a deal that already recorded a loss (e.g.
 * the player undid out of a dead end), or a seed already won never records an
 * abandon loss.
 */
export function shouldRecordAbandonLoss({
  isRestart,
  status,
  moves,
  completionRecorded,
  lossRecordedForDeal,
  alreadyWon
}: {
  isRestart: boolean;
  status: string | null | undefined;
  moves: number;
  completionRecorded: boolean;
  lossRecordedForDeal: boolean;
  alreadyWon: boolean;
}): boolean {
  return !isRestart
    && status === 'in_progress'
    && moves > 0
    && !completionRecorded
    && !lossRecordedForDeal
    && !alreadyWon;
}
