import { hasCompleteDeck } from "../src/shared/deck-integrity";
import { createInitialState, autoRemoveCompletedRuns } from "../src/engine/state";

// Pulls one card of each rank K..A of `suit` out of the columns/stock and
// stacks them on column `columnIndex`, then lets the engine remove the
// completed run exactly as it would during play.
function completeRun(state, suit, columnIndex) {
  const run = [];
  for (let rank = 13; rank >= 1; rank -= 1) {
    const take = (cards) => {
      const i = cards.findIndex((c) => c.suit === suit && c.rank === rank);
      return i === -1 ? null : cards.splice(i, 1)[0];
    };
    let card = null;
    for (const col of state.columns) {
      card = card || take(col.up) || take(col.down);
    }
    for (const deal of state.stockDeals) {
      card = card || take(deal);
    }
    run.push(card);
  }
  state.columns[columnIndex].up.push(...run);
  autoRemoveCompletedRuns(state);
}

describe("hasCompleteDeck", () => {
  it.each([1, 2, 4])("accepts a fresh %i-suit deal", (mode) => {
    expect(hasCompleteDeck(createInitialState({ mode, seed: "deck-check" }))).toBe(true);
  });

  it("accepts a state with completed runs (regression: #139)", () => {
    const state = createInitialState({ mode: 2, seed: "deck-check" });
    completeRun(state, "S", 0);
    completeRun(state, "H", 1);
    expect(state.completedRuns).toBe(2);
    expect(state.completedRunCards).toHaveLength(2);
    expect(hasCompleteDeck(state)).toBe(true);
  });

  it("accepts a fully completed board (all 8 runs, empty tableau and stock)", () => {
    const state = createInitialState({ mode: 4, seed: "deck-check" });
    let column = 0;
    for (const suit of ["S", "H", "C", "D", "S", "H", "C", "D"]) {
      completeRun(state, suit, column++);
    }
    for (const col of state.columns) col.up.push(...col.down.splice(0));
    expect(state.completedRuns).toBe(8);
    expect(state.columns.every((col) => col.up.length === 0 && col.down.length === 0)).toBe(true);
    expect(state.stockDeals.every((deal) => deal.length === 0)).toBe(true);
    expect(hasCompleteDeck(state)).toBe(true);
  });

  it("rejects a wrong rank even when suit totals still match", () => {
    const state = createInitialState({ mode: 1, seed: "deck-check" });
    const card = state.columns[0].up[0];
    state.columns[0].up[0] = { ...card, rank: card.rank === 13 ? 12 : 13 };
    expect(hasCompleteDeck(state)).toBe(false);
  });

  it("rejects a missing card", () => {
    const state = createInitialState({ mode: 1, seed: "deck-check" });
    state.columns[0].up.pop();
    expect(hasCompleteDeck(state)).toBe(false);
  });

  it("rejects a duplicate card id", () => {
    const state = createInitialState({ mode: 1, seed: "deck-check" });
    state.columns[0].up[0] = { ...state.columns[1].up[0] };
    expect(hasCompleteDeck(state)).toBe(false);
  });

  it("rejects a suit that the mode doesn't deal", () => {
    const state = createInitialState({ mode: 1, seed: "deck-check" });
    state.columns[0].up[0] = { ...state.columns[0].up[0], suit: "H" };
    expect(hasCompleteDeck(state)).toBe(false);
  });

  it("rejects completedRuns that disagree with completedRunCards", () => {
    const state = createInitialState({ mode: 2, seed: "deck-check" });
    completeRun(state, "S", 0);
    state.completedRuns = 2;
    expect(hasCompleteDeck(state)).toBe(false);
  });

  it("rejects a completed-run entry that isn't an Ace", () => {
    const state = createInitialState({ mode: 2, seed: "deck-check" });
    completeRun(state, "S", 0);
    state.completedRunCards[0] = { ...state.completedRunCards[0], rank: 5 };
    expect(hasCompleteDeck(state)).toBe(false);
  });
});
