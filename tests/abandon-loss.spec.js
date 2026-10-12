import { describe, it, expect } from "vitest";
import { shouldRecordAbandonLoss, dealFlagsAfterRestart, restoreDealLossTracking } from "../src/shared/abandon-loss";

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

  it("records a loss for an untouched deal that was played before a restart", () => {
    expect(shouldRecordAbandonLoss({ ...baseArgs(), moves: 0, playedBeforeRestart: true })).toBe(true);
    expect(shouldRecordAbandonLoss({ ...baseArgs(), moves: 0, playedBeforeRestart: true, isRestart: true })).toBe(false);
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

describe("dealFlagsAfterRestart", () => {
  const args = { sameDeal: true, status: "in_progress", moves: 0, playedBeforeRestart: false, lossRecordedForDeal: false };

  it("marks a played in-progress deal as played after restarting it", () => {
    expect(dealFlagsAfterRestart({ ...args, moves: 12 })).toEqual({ playedBeforeRestart: true, lossRecordedForDeal: false });
  });

  it("keeps the played mark across repeated restarts", () => {
    expect(dealFlagsAfterRestart({ ...args, playedBeforeRestart: true }).playedBeforeRestart).toBe(true);
  });

  it("keeps a recorded loss for the same deal", () => {
    expect(dealFlagsAfterRestart({ ...args, status: "lost", moves: 30, lossRecordedForDeal: true }))
      .toEqual({ playedBeforeRestart: false, lossRecordedForDeal: true });
  });

  it("does not mark an untouched deal as played", () => {
    expect(dealFlagsAfterRestart(args).playedBeforeRestart).toBe(false);
  });

  it("starts clean when the restart lands on a different deal", () => {
    expect(dealFlagsAfterRestart({ ...args, sameDeal: false, moves: 12, playedBeforeRestart: true, lossRecordedForDeal: true }))
      .toEqual({ playedBeforeRestart: false, lossRecordedForDeal: false });
  });
});

describe("restoreDealLossTracking", () => {
  const progression = { byMode: { 1: {} }, achievements: {} };

  it("restores the saved flags and a valid revert snapshot", () => {
    const saved = { lossRecordedForDeal: true, dealPlayedBeforeRestart: true, lastLossRevertState: { progression } };
    expect(restoreDealLossTracking(saved, false)).toEqual({
      lastLossRevertState: { progression },
      lossRecordedForDeal: true,
      dealPlayedBeforeRestart: true
    });
  });

  it("prefers the saved loss flag over the history fallback", () => {
    expect(restoreDealLossTracking({ lossRecordedForDeal: false }, true).lossRecordedForDeal).toBe(false);
  });

  it("falls back to the history for saves without the fields", () => {
    expect(restoreDealLossTracking({}, true)).toEqual({
      lastLossRevertState: null,
      lossRecordedForDeal: true,
      dealPlayedBeforeRestart: false
    });
  });

  it("rejects a malformed revert snapshot", () => {
    expect(restoreDealLossTracking({ lastLossRevertState: { progression: {} } }, false).lastLossRevertState).toBeNull();
    expect(restoreDealLossTracking({ lastLossRevertState: { progression: { byMode: null, achievements: {} } } }, false).lastLossRevertState).toBeNull();
  });
});
