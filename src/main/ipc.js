const { ipcMain } = require("electron");
const { IPC_CHANNELS } = require("../shared/ipc-contracts");
const { atomicWriteJson, readJsonOrDefault } = require("./persistence");

function registerIpcHandlers({ storePaths }) {
  ipcMain.handle(IPC_CHANNELS.SAVE_GAME, async (_event, payload) => {
    atomicWriteJson(storePaths.game, payload);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_GAME, async () => {
    return readJsonOrDefault(storePaths.game, null);
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_STATS, async (_event, payload) => {
    atomicWriteJson(storePaths.stats, payload);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_STATS, async () => {
    return readJsonOrDefault(storePaths.stats, null);
  });

  ipcMain.handle(IPC_CHANNELS.SAVE_ACHIEVEMENTS, async (_event, payload) => {
    atomicWriteJson(storePaths.achievements, payload);
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.LOAD_ACHIEVEMENTS, async () => {
    return readJsonOrDefault(storePaths.achievements, null);
  });
}

module.exports = {
  registerIpcHandlers
};
