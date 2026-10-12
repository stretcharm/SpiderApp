import { describe, it, expect } from "vitest";
import { shouldRecordAbandonLoss } from "../src/shared/abandon-loss";

function baseArgs() {
  return {
    isRestart: false,
    status: "in_progress",
    moves: 5,
    completionRecorded: false,
    lossRecordedForDeal: false,
    alreadyWon: false
  };
}

describe("shouldRecordAbandonLoss", () => {
  it("records a loss when starting a new game over an in-progress game with moves", () => {
    expect(shouldRecordAbandonLoss(baseArgs())).toBe(true);
  });

  it("never records a loss when restarting the current seed", () => {
    expect(shouldRecordAbandonLoss({ ...baseArgs(), isRestart: true })).toBe(false);
  });

  it("does not record a loss for an untouched deal", () => {
    expect(shouldRecordAbandonLoss({ ...baseArgs(), moves: 0 })).toBe(false);
  });

  it("does not record a loss when the game is already won or lost", () => {
    expect(shouldRecordAbandonLoss({ ...baseArgs(), status: "won" })).toBe(false);
    expect(shouldRecordAbandonLoss({ ...baseArgs(), status: "lost" })).toBe(false);
  });

  it("does not record a loss when the result was already recorded", () => {
    expect(shouldRecordAbandonLoss({ ...baseArgs(), completionRecorded: true })).toBe(false);
  });

  it("does not record a second loss after undoing out of a recorded dead end", () => {
    expect(shouldRecordAbandonLoss({ ...baseArgs(), lossRecordedForDeal: true })).toBe(false);
  });

  it("does not record a loss for a seed already won", () => {
    expect(shouldRecordAbandonLoss({ ...baseArgs(), alreadyWon: true })).toBe(false);
  });

  it("does not record a loss when there is no game state", () => {
    expect(shouldRecordAbandonLoss({ ...baseArgs(), status: null })).toBe(false);
  });
});
