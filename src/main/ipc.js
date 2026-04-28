const { ipcMain } = require("electron");
const { IPC_CHANNELS } = require("../shared/ipc-contracts");
const { atomicWriteJson, readJsonOrDefault } = require("./persistence");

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
}

module.exports = {
  registerIpcHandlers
};
