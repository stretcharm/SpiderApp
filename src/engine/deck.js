/** @typedef {import('./types').Card} Card */

const SUITS = ["S", "H", "C", "D"];

const MODE_SUIT_MULTIPLIERS = {
  1: { S: 8, H: 0, C: 0, D: 0 },
  2: { S: 4, H: 4, C: 0, D: 0 },
  4: { S: 2, H: 2, C: 2, D: 2 }
};

/**
 * @param {number} mode
 * @returns {Card[]}
 */
function buildDeck(mode) {
  const multipliers = MODE_SUIT_MULTIPLIERS[mode];
  if (!multipliers) {
    throw new Error(`Unsupported mode: ${mode}`);
  }

  const cards = [];
  let cardId = 0;

  for (const suit of SUITS) {
    const copies = multipliers[suit] || 0;
    for (let copy = 0; copy < copies; copy += 1) {
      for (let rank = 1; rank <= 13; rank += 1) {
        cards.push({
          id: `c-${cardId}`,
          suit,
          rank
        });
        cardId += 1;
      }
    }
  }

  if (cards.length !== 104) {
    throw new Error(`Deck must contain 104 cards, got ${cards.length}`);
  }

  return cards;
}

module.exports = {
  buildDeck
};
