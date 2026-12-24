import { analyzeWinnability, analyzeWinnabilityDetailed } from "../src/engine";

describe("winnability result shape", () => {
  it(
    "returns status, runsCompleted, and difficulty for common modes",
    () => {
      const modes = [2, 4];
      for (const mode of modes) {
        const res = analyzeWinnability(mode, `test-seed-${mode}-` + Math.random().toString(36).slice(2));
        expect(res).toBeDefined();
        expect(["likely_winnable", "uncertain", "likely_unwinnable"]).toContain(res.status);
        expect(typeof res.runsCompleted).toBe("number");
        expect(typeof res.difficulty).toBe("string");
      }
    },
    20000
  );
});

// Regression coverage for #101: the beam search's budget must be a deterministic
// node/evaluation count, not a wall-clock deadline, so a seed's rating cannot
// vary with CPU speed or load.
describe("winnability determinism (#101)", () => {
  it(
    "rates the same seed identically across repeated runs",
    () => {
      const mode = 2;
      const seed = "deterministic-seed-101";
      const first = analyzeWinnabilityDetailed(mode, seed);
      for (let i = 0; i < 2; i += 1) {
        const again = analyzeWinnabilityDetailed(mode, seed);
        expect(again.result).toEqual(first.result);
        expect(again.peak).toBe(first.peak);
        expect(again.depthToFirstEmptyColumn).toBe(first.depthToFirstEmptyColumn);
        expect(again.solved).toBe(first.solved);
      }
    },
    20000
  );

  it("never reads the wall clock (Date.now) while searching, so results can't depend on machine speed or load", () => {
    const dateNowSpy = vi.spyOn(Date, "now");
    dateNowSpy.mockClear();

    analyzeWinnabilityDetailed(2, "no-wall-clock-seed-101");

    expect(dateNowSpy).not.toHaveBeenCalled();
    dateNowSpy.mockRestore();
  });

  it(
    "produces the same rating whether the wall clock runs fast or slow during the search",
    () => {
      // Even if something did read Date.now(), the rating must not change with it.
      // Simulate a "slow/busy machine" by making time appear to jump far ahead of
      // any real elapsed time and confirm the result is unaffected.
      const mode = 2;
      const seed = "slow-clock-seed-101";

      const baseline = analyzeWinnabilityDetailed(mode, seed);

      const realNow = Date.now();
      const dateNowSpy = vi.spyOn(Date, "now").mockReturnValue(realNow + 10_000_000);
      const underSimulatedLoad = analyzeWinnabilityDetailed(mode, seed);
      dateNowSpy.mockRestore();

      expect(underSimulatedLoad.result).toEqual(baseline.result);
      expect(underSimulatedLoad.peak).toBe(baseline.peak);
      expect(underSimulatedLoad.depthToFirstEmptyColumn).toBe(baseline.depthToFirstEmptyColumn);
      expect(underSimulatedLoad.solved).toBe(baseline.solved);
    },
    20000
  );
});

// Recorded when the beam still applied moves through applyCommand (#152). The
// search's own move application must keep producing exactly these ratings.
describe("winnability ratings are stable (#152)", () => {
  it.each([
    // mode, seed, peak, depthToFirstEmptyColumn, solved, score
    [2, "golden-0", -846, -1, false, 62],
    [2, "golden-1", -61, 10, false, 15],
    [2, "golden-2", -939, -1, false, 67],
    [2, "golden-3", -82, 10, false, 17],
    [2, "golden-4", -1124, -1, false, 78],
    [2, "golden-5", -250, 5, false, 26],
    [2, "golden-6", -1012, -1, false, 71],
    [2, "golden-7", -1206, -1, false, 83],
    [4, "golden-0", -249, 6, false, 26],
    [4, "golden-1", -176, 10, false, 22],
    [4, "golden-2", -173, 10, false, 22],
    [4, "golden-3", -197, 9, false, 23],
    [4, "golden-4", -1171, -1, false, 81],
    [4, "golden-5", -325, 5, false, 31],
    [4, "golden-6", -1202, -1, false, 82],
    [4, "golden-7", -1271, -1, false, 87]
  ])("mode %i seed %s", (mode, seed, peak, depthToFirstEmptyColumn, solved, score) => {
    const detailed = analyzeWinnabilityDetailed(mode, seed);
    expect(detailed).toMatchObject({ peak, depthToFirstEmptyColumn, solved });
    expect(detailed.result.score).toBe(score);
  });
});
