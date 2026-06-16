/** @typedef {import('../shared/ipc-contracts').IpcChannels} IpcChannels */
/** @typedef {import('../shared/ipc-contracts').IpcAsync} IpcAsync */
/** @typedef {import('../shared/ipc-contracts').IpcInternal} IpcInternal */

const { contextBridge, ipcRenderer } = require("electron");
const { IPC_CHANNELS, IPC_ASYNC, IPC_INTERNAL } = require("../shared/ipc-contracts");
const engine = require("../engine");
const progression = require("../shared/progression");
const interaction = require("../shared/interaction");
const preferencesSchema = require("../shared/preferences-schema");

const api = {
  saveGame: (payload) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_GAME, payload),
  loadGame: () => ipcRenderer.invoke(IPC_CHANNELS.LOAD_GAME),
  saveStats: (payload) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_STATS, payload),
  loadStats: () => ipcRenderer.invoke(IPC_CHANNELS.LOAD_STATS),
  saveAchievements: (payload) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_ACHIEVEMENTS, payload),
  loadAchievements: () => ipcRenderer.invoke(IPC_CHANNELS.LOAD_ACHIEVEMENTS),
  saveProgression: (payload) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_PROGRESSION, payload),
  savePreferences: (payload) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_PREFERENCES, payload),
  loadPreferences: () => ipcRenderer.invoke(IPC_CHANNELS.LOAD_PREFERENCES)
  ,
  exitApp: () => ipcRenderer.invoke(IPC_INTERNAL.EXIT_APP),
  // Returns the app version string from main process (reads package.json)
  getAppVersion: async () => {
    try {
      const res = await ipcRenderer.invoke(IPC_CHANNELS.GET_APP_VERSION);
      if (res && res.ok && res.version) return res.version;
      return null;
    } catch {
      return null;
    }
  }
  ,
  // Returns true if the app is packaged (built), false if running in development.
  getIsPackaged: async () => {
    try {
      const res = await ipcRenderer.invoke(IPC_CHANNELS.GET_IS_PACKAGED);
      if (res && res.ok && typeof res.isPackaged !== 'undefined') return Boolean(res.isPackaged);
      return null;
    } catch {
      return null;
    }
  },
  getWindowState: async () => {
    try {
      const res = await ipcRenderer.invoke(IPC_CHANNELS.GET_WINDOW_STATE);
      return res || { isMaximized: false, isFullScreen: false, isMinimized: false };
    } catch {
      return { isMaximized: false, isFullScreen: false, isMinimized: false };
    }
  },
  setWindowState: async (payload) => {
    try {
      return await ipcRenderer.invoke(IPC_CHANNELS.SET_WINDOW_STATE, payload);
    } catch (err) {
      const msg = err && typeof err === 'object' && 'message' in err ? err.message : String(err);
      return { ok: false, error: msg };
    }
  }
};

contextBridge.exposeInMainWorld("spiderApi", api);

contextBridge.exposeInMainWorld("spiderEngine", {
  createInitialState: engine.createInitialState,
  applyCommand: engine.applyCommand,
  enumerateLegalMoves: engine.enumerateLegalMoves,
  stateHash: engine.stateHash,
  legalStockDeal: engine.legalStockDeal,
  getRankedMoves: engine.getRankedMoves,
  getRankedHints: engine.getRankedHints,
  getBestHint: engine.getBestHint,
  analyzeWinnability: engine.analyzeWinnability,
  findWinnableSeed: engine.findWinnableSeed
  ,
  // Async variants backed by main-process worker threads
  analyzeWinnabilityAsync: (mode, seed) => ipcRenderer.invoke(IPC_ASYNC.ANALYZE_WINNABILITY_ASYNC, { mode, seed }),
  findWinnableSeedAsync: (mode, maxAttempts) => ipcRenderer.invoke(IPC_ASYNC.FIND_WINNABLE_SEED_ASYNC, { mode, maxAttempts })
});

contextBridge.exposeInMainWorld("spiderProgression", {
  createDefaultProgression: progression.createDefaultProgression,
  recordGameResult: progression.recordGameResult
});

contextBridge.exposeInMainWorld("spiderInteraction", {
  classifyPointerAction: interaction.classifyPointerAction,
  resolveCycledMove: interaction.resolveCycledMove,
  resolveCycledHint: interaction.resolveCycledHint,
  keyboardActionFromEvent: interaction.keyboardActionFromEvent
});

contextBridge.exposeInMainWorld("spiderPreferencesSchema", {
  createDefaultPreferences: preferencesSchema.createDefaultPreferences,
  normalizePreferences: preferencesSchema.normalizePreferences,
  ALLOWED: preferencesSchema.ALLOWED
});
