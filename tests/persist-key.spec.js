const { computePersistKey } = require("../src/shared/persist-key");

function baseArgs() {
  return { boardHash: "abc123", pastLen: 2, futureLen: 1, hintCnt: 3, seed: "seed-x" };
}

describe("computePersistKey", () => {
  it("returns equal keys for equal inputs", () => {
    expect(computePersistKey(baseArgs())).toBe(computePersistKey(baseArgs()));
  });

  it("returns a different key when boardHash changes", () => {
    expect(computePersistKey({ ...baseArgs(), boardHash: "different" })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when pastLen changes", () => {
    expect(computePersistKey({ ...baseArgs(), pastLen: 99 })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when futureLen changes", () => {
    expect(computePersistKey({ ...baseArgs(), futureLen: 99 })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when hintCnt changes", () => {
    expect(computePersistKey({ ...baseArgs(), hintCnt: 99 })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when seed changes", () => {
    expect(computePersistKey({ ...baseArgs(), seed: "other-seed" })).not.toBe(
      computePersistKey(baseArgs())
    );
  });
});
