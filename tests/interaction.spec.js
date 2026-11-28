import { vi } from "vitest";
import {
  classifyPointerAction,
  classifyGestureDirection,
  resolveCycledMove,
  resolveCycledHint,
  keyboardActionFromEvent,
  createHoldRepeater,
  DEFAULT_HOLD_REPEAT_DELAY_MS,
  DEFAULT_HOLD_REPEAT_INTERVAL_MS
} from "../src/shared/interaction";

describe("interaction helpers", () => {
  it("classifies click vs drag consistently for pointer inputs", () => {
    expect(
      classifyPointerAction({ startX: 10, startY: 10, endX: 14, endY: 12, threshold: 8 })
    ).toBe("click");
    expect(
      classifyPointerAction({ startX: 10, startY: 10, endX: 30, endY: 12, threshold: 8 })
    ).toBe("drag");
  });

  it("cycles destinations deterministically for repeated selection", () => {
    const rankedMoves = [
      { sourceColumn: 0, startIndex: 0, targetColumn: 1, rankScore: 100 },
      { sourceColumn: 0, startIndex: 0, targetColumn: 3, rankScore: 95 }
    ];

    const first = resolveCycledMove({
      rankedMoves,
      sourceColumn: 0,
      startIndex: 0,
      boardHash: "abc",
      priorCycle: null
    });
    const second = resolveCycledMove({
      rankedMoves,
      sourceColumn: 0,
      startIndex: 0,
      boardHash: "abc",
      priorCycle: first.cycle
    });

    expect(first.move.targetColumn).toBe(1);
    expect(second.move.targetColumn).toBe(3);
  });

  it("cycles ranked hint options across repeated hint requests", () => {
    const rankedMoves = [
      { sourceColumn: 0, startIndex: 0, targetColumn: 1, rankScore: 100 },
      { sourceColumn: 4, startIndex: 2, targetColumn: 7, rankScore: 92 }
    ];

    const first = resolveCycledHint({
      rankedMoves,
      boardHash: "board-1",
      priorCycle: null
    });
    const second = resolveCycledHint({
      rankedMoves,
      boardHash: "board-1",
      priorCycle: first.cycle
    });

    expect(first.move.targetColumn).toBe(1);
    expect(first.cycle.totalOptions).toBe(2);
    expect(second.move.targetColumn).toBe(7);
  });

  it("classifies gesture vector as vertical or horizontal dominant", () => {
    expect(classifyGestureDirection({ dx: 2, dy: 10 })).toBe("vertical");
    expect(classifyGestureDirection({ dx: 10, dy: 2 })).toBe("horizontal");
    expect(classifyGestureDirection({ dx: 5, dy: 5 })).toBe("vertical");
    expect(classifyGestureDirection({ dx: -2, dy: -10 })).toBe("vertical");
  });

  it("maps keyboard shortcuts to canonical actions", () => {
    expect(keyboardActionFromEvent({ key: "z", ctrlKey: true, metaKey: false })).toBe("undo");
    expect(keyboardActionFromEvent({ key: "Y", ctrlKey: true, metaKey: false })).toBe("redo");
    expect(keyboardActionFromEvent({ key: "h", ctrlKey: false, metaKey: false })).toBe("hint");
    expect(keyboardActionFromEvent({ key: "?", ctrlKey: false, metaKey: false })).toBe("hint");
    expect(keyboardActionFromEvent({ key: "/", ctrlKey: false, metaKey: false, shiftKey: true })).toBe("hint");
  });

  it("ignores modified letter hotkeys (Ctrl, Meta, Alt) but allows undo/redo and arrow keys", () => {
    // Modified letter keys should return null
    expect(keyboardActionFromEvent({ key: "n", ctrlKey: true, metaKey: false })).toBe(null);
    expect(keyboardActionFromEvent({ key: "r", ctrlKey: true, metaKey: false })).toBe(null);
    expect(keyboardActionFromEvent({ key: "d", ctrlKey: false, metaKey: true })).toBe(null);
    expect(keyboardActionFromEvent({ key: "h", ctrlKey: false, metaKey: false, altKey: true })).toBe(null);

    // Plain letter keys should still work
    expect(keyboardActionFromEvent({ key: "n", ctrlKey: false, metaKey: false })).toBe("new_game");
    expect(keyboardActionFromEvent({ key: "r", ctrlKey: false, metaKey: false })).toBe("restart_seed");
    expect(keyboardActionFromEvent({ key: "d", ctrlKey: false, metaKey: false })).toBe("deal_stock");
    expect(keyboardActionFromEvent({ key: "h", ctrlKey: false, metaKey: false })).toBe("hint");

    // Ctrl/Meta+Z and Ctrl/Meta+Y should still work
    expect(keyboardActionFromEvent({ key: "z", ctrlKey: true, metaKey: false })).toBe("undo");
    expect(keyboardActionFromEvent({ key: "y", ctrlKey: true, metaKey: false })).toBe("redo");
    expect(keyboardActionFromEvent({ key: "z", ctrlKey: false, metaKey: true })).toBe("undo");
    expect(keyboardActionFromEvent({ key: "y", ctrlKey: false, metaKey: true })).toBe("redo");

    // Arrow keys should still work
    expect(keyboardActionFromEvent({ key: "ArrowLeft", ctrlKey: false, metaKey: false })).toBe("undo");
    expect(keyboardActionFromEvent({ key: "ArrowRight", ctrlKey: false, metaKey: false })).toBe("redo");
  });

  it("repeats action after hold delay and suppresses trailing click", () => {
    vi.useFakeTimers();
    try {
      const onTrigger = vi.fn();
      const repeater = createHoldRepeater({ onTrigger });

      repeater.start();
      vi.advanceTimersByTime(DEFAULT_HOLD_REPEAT_DELAY_MS - 1);
      expect(onTrigger).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
      expect(onTrigger).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(DEFAULT_HOLD_REPEAT_INTERVAL_MS * 3);
      expect(onTrigger).toHaveBeenCalledTimes(4);

      repeater.stop();
      vi.advanceTimersByTime(DEFAULT_HOLD_REPEAT_INTERVAL_MS * 3);
      expect(onTrigger).toHaveBeenCalledTimes(4);
      expect(repeater.shouldSuppressClick(true)).toBe(true);
      expect(repeater.shouldSuppressClick(true)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not trigger repeat when stopped before delay or when shouldStop becomes true", () => {
    vi.useFakeTimers();
    try {
      let stopped = false;
      const onTrigger = vi.fn();
      const repeater = createHoldRepeater({
        onTrigger,
        shouldStop: () => stopped
      });

      repeater.start();
      vi.advanceTimersByTime(DEFAULT_HOLD_REPEAT_DELAY_MS - 50);
      repeater.stop();
      vi.advanceTimersByTime(500);
      expect(onTrigger).not.toHaveBeenCalled();
      expect(repeater.shouldSuppressClick(true)).toBe(false);

      repeater.start();
      vi.advanceTimersByTime(DEFAULT_HOLD_REPEAT_DELAY_MS);
      expect(onTrigger).toHaveBeenCalledTimes(1);

      stopped = true;
      vi.advanceTimersByTime(DEFAULT_HOLD_REPEAT_INTERVAL_MS * 3);
      expect(onTrigger).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("never suppresses a keyboard click, even after a hold that ended without a click", () => {
    vi.useFakeTimers();
    try {
      const repeater = createHoldRepeater({ onTrigger: vi.fn() });

      // Hold until it repeats, then the hold ends with no click (dragged off / long-press)
      repeater.start();
      vi.advanceTimersByTime(DEFAULT_HOLD_REPEAT_DELAY_MS + DEFAULT_HOLD_REPEAT_INTERVAL_MS);
      repeater.stop();

      expect(repeater.shouldSuppressClick(false)).toBe(false);
      // The stale flag is cleared, so a later click is not swallowed either
      expect(repeater.shouldSuppressClick(true)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears the repeat flag when a new hold starts", () => {
    vi.useFakeTimers();
    try {
      const repeater = createHoldRepeater({ onTrigger: vi.fn() });

      repeater.start();
      vi.advanceTimersByTime(DEFAULT_HOLD_REPEAT_DELAY_MS);
      repeater.stop();

      // A quick tap after the abandoned hold must still trigger normally
      repeater.start();
      repeater.stop();
      expect(repeater.shouldSuppressClick(true)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
