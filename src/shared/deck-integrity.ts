const VALID_SUITS = new Set(['S', 'H', 'C', 'D']);

// Expected suit multipliers by mode (matches engine/buildDeck logic).
const MODE_SUIT_MULTIPLIERS: Record<number, Record<string, number>> = {
  1: { S: 8, H: 0, C: 0, D: 0 },
  2: { S: 4, H: 4, C: 0, D: 0 },
  4: { S: 2, H: 2, C: 2, D: 2 }
};
const RUN_LENGTH = 13;

export function validateCard(card: any): boolean {
  if (!card || typeof card !== 'object') return false;
  if (typeof card.id !== 'string' && typeof card.id !== 'number') return false;
  if (!VALID_SUITS.has(card.suit)) return false;
  if (!Number.isInteger(card.rank) || card.rank < 1 || card.rank > 13) return false;
  return true;
}

/**
 * True when a saved state accounts for its mode's full deck exactly once: no
 * duplicate card ids, and every suit/rank appearing as often as the mode
 * deals it.
 *
 * The engine keeps only the Ace of each completed run in `completedRunCards`
 * (the other 12 cards are discarded), so each entry stands for a whole
 * 13-card run of its suit, and there must be one entry per completed run.
 * Expects `columns` and `stockDeals` to have already passed a shape check.
 */
export function hasCompleteDeck(s: any): boolean {
  const mult = MODE_SUIT_MULTIPLIERS[s.mode];
  if (!mult) return false;
  const runCards = Array.isArray(s.completedRunCards) ? s.completedRunCards : [];
  if (runCards.length !== s.completedRuns) return false;

  const seen = new Set<string>();
  // Keyed "<suit><rank>"; each mode deals every rank of a suit mult[suit] times.
  const counts = new Map<string, number>();
  const bump = (suit: string, rank: number) => {
    const key = `${suit}${rank}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  };

  const countCard = (card: any, isCompletedRun: boolean): boolean => {
    if (!validateCard(card)) return false;
    const id = String(card.id);
    if (seen.has(id)) return false;
    seen.add(id);
    if (!mult[card.suit]) return false;
    if (isCompletedRun) {
      for (let rank = 1; rank <= RUN_LENGTH; rank += 1) bump(card.suit, rank);
    } else {
      bump(card.suit, card.rank);
    }
    return true;
  };

  for (const col of s.columns) {
    for (const c of col.down) if (!countCard(c, false)) return false;
    for (const c of col.up) if (!countCard(c, false)) return false;
  }
  for (const deal of s.stockDeals) {
    for (const c of deal) if (!countCard(c, false)) return false;
  }
  for (const c of runCards) {
    if (!c || c.rank !== 1 || !countCard(c, true)) return false;
  }

  // Every key is a suit the mode deals (checked above), so matching each
  // expected count also rules out extras and pins the total at 104.
  for (const suit of Object.keys(mult)) {
    for (let rank = 1; rank <= RUN_LENGTH; rank += 1) {
      if ((counts.get(`${suit}${rank}`) || 0) !== mult[suit]) return false;
    }
  }
  return true;
}
