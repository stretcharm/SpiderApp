import { ipcMain, app } from 'electron';
import path from 'path';
import { Worker } from 'worker_threads';
import { IPC_CHANNELS, IPC_ASYNC, IPC_INTERNAL } from '../shared/ipc-contracts';
import { atomicWriteJson, readJsonOrDefault } from './persistence';
import { createDefaultPreferences, normalizePreferences } from '../shared/preferences-schema';

type StorePaths = {
  game: string;
  stats: string;
  achievements: string;
  preferences: string;
};

export function registerIpcHandlers({ storePaths }: { storePaths: StorePaths }) {
  ipcMain.handle(IPC_CHANNELS.SAVE_GAME, async (_event, payload: any) => {
    try {
      await atomicWriteJson(storePaths.game, payload);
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
      const pkgPath = path.join(__dirname, '..', '..', 'package.json');
      // Use require to benefit from Node's JSON loader
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const pkg = require(pkgPath);
      return { ok: true, version: pkg && pkg.version ? String(pkg.version) : null };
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
    const workerPath = path.join(__dirname, 'winnability-worker.js');
    return new Promise((resolve) => {
      const worker = new Worker(workerPath, { workerData: { action: 'analyze', mode, seed } });
      const onMessage = (msg: any) => {
        if (msg && msg.ok) {
          resolve(msg.analysis);
        } else {
          console.error('[ipc] ANALYZE_WINNABILITY_ASYNC worker error:', msg && msg.error);
          resolve(null);
        }
        cleanup();
      };
      const onError = (err: any) => {
        console.error('[ipc] ANALYZE_WINNABILITY_ASYNC worker error:', err);
        resolve(null);
        cleanup();
      };
      const onExit = (code: number) => {
        if (code !== 0) console.warn('[ipc] ANALYZE_WINNABILITY_ASYNC worker exited', code);
      };
      function cleanup() {
        worker.removeListener('message', onMessage);
        worker.removeListener('error', onError);
        worker.removeListener('exit', onExit);
      }
      worker.on('message', onMessage);
      worker.on('error', onError);
      worker.on('exit', onExit);
    });
  });

  ipcMain.handle(IPC_ASYNC.FIND_WINNABLE_SEED_ASYNC, async (_event, { mode, maxAttempts }: { mode: number; maxAttempts?: number }) => {
    const workerPath = path.join(__dirname, 'winnability-worker.js');
    return new Promise((resolve) => {
      const worker = new Worker(workerPath, { workerData: { action: 'find', mode, maxAttempts } });
      const onMessage = (msg: any) => {
        if (msg && msg.ok) {
          resolve(msg.result);
        } else {
          console.error('[ipc] FIND_WINNABLE_SEED_ASYNC worker error:', msg && msg.error);
          resolve(null);
        }
        cleanup();
      };
      const onError = (err: any) => {
        console.error('[ipc] FIND_WINNABLE_SEED_ASYNC worker error:', err);
        resolve(null);
        cleanup();
      };
      const onExit = (code: number) => {
        if (code !== 0) console.warn('[ipc] FIND_WINNABLE_SEED_ASYNC worker exited', code);
      };
      function cleanup() {
        worker.removeListener('message', onMessage);
        worker.removeListener('error', onError);
        worker.removeListener('exit', onExit);
      }
      worker.on('message', onMessage);
      worker.on('error', onError);
      worker.on('exit', onExit);
    });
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

export default {
  registerIpcHandlers
};
