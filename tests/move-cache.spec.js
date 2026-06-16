const { getRankedMoves, getRankedHints, stateHash } = require("../src/engine");

function blankState() {
  return {
    mode: 1,
    seed: "cache-seed",
    columns: Array.from({ length: 10 }, () => ({ down: [], up: [] })),
    stockDeals: [],
    completedRuns: 0,
    completedRunCards: [],
    score: 500,
    moves: 0,
    status: "in_progress",
    commandSequence: 0,
    commandLog: []
  };
}

function card(id, suit, rank) {
  return { id, suit, rank };
}

describe("move cache invariant: engine functions are deterministic for same state", () => {
  it("stateHash returns the same hash for identical state", () => {
    const state = blankState();
    state.columns[0].up = [card("s5", "S", 5)];
    state.columns[1].up = [card("h6", "H", 6)];
    expect(stateHash(state)).toBe(stateHash(state));
  });

  it("getRankedMoves returns identical results on repeated calls for unchanged state", () => {
    const state = blankState();
    state.columns[0].up = [card("s5", "S", 5)];
    state.columns[1].up = [card("h6", "H", 6)];
    state.columns[2].up = [card("s6", "S", 6)];
    const first = getRankedMoves(state);
    const second = getRankedMoves(state);
    expect(first).toEqual(second);
  });

  it("getRankedHints returns identical results on repeated calls for unchanged state", () => {
    const state = blankState();
    state.columns[0].up = [card("s5", "S", 5)];
    state.columns[1].up = [card("h6", "H", 6)];
    state.columns[2].up = [card("s6", "S", 6)];
    const first = getRankedHints(state);
    const second = getRankedHints(state);
    expect(first).toEqual(second);
  });

  it("stateHash changes after a move, invalidating the cache key", () => {
    const state = blankState();
    state.columns[0].up = [card("s5", "S", 5)];
    state.columns[1].up = [card("h6", "H", 6)];
    const hashBefore = stateHash(state);
    // Simulate a state change by mutating a column
    state.columns[0].up = [];
    state.columns[1].up.push(card("s5", "S", 5));
    const hashAfter = stateHash(state);
    expect(hashBefore).not.toBe(hashAfter);
  });
});
