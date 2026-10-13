import { findAutoFinishPlan } from "../src/engine";

// getRankedMoves always ranks a run-completing (and so, with 7 runs done,
// winning) move above every other move, so with the real ordering an
// immediate win is never left behind a non-winning sibling. Reverse the
// ordering here to force that situation and check the node budget only
// limits expansion: moves already pending on the stack are still tried.
vi.mock("../src/engine/hint", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, getRankedMoves: (state) => actual.getRankedMoves(state).reverse() };
});

function card(suit, rank) {
  return { id: `${suit}${rank}`, suit, rank };
}

describe("findAutoFinishPlan budget", () => {
  it("still finds an immediate win among pending moves after the budget is spent", () => {
    const columns = Array.from({ length: 10 }, () => ({ down: [], up: [] }));
    for (let rank = 13; rank >= 2; rank -= 1) columns[0].up.push(card("S", rank));
    columns[1].up.push(card("S", 1));
    const state = {
      mode: 1,
      seed: "budget",
      columns,
      stockDeals: [],
      completedRuns: 7,
      completedRunCards: [],
      score: 500,
      moves: 0,
      status: "in_progress",
      commandSequence: 0,
      commandLog: []
    };

    // The root expansion uses the whole budget; the winning move (ace onto
    // the 2) is tried only after several non-winning siblings.
    expect(findAutoFinishPlan(state, { maxNodes: 1 })).toEqual([
      { type: "MOVE", sourceColumn: 1, startIndex: 0, targetColumn: 0 }
    ]);
  });
});
