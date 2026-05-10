/** @typedef {import('./types').GameState} GameState */

function stableStringify(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const keys = Object.keys(value).sort();
  const pairs = keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`);
  return `{${pairs.join(",")}}`;
}

function fnv1a32(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * @param {GameState} state
 * @returns {string}
 */
function stateHash(state) {
  const snapshot = {
    mode: state.mode,
    seed: state.seed,
    columns: state.columns,
    stockDeals: state.stockDeals,
    completedRuns: state.completedRuns,
    score: state.score,
    moves: state.moves,
    status: state.status
  };

  return fnv1a32(stableStringify(snapshot));
}

module.exports = {
  stateHash
};
