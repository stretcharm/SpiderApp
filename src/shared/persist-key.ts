/**
 * Computes a cheap key capturing the persistent state fields that matter for
 * dirty-checking saves. If the key is unchanged since the last successful
 * save, queueSave() can skip the work.
 */
export function computePersistKey({
  boardHash,
  pastLen,
  futureLen,
  hintCnt,
  seed
}: {
  boardHash: string;
  pastLen: number;
  futureLen: number;
  hintCnt: number;
  seed: string;
}): string {
  return `${boardHash}|${pastLen}|${futureLen}|${hintCnt}|${seed}`;
}
