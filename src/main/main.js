const path = require("node:path");
const { app, BrowserWindow } = require("electron");
const { registerIpcHandlers } = require("./ipc");
const { makeStorePaths } = require("./persistence");

if (process.env.SPIDER_USER_DATA_DIR) {
  app.setPath("userData", process.env.SPIDER_USER_DATA_DIR);
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1366,
    height: 900,
    minWidth: 1024,
    minHeight: 720,
    backgroundColor: "#133229",
    icon: path.join(__dirname, "../../assets/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
}

app.whenReady().then(() => {
  const userDataStoreDir = path.join(app.getPath("userData"), "savedata");
  registerIpcHandlers({ storePaths: makeStorePaths(userDataStoreDir) });
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
