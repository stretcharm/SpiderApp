/**
 * Computes a cheap key capturing the persistent state fields that matter for
 * dirty-checking saves. If the key is unchanged since the last successful
 * save, queueSave() can skip the work.
 */
function computePersistKey({ boardHash, pastLen, futureLen, hintCnt, seed }) {
  return `${boardHash}|${pastLen}|${futureLen}|${hintCnt}|${seed}`;
}

module.exports = { computePersistKey };
