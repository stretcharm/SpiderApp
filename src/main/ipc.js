/** @typedef {import('../shared/ipc-contracts').IpcChannels} IpcChannels */
/** @typedef {import('../shared/ipc-contracts').IpcAsync} IpcAsync */
/** @typedef {import('../shared/ipc-contracts').IpcInternal} IpcInternal */

const { ipcMain, app } = require("electron");
const path = require('path');
const { Worker } = require('worker_threads');
const { IPC_CHANNELS, IPC_ASYNC, IPC_INTERNAL } = require("../shared/ipc-contracts");
const { atomicWriteJson, readJsonOrDefault } = require("./persistence");
const { createDefaultPreferences, normalizePreferences } = require("../shared/preferences-schema");

/**
 * @param {{ storePaths: { game: string, stats: string, achievements: string, preferences: string } }} opts
 */
function registerIpcHandlers({ storePaths }) {
  ipcMain.handle(IPC_CHANNELS.SAVE_GAME, async (_event, payload) => {
    try {
      await atomicWriteJson(storePaths.game, payload);
      return { ok: true };
    } catch (err) {
      console.error("[ipc] SAVE_GAME failed:", err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_GAME, async () => {
    try {
      return await readJsonOrDefault(storePaths.game, null);
    } catch (err) {
      console.error("[ipc] LOAD_GAME failed:", err);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_STATS, async (_event, payload) => {
    try {
      await atomicWriteJson(storePaths.stats, payload);
      return { ok: true };
    } catch (err) {
      console.error("[ipc] SAVE_STATS failed:", err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_STATS, async () => {
    try {
      return await readJsonOrDefault(storePaths.stats, null);
    } catch (err) {
      console.error("[ipc] LOAD_STATS failed:", err);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_ACHIEVEMENTS, async (_event, payload) => {
    try {
      await atomicWriteJson(storePaths.achievements, payload);
      return { ok: true };
    } catch (err) {
      console.error("[ipc] SAVE_ACHIEVEMENTS failed:", err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_ACHIEVEMENTS, async () => {
    try {
      return await readJsonOrDefault(storePaths.achievements, null);
    } catch (err) {
      console.error("[ipc] LOAD_ACHIEVEMENTS failed:", err);
      return null;
    }
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_PREFERENCES, async (_event, payload) => {
    try {
      const normalized = normalizePreferences(payload);
      await atomicWriteJson(storePaths.preferences, normalized);
      return { ok: true, prefs: normalized };
    } catch (err) {
      console.error("[ipc] SAVE_PREFERENCES failed:", err);
      return { ok: false, error: err.message };
    }
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_PREFERENCES, async () => {
    try {
      const stored = await readJsonOrDefault(storePaths.preferences, null);
      return stored ? normalizePreferences(stored) : createDefaultPreferences();
    } catch (err) {
      console.error("[ipc] LOAD_PREFERENCES failed:", err);
      return createDefaultPreferences();
    }
  });

  // Return the application version as declared in package.json
  ipcMain.handle(IPC_CHANNELS.GET_APP_VERSION, async () => {
    try {
      const pkgPath = path.join(__dirname, '..', '..', 'package.json');
      // Use require to benefit from Node's JSON loader
      const pkg = require(pkgPath);
      return { ok: true, version: pkg && pkg.version ? String(pkg.version) : null };
    } catch (err) {
      console.error('[ipc] GET_APP_VERSION failed:', err);
      return { ok: false, error: err && err.message };
    }
  });

  // Return whether the application is packaged (true for a packaged build)
  ipcMain.handle(IPC_CHANNELS.GET_IS_PACKAGED, async () => {
    try {
      return { ok: true, isPackaged: Boolean(app.isPackaged) };
    } catch (err) {
      console.error('[ipc] GET_IS_PACKAGED failed:', err);
      return { ok: false, error: err && err.message };
    }
  });

  // Offload winnability analysis to a worker thread so renderer stays responsive.
  ipcMain.handle(IPC_ASYNC.ANALYZE_WINNABILITY_ASYNC, async (_event, { mode, seed }) => {
    const workerPath = path.join(__dirname, 'winnability-worker.js');
    return new Promise((resolve) => {
      const worker = new Worker(workerPath, { workerData: { action: 'analyze', mode, seed } });
      const onMessage = (msg) => {
        if (msg && msg.ok) {
          resolve(msg.analysis);
        } else {
          console.error('[ipc] ANALYZE_WINNABILITY_ASYNC worker error:', msg && msg.error);
          resolve(null);
        }
        cleanup();
      };
      const onError = (err) => {
        console.error('[ipc] ANALYZE_WINNABILITY_ASYNC worker error:', err);
        resolve(null);
        cleanup();
      };
      const onExit = (code) => {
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

  ipcMain.handle(IPC_ASYNC.FIND_WINNABLE_SEED_ASYNC, async (_event, { mode, maxAttempts }) => {
    const workerPath = path.join(__dirname, 'winnability-worker.js');
    return new Promise((resolve) => {
      const worker = new Worker(workerPath, { workerData: { action: 'find', mode, maxAttempts } });
      const onMessage = (msg) => {
        if (msg && msg.ok) {
          resolve(msg.result);
        } else {
          console.error('[ipc] FIND_WINNABLE_SEED_ASYNC worker error:', msg && msg.error);
          resolve(null);
        }
        cleanup();
      };
      const onError = (err) => {
        console.error('[ipc] FIND_WINNABLE_SEED_ASYNC worker error:', err);
        resolve(null);
        cleanup();
      };
      const onExit = (code) => {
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
      // Best-effort: request the app to quit gracefully
      app.quit();
      return { ok: true };
    } catch (err) {
      console.error('[ipc] EXIT_APP failed:', err);
      return { ok: false, error: err && err.message };
    }
  });
}

module.exports = {
  registerIpcHandlers
};
