const { createInitialState, enumerateLegalMoves } = require("../src/engine");

describe("engine performance guard", () => {
  it("enumerates legal moves quickly on repeated calls", () => {
    const state = createInitialState({ mode: 4, seed: "perf-seed" });
    const start = Date.now();

    for (let i = 0; i < 500; i += 1) {
      enumerateLegalMoves(state);
    }

    const elapsed = Date.now() - start;
    expect(elapsed).toBeLessThan(400);
  });
});
