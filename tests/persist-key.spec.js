import { computePersistKey } from "../src/shared/persist-key";

function baseArgs() {
  return {
    boardHash: "abc123",
    pastLen: 2,
    futureLen: 1,
    hintCnt: 3,
    seed: "seed-x",
    theme: "dark",
    cardFrontSet: "builtin",
    cardBackSet: "builtin",
    stackingMode: "compact",
    maxFaceUpCards: 16,
    winnableGuaranteeMode: false,
    recordedSeedsRevision: 0
  };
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

  it("returns a different key when lossTracking changes", () => {
    expect(computePersistKey({ ...baseArgs(), lossTracking: "true|false|true" })).not.toBe(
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

  it("returns a different key when theme changes", () => {
    expect(computePersistKey({ ...baseArgs(), theme: "light" })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when cardFrontSet changes", () => {
    expect(computePersistKey({ ...baseArgs(), cardFrontSet: "hayeah" })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when cardBackSet changes", () => {
    expect(computePersistKey({ ...baseArgs(), cardBackSet: "hayeah" })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when stackingMode changes", () => {
    expect(computePersistKey({ ...baseArgs(), stackingMode: "relaxed" })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when maxFaceUpCards changes", () => {
    expect(computePersistKey({ ...baseArgs(), maxFaceUpCards: 20 })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when winnableGuaranteeMode changes", () => {
    expect(computePersistKey({ ...baseArgs(), winnableGuaranteeMode: true })).not.toBe(
      computePersistKey(baseArgs())
    );
  });

  it("returns a different key when recordedSeedsRevision changes", () => {
    expect(computePersistKey({ ...baseArgs(), recordedSeedsRevision: 1 })).not.toBe(
      computePersistKey(baseArgs())
    );
  });
});
