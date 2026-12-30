// Browser counterpart of src/preload/preload.ts: installs the same window.spider*
// globals, backed by localStorage and a Web Worker instead of Electron IPC.
import * as engine from '../engine';
import * as progression from '../shared/progression';
import * as interaction from '../shared/interaction';
import * as preferencesSchema from '../shared/preferences-schema';

// Replaced with the package.json version by rollup.config.web.mjs.
declare const __APP_VERSION__: string;

const KEYS = {
  game: 'spider:game-state',
  stats: 'spider:stats',
  achievements: 'spider:achievements',
  preferences: 'spider:preferences',
  windowState: 'spider:window-state'
};

function readJson(key: string): any {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

// localStorage writes finish before setItem returns, so the final save made
// while the tab is closing is not lost.
function writeText(key: string, text: string): { ok: boolean; error?: string } {
  try {
    localStorage.setItem(key, text);
    return { ok: true };
  } catch (err) {
    console.error(`[web] Saving ${key} failed:`, err);
    return { ok: false, error: String(err) };
  }
}

// Resolves to null on failure, as the Electron IPC handlers do.
function runWorker(request: Record<string, unknown>): Promise<any> {
  return new Promise((resolve) => {
    const worker = new Worker('./winnability-worker.js');
    const finish = (result: any) => {
      worker.terminate();
      resolve(result);
    };
    worker.onmessage = (event) => finish(event.data);
    worker.onerror = (event) => {
      console.error('[web] winnability worker failed:', event.message);
      finish(null);
    };
    worker.postMessage(request);
  });
}

window.spiderApi = {
  saveGame: async (payload) => writeText(KEYS.game, payload),
  loadGame: async () => readJson(KEYS.game),
  saveStats: async (payload) => writeText(KEYS.stats, JSON.stringify(payload)),
  loadStats: async () => readJson(KEYS.stats),
  saveAchievements: async (payload) => writeText(KEYS.achievements, JSON.stringify(payload)),
  loadAchievements: async () => readJson(KEYS.achievements),
  savePreferences: async (payload) => {
    const prefs = preferencesSchema.normalizePreferences(payload);
    return { ...writeText(KEYS.preferences, JSON.stringify(prefs)), prefs };
  },
  loadPreferences: async () => {
    const stored = readJson(KEYS.preferences);
    return stored ? preferencesSchema.normalizePreferences(stored) : preferencesSchema.createDefaultPreferences();
  },
  exitApp: async () => ({ ok: false }),
  getAppVersion: async () => __APP_VERSION__,
  // Hides the development-only controls.
  getIsPackaged: async () => true,
  getWindowState: async () => ({
    ...readJson(KEYS.windowState),
    // A page cannot be maximized. Reporting that it already is makes the
    // fullscreen button switch directly between windowed and fullscreen.
    isMaximized: true,
    isFullScreen: Boolean(document.fullscreenElement)
  }),
  setWindowState: async ({ state, ...extras }) => {
    if (state === 'fullscreen') await document.documentElement.requestFullscreen();
    else if (state === 'restore' && document.fullscreenElement) await document.exitFullscreen();
    // Markers such as lastGameCompleted, which the renderer reads at startup.
    if (Object.keys(extras).length === 0) return { ok: true };
    return writeText(KEYS.windowState, JSON.stringify({ ...readJson(KEYS.windowState), ...extras }));
  }
};

window.spiderEngine = {
  ...engine,
  analyzeWinnabilityAsync: (mode: number, seed: string) => runWorker({ action: 'analyze', mode, seed }),
  findWinnableSeedAsync: (mode: number, maxAttempts: number) => runWorker({ action: 'find', mode, maxAttempts }),
  // No background seed pool on the web: the renderer analyzes a seed on demand.
  getNextSeedAsync: async () => null
} as unknown as SpiderEngine;

window.spiderProgression = progression;
window.spiderInteraction = interaction;
window.spiderPreferencesSchema = preferencesSchema;

// Controls a web page cannot honour: it can't close its own tab, and browsers
// refuse fullscreen without a click.
document.getElementById('exitButton')!.style.display = 'none';
document.getElementById('settingsStartFullScreen')!.closest<HTMLElement>('.settings-row')!.style.display = 'none';
