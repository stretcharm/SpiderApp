// Tests for the persisted-history bounding helper introduced in fix #31.
// boundHistoryForPersistence is a pure function extracted from buildSnapshot();
// it is duplicated here because app.ts is an IIFE bundle not importable in Node.
function boundHistoryForPersistence(entries, max) {
  return entries.slice(-max);
}

const MAX_PERSISTED_HISTORY = 50;

describe("boundHistoryForPersistence", () => {
  it("returns all entries when count is within the limit", () => {
    const entries = Array.from({ length: 10 }, (_, i) => ({ seq: i }));
    const result = boundHistoryForPersistence(entries, MAX_PERSISTED_HISTORY);
    expect(result).toHaveLength(10);
    expect(result).toEqual(entries);
  });

  it("caps to the most recent MAX_PERSISTED_HISTORY entries", () => {
    const entries = Array.from({ length: 200 }, (_, i) => ({ seq: i }));
    const result = boundHistoryForPersistence(entries, MAX_PERSISTED_HISTORY);
    expect(result).toHaveLength(MAX_PERSISTED_HISTORY);
    // Should keep the most recent (tail) entries
    expect(result[0]).toEqual({ seq: 150 });
    expect(result[MAX_PERSISTED_HISTORY - 1]).toEqual({ seq: 199 });
  });

  it("handles an empty array", () => {
    expect(boundHistoryForPersistence([], MAX_PERSISTED_HISTORY)).toEqual([]);
  });

  it("capping to 50 entries reduces serialized size versus an unbounded 200-entry history", () => {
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

    const longHistory = Array.from({ length: 200 }, (_, i) => makeEntry(i));
    const capped = boundHistoryForPersistence(longHistory, MAX_PERSISTED_HISTORY);

    expect(capped).toHaveLength(MAX_PERSISTED_HISTORY);

    // The capped serialization should be exactly MAX_PERSISTED_HISTORY/200 of the full size
    const fullSerialized = JSON.stringify(longHistory);
    const cappedSerialized = JSON.stringify(capped);
    const cappedSizeKB = Buffer.byteLength(cappedSerialized, "utf-8") / 1024;
    const fullSizeKB = Buffer.byteLength(fullSerialized, "utf-8") / 1024;

    // Capped must be strictly smaller than the full history
    expect(cappedSizeKB).toBeLessThan(fullSizeKB);
    // And must be at most MAX_PERSISTED_HISTORY/200 of the full (proportional)
    expect(cappedSizeKB).toBeLessThanOrEqual(fullSizeKB * MAX_PERSISTED_HISTORY / 200 + 1);
  });
});
