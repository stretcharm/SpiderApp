const { getBestHint } = require("../src/engine");

function card(id, suit, rank) {
  return { id, suit, rank };
}

function blankState() {
  return {
    mode: 1,
    seed: "hint-seed",
    columns: Array.from({ length: 10 }, () => ({ down: [], up: [] })),
    stockDeals: [],
    completedRuns: 0,
    score: 500,
    moves: 0,
    status: "in_progress",
    commandSequence: 0,
    commandLog: []
  };
}

describe("hint ranking", () => {
  it("prefers same-suit continuation when available", () => {
    const state = blankState();
    state.columns[0].up = [card("s5", "S", 5)];
    state.columns[1].up = [card("s6", "S", 6)];
    state.columns[2].up = [card("h6", "H", 6)];

    const hint = getBestHint(state);
    expect(hint.sourceColumn).toBe(0);
    expect(hint.targetColumn).toBe(1);
  });
});
