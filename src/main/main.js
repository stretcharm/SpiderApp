const path = require("node:path");
const { app, BrowserWindow } = require("electron");
const { registerIpcHandlers } = require("./ipc");
const { makeStorePaths, readJsonOrDefault } = require("./persistence");
const { normalizePreferences, createDefaultPreferences } = require("../shared/preferences-schema");

if (process.env.SPIDER_USER_DATA_DIR) {
  app.setPath("userData", process.env.SPIDER_USER_DATA_DIR);
}

let mainWindow = null;

function createWindow(startFullScreen = false) {
  if (mainWindow) {
    try { mainWindow.show(); } catch (_e) { void _e; }
    return;
  }

  mainWindow = new BrowserWindow({
    width: 1366,
    height: 900,
    minWidth: 1024,
    minHeight: 720,
    backgroundColor: "#133229",
    icon: path.join(__dirname, "../../assets/icon.png"),
    autoHideMenuBar: true,
    fullscreen: Boolean(startFullScreen),
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  // Hide the native menu when the renderer enters fullscreen (HTML fullscreen)
  // and restore it when leaving fullscreen — this removes the Windows menu
  // while the game is in fullscreen mode.
  // Handle both HTML- and native-fullscreen events to reliably hide the menu bar
  mainWindow.webContents.on('enter-html-full-screen', () => {
    try { mainWindow.setMenuBarVisibility(false); } catch (_e) { void _e; }
  });
  mainWindow.webContents.on('leave-html-full-screen', () => {
    try { mainWindow.setMenuBarVisibility(true); } catch (_e) { void _e; }
  });
  mainWindow.on('enter-full-screen', () => {
    try { mainWindow.setMenuBarVisibility(false); } catch (_e) { void _e; }
  });
  mainWindow.on('leave-full-screen', () => {
    try { mainWindow.setMenuBarVisibility(true); } catch (_e) { void _e; }
  });

  mainWindow.on('closed', () => {
    try { mainWindow = null; } catch (_e) { void _e; }
  });
}

app.whenReady().then(async () => {
  const userDataStoreDir = path.join(app.getPath("userData"), "savedata");
  const storePaths = makeStorePaths(userDataStoreDir);
  registerIpcHandlers({ storePaths });
  // Load preferences and honor startFullScreen when creating the window.
  let prefs = null;
  try {
    const raw = await readJsonOrDefault(storePaths.preferences, null);
    prefs = raw ? normalizePreferences(raw) : createDefaultPreferences();
  } catch (_e) {
    void _e;
    prefs = createDefaultPreferences();
  }
  createWindow(prefs && prefs.ui && prefs.ui.startFullScreen);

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
