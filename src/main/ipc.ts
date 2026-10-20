import { ipcMain, app } from 'electron';
import { IPC_CHANNELS, IPC_ASYNC, IPC_INTERNAL } from '../shared/ipc-contracts';
import { atomicWriteJson, atomicWriteText, readJsonOrDefault } from './persistence';
import { createDefaultPreferences, normalizePreferences } from '../shared/preferences-schema';
import * as winnabilityService from './winnability-service';
import * as seedPool from './seed-pool';

type StorePaths = {
  game: string;
  stats: string;
  achievements: string;
  preferences: string;
  seedPool: string;
};

export function registerIpcHandlers({ storePaths }: { storePaths: StorePaths }) {
  // The renderer serializes the snapshot itself and sends the JSON text: a
  // string crosses contextBridge/IPC as a primitive, whereas the object graph
  // (>1 MB once undo history builds up) was structured-cloned twice on the
  // renderer's main thread for every move.
  ipcMain.handle(IPC_CHANNELS.SAVE_GAME, async (_event, payload: string) => {
    try {
      await atomicWriteText(storePaths.game, payload);
      return { ok: true };
    } catch (err: any) {
      console.error('[ipc] SAVE_GAME failed:', err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_GAME, async () => {
    try {
      return await readJsonOrDefault(storePaths.game, null);
    } catch (err) {
      console.error('[ipc] LOAD_GAME failed:', err);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_STATS, async (_event, payload: any) => {
    try {
      await atomicWriteJson(storePaths.stats, payload);
      return { ok: true };
    } catch (err: any) {
      console.error('[ipc] SAVE_STATS failed:', err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_STATS, async () => {
    try {
      return await readJsonOrDefault(storePaths.stats, null);
    } catch (err) {
      console.error('[ipc] LOAD_STATS failed:', err);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_ACHIEVEMENTS, async (_event, payload: any) => {
    try {
      await atomicWriteJson(storePaths.achievements, payload);
      return { ok: true };
    } catch (err: any) {
      console.error('[ipc] SAVE_ACHIEVEMENTS failed:', err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_ACHIEVEMENTS, async () => {
    try {
      return await readJsonOrDefault(storePaths.achievements, null);
    } catch (err) {
      console.error('[ipc] LOAD_ACHIEVEMENTS failed:', err);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_PREFERENCES, async (_event, payload: any) => {
    try {
      const normalized = normalizePreferences(payload);
      await atomicWriteJson(storePaths.preferences, normalized);
      return { ok: true, prefs: normalized };
    } catch (err: any) {
      console.error('[ipc] SAVE_PREFERENCES failed:', err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_PREFERENCES, async () => {
    try {
      const stored = await readJsonOrDefault(storePaths.preferences, null);
      return stored ? normalizePreferences(stored) : createDefaultPreferences();
    } catch (err) {
      console.error('[ipc] LOAD_PREFERENCES failed:', err);
      return createDefaultPreferences();
    }
  });

  ipcMain.handle(IPC_CHANNELS.GET_APP_VERSION, async () => {
    try {
      return { ok: true, version: app.getVersion() };
    } catch (err: any) {
      console.error('[ipc] GET_APP_VERSION failed:', err);
      return { ok: false, error: err && err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.GET_IS_PACKAGED, async () => {
    try {
      return { ok: true, isPackaged: Boolean(app.isPackaged) };
    } catch (err: any) {
      console.error('[ipc] GET_IS_PACKAGED failed:', err);
      return { ok: false, error: err && err.message };
    }
  });

  ipcMain.handle(IPC_ASYNC.ANALYZE_WINNABILITY_ASYNC, async (_event, { mode, seed }: { mode: number; seed?: string }) => {
    try {
      return await winnabilityService.analyze(mode, String(seed));
    } catch (err: any) {
      console.error('[ipc] ANALYZE_WINNABILITY_ASYNC worker error:', err);
      return null;
    }
  });

  ipcMain.handle(IPC_ASYNC.FIND_WINNABLE_SEED_ASYNC, async (_event, { mode, maxAttempts }: { mode: number; maxAttempts?: number }) => {
    try {
      return await seedPool.withRefillsPaused(() => winnabilityService.find(mode, maxAttempts));
    } catch (err: any) {
      console.error('[ipc] FIND_WINNABLE_SEED_ASYNC worker error:', err);
      return null;
    }
  });

  ipcMain.handle(IPC_ASYNC.GET_NEXT_SEED_ASYNC, async (_event, { mode, preferWinnable }: { mode: number; preferWinnable?: boolean }) => {
    try {
      return seedPool.takeSeed(mode, Boolean(preferWinnable));
    } catch (err: any) {
      console.error('[ipc] GET_NEXT_SEED_ASYNC failed:', err);
      return null;
    }
  });

  ipcMain.handle(IPC_INTERNAL.EXIT_APP, async () => {
    try {
      app.quit();
      return { ok: true };
    } catch (err: any) {
      console.error('[ipc] EXIT_APP failed:', err);
      return { ok: false, error: err && err.message };
    }
  });
}

// Kicks off seed-pool warm-up (background beam-search fills). Callers should
// invoke this after the window has finished loading, not during startup,
// so the ~800ms-per-seed analyses don't compete with first paint.
export function startSeedPoolWarmup(storePaths: StorePaths) {
  void seedPool.init(storePaths.seedPool);
}

export default {
  registerIpcHandlers,
  startSeedPoolWarmup
};
