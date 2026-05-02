const {
  applyCommand,
  analyzeWinnability,
  createInitialState,
  enumerateLegalMoves,
  legalStockDeal,
  stateHash
} = require("../src/engine");

function card(id, suit, rank) {
  return { id, suit, rank };
}

function blankState() {
  return {
    mode: 1,
    seed: "custom",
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

describe("engine setup and determinism", () => {
  it("creates valid initial spider layout", () => {
    const state = createInitialState({ mode: 4, seed: "seed-a" });
    const columnSizes = state.columns.map((column) => column.down.length + column.up.length);

    expect(columnSizes).toEqual([6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
    expect(state.stockDeals).toHaveLength(5);
    expect(state.stockDeals.every((deal) => deal.length === 10)).toBe(true);
    expect(state.columns.every((column) => column.up.length === 1)).toBe(true);
  });

  it("reproduces identical initial state for same seed and mode", () => {
    const a = createInitialState({ mode: 2, seed: "fixed-seed" });
    const b = createInitialState({ mode: 2, seed: "fixed-seed" });

    expect(stateHash(a)).toBe(stateHash(b));
  });

  it("replays deterministically for same command sequence", () => {
    let a = createInitialState({ mode: 1, seed: "replay-seed" });
    let b = createInitialState({ mode: 1, seed: "replay-seed" });

    for (let i = 0; i < 30; i += 1) {
      const legal = enumerateLegalMoves(a);
      let command = null;
      if (legal.length > 0) {
        command = legal[0];
      } else if (legalStockDeal(a)) {
        command = { type: "DEAL_STOCK" };
      } else {
        break;
      }

      a = applyCommand(a, command).state;
      b = applyCommand(b, command).state;
      expect(stateHash(a)).toBe(stateHash(b));
    }
  });
});

describe("engine rules", () => {
  it("rejects illegal stock deal when a column is empty", () => {
    const state = blankState();
    state.columns[0].up = [card("x", "S", 7)];
    state.columns[1].up = [card("y", "S", 8)];
    state.stockDeals = [Array.from({ length: 10 }, (_, i) => card(`d${i}`, "S", ((i % 13) + 1)))];

    expect(legalStockDeal(state)).toBe(false);
  });

  it("applies legal move and flips a face-down card", () => {
    const state = blankState();
    state.columns[0].down = [card("d1", "S", 12)];
    state.columns[0].up = [card("u1", "S", 5)];
    state.columns[1].up = [card("t1", "H", 6)];

    const next = applyCommand(state, {
      type: "MOVE",
      sourceColumn: 0,
      startIndex: 0,
      targetColumn: 1
    }).state;

    expect(next.columns[1].up.map((c) => c.rank)).toEqual([6, 5]);
    expect(next.columns[0].up).toHaveLength(1);
    expect(next.columns[0].up[0].rank).toBe(12);
  });

  it("auto-removes completed same-suit K-to-A run", () => {
    const state = blankState();
    state.columns[0].up = [
      card("k", "S", 13),
      card("q", "S", 12),
      card("j", "S", 11),
      card("t", "S", 10),
      card("9", "S", 9),
      card("8", "S", 8),
      card("7", "S", 7),
      card("6", "S", 6),
      card("5", "S", 5),
      card("4", "S", 4),
      card("3", "S", 3),
      card("2", "S", 2)
    ];
    state.columns[1].up = [card("a", "S", 1)];

    const next = applyCommand(state, {
      type: "MOVE",
      sourceColumn: 1,
      startIndex: 0,
      targetColumn: 0
    }).state;

    expect(next.columns[0].up).toHaveLength(0);
    expect(next.completedRuns).toBe(1);
    expect(next.completedRunCards).toEqual([card("a", "S", 1)]);
    expect(next.score).toBe(599);
  });
});

describe("winnability difficulty labeling", () => {
  it("does not label heuristic results as impossible", () => {
    const analysis = analyzeWinnability(4, "1777715564311-486590");

    expect(analysis.difficulty).not.toBe("impossible");
  });
});
