const { analyzeWinnability } = require("../src/engine");

describe("winnability result shape", () => {
  it("returns status, runsCompleted, and difficulty for common modes", () => {
    const modes = [2, 4];
    for (const mode of modes) {
      const res = analyzeWinnability(mode, `test-seed-${mode}-` + Math.random().toString(36).slice(2));
      expect(res).toBeDefined();
      expect(["likely_winnable", "uncertain", "likely_unwinnable"]).toContain(res.status);
      expect(typeof res.runsCompleted).toBe("number");
      expect(typeof res.difficulty).toBe("string");
    }
  });
});
