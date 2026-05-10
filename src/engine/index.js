/** @typedef {import('./types').GameState} GameState */

const { createInitialState } = require("./state");
const { applyCommand } = require("./commands");
const { stateHash } = require("./hash");
const { enumerateLegalMoves, legalStockDeal } = require("./rules");
const { getRankedMoves, getRankedHints, getBestHint } = require("./hint");
const { analyzeWinnability, findWinnableSeed } = require("./winnability");

module.exports = {
  createInitialState,
  applyCommand,
  stateHash,
  enumerateLegalMoves,
  legalStockDeal,
  getRankedMoves,
  getRankedHints,
  getBestHint,
  analyzeWinnability,
  findWinnableSeed
};
