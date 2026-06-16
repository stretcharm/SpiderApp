const { getBestHint, getRankedMoves, getRankedHints } = require("../src/engine");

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

  it("prefers any stack destination over an empty column", () => {
    const state = blankState();
    state.columns[0].down = [card("d0", "D", 9)];
    state.columns[0].up = [card("s5", "S", 5)];
    state.columns[1].up = [card("h6", "H", 6)];

    const hint = getBestHint(state);
    expect(hint.sourceColumn).toBe(0);
    expect(hint.targetColumn).toBe(1);
  });

  it("ranks same-suit continuation ahead of different-suit continuation", () => {
    const state = blankState();
    state.columns[0].up = [card("s5", "S", 5)];
    state.columns[1].up = [card("h6", "H", 6)];
    state.columns[2].up = [card("s6", "S", 6)];

    const rankedMoves = getRankedMoves(state).filter((move) => move.sourceColumn === 0);
    expect(rankedMoves[0].targetColumn).toBe(2);
    expect(rankedMoves[1].targetColumn).toBe(1);
  });

  it("avoids hints that split an existing same-suit run when another move exists", () => {
    const state = blankState();
    state.columns[0].up = [card("s7", "S", 7), card("s6", "S", 6)];
    state.columns[1].up = [card("h8", "H", 8)];
    state.columns[2].up = [card("s7b", "S", 7)];

    const hint = getBestHint(state);
    expect(hint.sourceColumn).toBe(0);
    expect(hint.startIndex).toBe(0);
    expect(hint.targetColumn).toBe(1);
  });

  it("does not hint moving a full top stack to an empty column", () => {
    const state = blankState();
    state.columns[0].up = [card("s7", "S", 7), card("s6", "S", 6)];

    expect(getRankedMoves(state)).toContainEqual(
      expect.objectContaining({
        sourceColumn: 0,
        startIndex: 0,
        targetColumn: 1
      })
    );
    expect(getRankedHints(state)).toEqual([]);
    expect(getBestHint(state)).toBeNull();
  });

  it("prefers the same-suit destination with a longer existing run", () => {
    const state = blankState();
    // Moving 5♠ — two same-suit destinations: one bare 6♠, one already has 8♠-7♠-6♠
    state.columns[0].up = [card("s5", "S", 5)];
    state.columns[1].up = [card("s6a", "S", 6)];
    state.columns[2].up = [card("s8", "S", 8), card("s7", "S", 7), card("s6b", "S", 6)];

    const rankedMoves = getRankedMoves(state).filter((m) => m.sourceColumn === 0);
    expect(rankedMoves[0].targetColumn).toBe(2);
  });

  it("does not hint splitting a same-suit run", () => {
    const state = blankState();
    state.columns[0].up = [card("s8", "S", 8), card("s7", "S", 7), card("s6", "S", 6)];
    state.columns[1].up = [card("d8", "D", 8)];

    expect(getRankedMoves(state)).toContainEqual(
      expect.objectContaining({
        sourceColumn: 0,
        startIndex: 1,
        targetColumn: 1
      })
    );
    expect(getRankedHints(state)).toEqual([]);
    expect(getBestHint(state)).toBeNull();
  });
});
