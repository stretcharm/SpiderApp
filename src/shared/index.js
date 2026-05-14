// CommonJS runtime wrapper for the TypeScript `src/shared/index.ts`.
// Keeps `require('../shared')` working during the incremental migration.

const ipc = require('./ipc-contracts');
const prefs = require('./preferences-schema');
const progression = require('./progression');
const interaction = require('./interaction');

module.exports = {
  IPC_CHANNELS: ipc.IPC_CHANNELS,
  IPC_ASYNC: ipc.IPC_ASYNC,
  IPC_INTERNAL: ipc.IPC_INTERNAL,

  createDefaultPreferences: prefs.createDefaultPreferences,
  normalizePreferences: prefs.normalizePreferences,
  PREFERENCES_ALLOWED: prefs.ALLOWED,

  createDefaultProgression: progression.createDefaultProgression,
  recordGameResult: progression.recordGameResult,

  classifyPointerAction: interaction.classifyPointerAction,
  resolveCycledMove: interaction.resolveCycledMove,
  resolveCycledHint: interaction.resolveCycledHint,
  keyboardActionFromEvent: interaction.keyboardActionFromEvent
};
