/**
 * Computes a cheap key capturing the persistent state fields that matter for
 * dirty-checking saves. If the key is unchanged since the last successful
 * save, queueSave() can skip the work.
 *
 * recordedSeedsRevision stands in for the recordedSeeds set contents:
 * callers bump it on every add/delete/clear so the key changes whenever the
 * set does. lossTracking covers the per-deal loss flags, which can change
 * without the board changing.
 */
export function computePersistKey({
  boardHash,
  pastLen,
  futureLen,
  hintCnt,
  seed,
  theme,
  cardFrontSet,
  cardBackSet,
  stackingMode,
  maxFaceUpCards,
  winnableGuaranteeMode,
  recordedSeedsRevision,
  lossTracking = ''
}: {
  boardHash: string;
  pastLen: number;
  futureLen: number;
  hintCnt: number;
  seed: string;
  theme: string;
  cardFrontSet: string;
  cardBackSet: string;
  stackingMode: string;
  maxFaceUpCards: number;
  winnableGuaranteeMode: boolean;
  recordedSeedsRevision: number;
  lossTracking?: string;
}): string {
  return `${boardHash}|${pastLen}|${futureLen}|${hintCnt}|${seed}|${theme}|${cardFrontSet}|${cardBackSet}|${stackingMode}|${maxFaceUpCards}|${winnableGuaranteeMode}|${recordedSeedsRevision}|${lossTracking}`;
}
