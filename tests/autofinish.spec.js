import {
  applyCommand,
  findAutoFinishPlan,
  isAutoFinishCandidate,
  stateHash
} from "../src/engine";
import { createSeededRandom } from "../src/engine/rng";

function card(suit, rank) {
  return { id: `${suit}${rank}`, suit, rank };
}

// Descending same-suit cards from `high` down to `low`, e.g. run("S", 13, 8).
function run(suit, high, low) {
  const cards = [];
  for (let rank = high; rank >= low; rank -= 1) cards.push(card(suit, rank));
  return cards;
}

function stateWithColumns(columns, overrides = {}) {
  const padded = Array.from({ length: 10 }, (_, i) => ({ down: [], up: columns[i] || [] }));
  return {
    mode: 2,
    seed: "autofinish",
    columns: padded,
    stockDeals: [],
    completedRuns: 6,
    completedRunCards: [],
    score: 500,
    moves: 0,
    status: "in_progress",
    commandSequence: 0,
    commandLog: [],
    ...overrides
  };
}

// Two runs left, each split across two columns with the other suit on top:
// the spade tail has to be parked in an empty column before either run can
// be completed.
function easyEndgame() {
  return stateWithColumns([
    [...run("S", 13, 8), ...run("H", 7, 1)],
    [...run("H", 13, 8), ...run("S", 7, 1)]
  ]);
}

// All face up and in progress (it has legal moves), but the whole reachable
// space is a handful of positions with no win in it.
function unsolvableEndgame() {
  const layout = [
    ["H8", "H4", "H10", "S7"], ["S9"], ["H11", "H9"], ["H12", "H6", "S10", "H7"], ["S2"],
    ["S3", "S4", "S11"], ["H3", "H5"], ["S12", "S5", "S1"], ["S13", "S8", "H13"], ["S6", "H2", "H1"]
  ];
  return stateWithColumns(layout.map((col) => col.map((id) => card(id[0], Number(id.slice(1))))));
}

function playOut(state, plan) {
  let current = state;
  for (const command of plan) {
    current = applyCommand(current, command).state;
  }
  return current;
}

describe("isAutoFinishCandidate", () => {
  it("is true when the stock is empty and every card is face up", () => {
    expect(isAutoFinishCandidate(easyEndgame())).toBe(true);
  });

  it("is false while stock remains", () => {
    const state = easyEndgame();
    state.stockDeals = [Array.from({ length: 10 }, (_, i) => card("D", i + 1))];
    expect(isAutoFinishCandidate(state)).toBe(false);
  });

  it("is false while any card is face down", () => {
    const state = easyEndgame();
    state.columns[2].down = [card("D", 5)];
    state.columns[2].up = [card("D", 4)];
    expect(isAutoFinishCandidate(state)).toBe(false);
  });

  it("is false once the game is over", () => {
    expect(isAutoFinishCandidate(stateWithColumns([], { status: "won", completedRuns: 8 }))).toBe(false);
    expect(isAutoFinishCandidate({ ...easyEndgame(), status: "lost" })).toBe(false);
  });
});

describe("findAutoFinishPlan", () => {
  it("finds a plan for an easy endgame that plays out to a win via applyCommand", () => {
    const state = easyEndgame();
    const plan = findAutoFinishPlan(state);

    expect(plan).not.toBeNull();
    for (const command of plan) {
      expect(Object.keys(command).sort()).toEqual(["sourceColumn", "startIndex", "targetColumn", "type"]);
      expect(command.type).toBe("MOVE");
    }
    const final = playOut(state, plan);
    expect(final.status).toBe("won");
    expect(final.completedRuns).toBe(8);
    expect(final.moves).toBe(plan.length);
  });

  it("is deterministic: the same position always yields the same plan", () => {
    const first = findAutoFinishPlan(easyEndgame());
    const second = findAutoFinishPlan(easyEndgame());
    expect(second).toEqual(first);
  });

  it("does not mutate the input state", () => {
    const state = easyEndgame();
    const before = structuredClone(state);
    const hashBefore = stateHash(state);
    findAutoFinishPlan(state);
    findAutoFinishPlan(unsolvableEndgame());
    expect(state).toEqual(before);
    expect(stateHash(state)).toBe(hashBefore);
  });

  it("returns null for an all-face-up position that cannot be won", () => {
    const state = unsolvableEndgame();
    expect(isAutoFinishCandidate(state)).toBe(true);
    // Even an enormous budget can't find a win: the reachable space is tiny.
    expect(findAutoFinishPlan(state, { maxNodes: 100000 })).toBeNull();
  });

  it("returns null when the node budget runs out before a win is found", () => {
    expect(findAutoFinishPlan(easyEndgame(), { maxNodes: 1 })).toBeNull();
  });

  it("returns null for positions that are not candidates", () => {
    const state = easyEndgame();
    state.stockDeals = [Array.from({ length: 10 }, (_, i) => card("D", i + 1))];
    expect(findAutoFinishPlan(state)).toBeNull();
  });

  it("never reads the wall clock, so the budget is machine-independent", () => {
    const dateNowSpy = vi.spyOn(Date, "now");
    const perfNowSpy = vi.spyOn(globalThis.performance, "now");
    try {
      findAutoFinishPlan(easyEndgame());
      findAutoFinishPlan(unsolvableEndgame());
      expect(dateNowSpy).not.toHaveBeenCalled();
      expect(perfNowSpy).not.toHaveBeenCalled();
    } finally {
      dateNowSpy.mockRestore();
      perfNowSpy.mockRestore();
    }
  });

  // Builds guaranteed-winnable all-face-up layouts by playing legal moves
  // backwards from a solved board, then checks every plan the search returns
  // is accepted move-by-move by the real engine and ends in a win.
  it("returns plans the engine accepts for a spread of solvable layouts", () => {
    let found = 0;
    for (const mode of [1, 2, 4]) {
      for (let i = 0; i < 5; i += 1) {
        const random = createSeededRandom(`autofinish-${mode}-${i}`);
        const suits = { 1: ["S"], 2: ["S", "H"], 4: ["S", "H", "C", "D"] }[mode];
        const columns = Array.from({ length: 10 }, () => []);
        for (let r = 0; r < 8; r += 1) {
          const suit = suits[r % suits.length];
          const cards = run(suit, 13, 1).map((c) => ({ ...c, id: `${c.id}-${r}` }));
          columns[Math.floor(random() * 10)].push(...cards);
        }
        for (let step = 0; step < 15; step += 1) {
          // Reverse of a legal move: lift a same-suit tail that sits on rank+1
          // (or fills its column) and drop it on any other column.
          const options = [];
          columns.forEach((col, from) => {
            for (let k = col.length - 1; k >= 0; k -= 1) {
              if (k < col.length - 1) {
                const a = col[k];
                const b = col[k + 1];
                if (a.suit !== b.suit || a.rank !== b.rank + 1) break;
              }
              if (k > 0 && col[k - 1].rank !== col[k].rank + 1) continue;
              for (let to = 0; to < 10; to += 1) if (to !== from) options.push([from, k, to]);
            }
          });
          const [from, k, to] = options[Math.floor(random() * options.length)];
          columns[to].push(...columns[from].splice(k));
        }
        const state = stateWithColumns(columns, { mode, completedRuns: 0 });
        const plan = findAutoFinishPlan(state);
        if (plan) {
          found += 1;
          expect(playOut(state, plan).status).toBe("won");
        }
      }
    }
    // Every layout is winnable; the default budget should solve them all.
    expect(found).toBe(15);
  });
});
