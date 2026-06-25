import type { GameState } from "./types";

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const pairs = keys.map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`);
  return `{${pairs.join(",")}}`;
}

function fnv1a32(str: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function stateHash(state: GameState): string {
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
