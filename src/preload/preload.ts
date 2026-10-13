// Preload script typed in TypeScript. Keep using CommonJS-style requires to
// minimize runtime differences while compiling to CommonJS output.
const { contextBridge, ipcRenderer } = require('electron');
const { IPC_CHANNELS, IPC_ASYNC, IPC_INTERNAL } = require('../shared/ipc-contracts');
const engine = require('../engine');
const progression = require('../shared/progression');
const interaction = require('../shared/interaction');
const preferencesSchema = require('../shared/preferences-schema');

const api = {
  // payload is the already-serialized snapshot JSON (see buildSnapshotJson
  // in the renderer) so the object graph never crosses the bridge.
  saveGame: (payload: string) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_GAME, payload),
  loadGame: () => ipcRenderer.invoke(IPC_CHANNELS.LOAD_GAME),
  saveStats: (payload: any) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_STATS, payload),
  loadStats: () => ipcRenderer.invoke(IPC_CHANNELS.LOAD_STATS),
  saveAchievements: (payload: any) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_ACHIEVEMENTS, payload),
  loadAchievements: () => ipcRenderer.invoke(IPC_CHANNELS.LOAD_ACHIEVEMENTS),
  savePreferences: (payload: any) => ipcRenderer.invoke(IPC_CHANNELS.SAVE_PREFERENCES, payload),
  loadPreferences: () => ipcRenderer.invoke(IPC_CHANNELS.LOAD_PREFERENCES),
  exitApp: () => ipcRenderer.invoke(IPC_INTERNAL.EXIT_APP),
  getAppVersion: async () => {
    try {
      const res = await ipcRenderer.invoke(IPC_CHANNELS.GET_APP_VERSION);
      if (res && res.ok && res.version) return res.version;
      return null;
    } catch {
      return null;
    }
  },
  getIsPackaged: async () => {
    try {
      const res = await ipcRenderer.invoke(IPC_CHANNELS.GET_IS_PACKAGED);
      if (res && res.ok && typeof res.isPackaged !== 'undefined') return Boolean(res.isPackaged);
      return null;
    } catch {
      return null;
    }
  }
  ,
  // Window state helpers
  getWindowState: async () => {
    try {
      const res = await ipcRenderer.invoke(IPC_CHANNELS.GET_WINDOW_STATE);
      return res || { isMaximized: false, isFullScreen: false, isMinimized: false };
    } catch {
      return { isMaximized: false, isFullScreen: false, isMinimized: false };
    }
  },
  setWindowState: async (payload: any) => {
    try {
      return await ipcRenderer.invoke(IPC_CHANNELS.SET_WINDOW_STATE, payload);
    } catch (err) {
      // `err` is `unknown` in TS catch clauses — coerce safely
      const msg = err && typeof err === 'object' && 'message' in err ? (err as any).message : String(err);
      return { ok: false, error: msg };
    }
  }
};

contextBridge.exposeInMainWorld('spiderApi', api);

contextBridge.exposeInMainWorld('spiderEngine', {
  createInitialState: engine.createInitialState,
  applyCommand: engine.applyCommand,
  enumerateLegalMoves: engine.enumerateLegalMoves,
  stateHash: engine.stateHash,
  legalStockDeal: engine.legalStockDeal,
  getRankedMoves: engine.getRankedMoves,
  getRankedHints: engine.getRankedHints,
  getBestHint: engine.getBestHint,
  analyzeWinnability: engine.analyzeWinnability,
  findWinnableSeed: engine.findWinnableSeed,
  isAutoFinishCandidate: engine.isAutoFinishCandidate,
  findAutoFinishPlan: engine.findAutoFinishPlan,
  analyzeWinnabilityAsync: (mode: any, seed: any) => ipcRenderer.invoke(IPC_ASYNC.ANALYZE_WINNABILITY_ASYNC, { mode, seed }),
  findWinnableSeedAsync: (mode: any, maxAttempts: any) => ipcRenderer.invoke(IPC_ASYNC.FIND_WINNABLE_SEED_ASYNC, { mode, maxAttempts }),
  getNextSeedAsync: (mode: any, preferWinnable: any) => ipcRenderer.invoke(IPC_ASYNC.GET_NEXT_SEED_ASYNC, { mode, preferWinnable })
});

contextBridge.exposeInMainWorld('spiderProgression', {
  createDefaultProgression: progression.createDefaultProgression,
  recordGameResult: progression.recordGameResult
});

contextBridge.exposeInMainWorld('spiderInteraction', {
  classifyPointerAction: interaction.classifyPointerAction,
  classifyGestureDirection: interaction.classifyGestureDirection,
  resolveCycledMove: interaction.resolveCycledMove,
  resolveCycledHint: interaction.resolveCycledHint,
  keyboardActionFromEvent: interaction.keyboardActionFromEvent
});

contextBridge.exposeInMainWorld('spiderPreferencesSchema', {
  createDefaultPreferences: preferencesSchema.createDefaultPreferences,
  normalizePreferences: preferencesSchema.normalizePreferences,
  ALLOWED: preferencesSchema.ALLOWED
});

export {};
