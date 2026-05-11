const path = require("node:path");
const fs = require("node:fs");
const { app, BrowserWindow, screen } = require("electron");
const { registerIpcHandlers } = require("./ipc");
const { makeStorePaths, readJsonOrDefault } = require("./persistence");
const { normalizePreferences, createDefaultPreferences } = require("../shared/preferences-schema");

if (process.env.SPIDER_USER_DATA_DIR) {
  app.setPath("userData", process.env.SPIDER_USER_DATA_DIR);
}

process.on('uncaughtException', (err) => {
  try { console.error('Main uncaughtException:', err && err.stack ? err.stack : err); } catch (_e) { void _e; }
});
process.on('unhandledRejection', (reason) => {
  try { console.error('Main unhandledRejection:', reason); } catch (_e) { void _e; }
});

console.log('Main process starting. __dirname=', __dirname);

let mainWindow = null;

function createWindow(startFullScreen = false) {
  if (mainWindow) {
    try { mainWindow.show(); } catch (_e) { void _e; }
    return;
  }

  // Compute a sensible window size based on the primary display's work area
  // so the window doesn't extend off-screen on smaller displays or when
  // the taskbar reduces available space. Use `useContentSize` so width/height
  // refer to the web page area (not the window chrome).
  let winWidth = 1366;
  let winHeight = 900;
  try {
    const disp = screen.getPrimaryDisplay();
    const work = (disp && disp.workAreaSize) ? disp.workAreaSize : (disp && disp.size) ? disp.size : null;
    if (work) {
      const maxW = Math.max(600, Math.floor(work.width * 0.95));
      const maxH = Math.max(480, Math.floor(work.height * 0.95));
      winWidth = Math.min(winWidth, maxW);
      winHeight = Math.min(winHeight, maxH);
    }
  } catch (_e) { void _e; }

  const minWidth = Math.min(1024, winWidth);
  const minHeight = Math.min(720, winHeight);

  mainWindow = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    minWidth: minWidth,
    minHeight: minHeight,
    useContentSize: true,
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
  const indexPath = path.join(__dirname, "../renderer/index.html");
  try {
    console.log('Loading renderer file:', indexPath, 'exists=', fs.existsSync(indexPath));
    // Prefer waiting for 'ready-to-show' so we can control visibility and focus.
    mainWindow.once('ready-to-show', () => {
      try {
        mainWindow.show();
        mainWindow.focus();
        mainWindow.center();
        console.log('Main window ready-to-show and shown.');
      } catch (_e) { void _e; }
    });

    mainWindow.webContents.once('did-finish-load', () => {
      try { console.log('Renderer finished load, url=', mainWindow.webContents.getURL()); } catch (_e) { void _e; }
      try {
        // Only open DevTools when explicitly requested via env var.
        // This prevents the devtools from popping up automatically.
        const openDev = process.env.SPIDER_OPEN_DEVTOOLS === '1';
        if (openDev) {
          try { mainWindow.webContents.openDevTools({ mode: 'detach' }); } catch (_e) { void _e; }
          console.log('DevTools opened automatically for debugging.');
        }
      } catch (_e) { void _e; }
    });

    mainWindow.loadFile(indexPath);

    // Allow toggling DevTools with Ctrl+Shift+I (user-requested shortcut),
    // without opening them automatically on startup.
    try {
      mainWindow.webContents.on('before-input-event', (event, input) => {
        try {
          const key = (input.key || '').toLowerCase();
          if (key === 'i' && input.control && input.shift) {
            try {
              if (mainWindow.webContents.isDevToolsOpened()) {
                mainWindow.webContents.closeDevTools();
              } else {
                mainWindow.webContents.openDevTools({ mode: 'detach' });
              }
            } catch (_e) { void _e; }
            event.preventDefault();
          }
        } catch (_e) { void _e; }
      });
    } catch (_e) { void _e; }

    // Forward renderer console messages to main process logs for easier debugging
    try {
      mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
        try { console.log(`[Renderer console:${level}] ${message} (${sourceId}:${line})`); } catch (_e) { void _e; }
      });
    } catch (_e) { void _e; }
  } catch (err) {
    console.error('Error loading renderer file:', err && err.stack ? err.stack : err);
  }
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
