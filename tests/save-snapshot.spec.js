// Tests for the persisted-history bounding helper.
// boundHistoryForPersistence is a pure function extracted from buildSnapshot();
// it is duplicated here because app.ts is an IIFE bundle not importable in Node.
function boundHistoryForPersistence(entries, max) {
  return entries.slice(-max);
}

// Matches MAX_HISTORY_DEPTH in app.ts: the in-memory undo/redo depth kept
// during play.
const MAX_HISTORY_DEPTH = 1000;

// Matches MAX_PERSISTED_HISTORY in app.ts (fix #62): deliberately kept well
// below MAX_HISTORY_DEPTH. Each history entry is a full GameState snapshot
// (~4KB), and undo/redo history dominates save-file size — persisting the
// full in-memory depth made the save grow to several MB and re-serialize/
// rewrite that much on every move. In-memory undo depth during play is
// unaffected; only how much of that history survives an app restart shrinks.
const MAX_PERSISTED_HISTORY = 50;

describe("boundHistoryForPersistence", () => {
  it("returns all entries when count is within the limit", () => {
    const entries = Array.from({ length: 10 }, (_, i) => ({ seq: i }));
    const result = boundHistoryForPersistence(entries, MAX_PERSISTED_HISTORY);
    expect(result).toHaveLength(10);
    expect(result).toEqual(entries);
  });

  it("caps to the most recent MAX_PERSISTED_HISTORY entries", () => {
    const entries = Array.from({ length: 700 }, (_, i) => ({ seq: i }));
    const result = boundHistoryForPersistence(entries, MAX_PERSISTED_HISTORY);
    expect(result).toHaveLength(MAX_PERSISTED_HISTORY);
    // Should keep the most recent (tail) entries
    expect(result[0]).toEqual({ seq: 650 });
    expect(result[MAX_PERSISTED_HISTORY - 1]).toEqual({ seq: 699 });
  });

  it("caps persisted history well below the in-memory MAX_HISTORY_DEPTH (1000 moves)", () => {
    // Regression for #62: persisting the full in-memory undo depth made the
    // save file grow linearly with play length (~800KB at 200 moves, ~3.9MB
    // at the 1000-move cap), re-serialized and rewritten on every move.
    // MAX_PERSISTED_HISTORY intentionally stays far below MAX_HISTORY_DEPTH
    // so the persisted file size stays bounded regardless of session length,
    // while in-memory undo/redo during play still keeps the full depth.
    const entries = Array.from({ length: MAX_HISTORY_DEPTH }, (_, i) => ({ seq: i }));
    const result = boundHistoryForPersistence(entries, MAX_PERSISTED_HISTORY);
    expect(result).toHaveLength(MAX_PERSISTED_HISTORY);
    expect(result[result.length - 1]).toEqual({ seq: MAX_HISTORY_DEPTH - 1 });
  });

  it("handles an empty array", () => {
    expect(boundHistoryForPersistence([], MAX_PERSISTED_HISTORY)).toEqual([]);
  });

  it("capping to MAX_PERSISTED_HISTORY entries reduces serialized size versus an unbounded 700-entry history", () => {
    // Simulate realistic history entries: a game has 104 cards total (8 suits * 13),
    // split across 10 columns. Use short card IDs matching the engine convention.
    const makeEntry = (seq) => ({
      seq,
      columns: Array.from({ length: 10 }, (_, col) => ({
        cards: Array.from({ length: Math.floor(104 / 10) }, (_, pos) => ({
          id: `c${col * 11 + pos + 1}`,
          rank: (pos % 13) + 1,
          suit: pos % 4,
          faceUp: pos > 4
        }))
      }))
    });

    const longHistory = Array.from({ length: 700 }, (_, i) => makeEntry(i));
    const capped = boundHistoryForPersistence(longHistory, MAX_PERSISTED_HISTORY);

    expect(capped).toHaveLength(MAX_PERSISTED_HISTORY);

    // The capped serialization should be exactly MAX_PERSISTED_HISTORY/700 of the full size
    const fullSerialized = JSON.stringify(longHistory);
    const cappedSerialized = JSON.stringify(capped);
    const cappedSizeKB = Buffer.byteLength(cappedSerialized, "utf-8") / 1024;
    const fullSizeKB = Buffer.byteLength(fullSerialized, "utf-8") / 1024;

    // Capped must be strictly smaller than the full history
    expect(cappedSizeKB).toBeLessThan(fullSizeKB);
    // And must be at most MAX_PERSISTED_HISTORY/700 of the full (proportional)
    expect(cappedSizeKB).toBeLessThanOrEqual(fullSizeKB * MAX_PERSISTED_HISTORY / 700 + 1);
  });

  it("keeps a simulated 200-move save under a fixed size budget (#62)", () => {
    // Mirrors the real-world measurement from issue #62: a save with 200
    // moves played was 800KB, 98.6% of which was historyPast. Simulate a
    // full snapshot (state + bounded historyPast/historyFuture) the way
    // buildSnapshot() does, and assert the persisted JSON stays well under
    // the old unbounded size.
    const makeStateLikeEntry = (seq) => ({
      seq,
      columns: Array.from({ length: 10 }, (_, col) => ({
        down: Array.from({ length: 3 }, (_, pos) => ({
          id: `c${col}-${seq}-d${pos}`,
          rank: (pos % 13) + 1,
          suit: ["S", "H", "C", "D"][pos % 4]
        })),
        up: Array.from({ length: 3 }, (_, pos) => ({
          id: `c${col}-${seq}-u${pos}`,
          rank: (pos % 13) + 1,
          suit: ["S", "H", "C", "D"][pos % 4]
        }))
      })),
      score: seq,
      moves: seq,
      commandLog: [{ sequence: seq, beforeHash: `h${seq}a`, afterHash: `h${seq}b` }]
    });

    const moveCount = 200;
    const historyPast = Array.from({ length: moveCount }, (_, i) => makeStateLikeEntry(i));
    const snapshot = {
      state: makeStateLikeEntry(moveCount),
      historyPast: boundHistoryForPersistence(historyPast, MAX_PERSISTED_HISTORY),
      historyFuture: []
    };

    const serialized = JSON.stringify(snapshot);
    const sizeKB = Buffer.byteLength(serialized, "utf-8") / 1024;

    // Fixed budget: comfortably above a 50-entry history of these synthetic
    // snapshots, but far below what 200 unbounded entries would produce.
    expect(sizeKB).toBeLessThan(200);
  });
});
