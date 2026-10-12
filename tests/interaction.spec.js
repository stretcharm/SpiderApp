import {
  classifyPointerAction,
  classifyGestureDirection,
  resolveCycledMove,
  resolveCycledHint,
  keyboardActionFromEvent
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
});
