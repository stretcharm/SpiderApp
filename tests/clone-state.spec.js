// cloneState() shallow-copies commandLog instead of deep-cloning it, so that
// applying a command costs the same at move 1 and move 400. These tests pin
// the isolation guarantees that change relies on.
import { applyCommand, createInitialState, getRankedMoves, stateHash } from "../src/engine";
import { cloneState } from "../src/engine/state";

function playMoves(state, count) {
  let current = state;
  for (let i = 0; i < count; i += 1) {
    const ranked = getRankedMoves(current);
    const command = ranked.length
      ? {
          type: "MOVE",
          sourceColumn: ranked[0].sourceColumn,
          startIndex: ranked[0].startIndex,
          targetColumn: ranked[0].targetColumn
        }
      : { type: "DEAL_STOCK" };
    current = applyCommand(current, command).state;
  }
  return current;
}

describe("cloneState", () => {
  it("deep-copies gameplay data so clones cannot alias the original", () => {
    const state = playMoves(createInitialState({ mode: 4, seed: "clone-seed" }), 12);
    const clone = cloneState(state);

    expect(clone.columns).not.toBe(state.columns);
    expect(clone.columns[0]).not.toBe(state.columns[0]);
    expect(clone.columns[0].up).not.toBe(state.columns[0].up);
    expect(clone.stockDeals).not.toBe(state.stockDeals);
    expect(clone.completedRunCards).not.toBe(state.completedRunCards);

    clone.columns[0].up.push({ id: "x", suit: "S", rank: 1 });
    expect(state.columns[0].up).not.toContainEqual({ id: "x", suit: "S", rank: 1 });
  });

  it("preserves commandLog contents in a fresh array", () => {
    const state = playMoves(createInitialState({ mode: 4, seed: "clone-seed" }), 12);
    const clone = cloneState(state);

    expect(clone.commandLog).not.toBe(state.commandLog);
    expect(clone.commandLog).toEqual(state.commandLog);
    expect(clone.commandSequence).toBe(state.commandSequence);

    // Appending to the clone's log must not reach the original.
    clone.commandLog.push({ sequence: 999, command: { type: "MOVE" }, beforeHash: "a", afterHash: "b" });
    expect(state.commandLog).toHaveLength(12);
  });

  it("keeps replay from seed plus logged commands reproducible", () => {
    const played = playMoves(createInitialState({ mode: 4, seed: "clone-seed" }), 40);

    let replayed = createInitialState({ mode: 4, seed: "clone-seed" });
    for (const entry of played.commandLog) {
      replayed = applyCommand(replayed, entry.command).state;
    }

    expect(stateHash(replayed)).toBe(stateHash(played));
    expect(replayed.commandLog).toHaveLength(played.commandLog.length);
  });
});
