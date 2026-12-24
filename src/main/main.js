const path = require("node:path");
const fs = require("node:fs");
const { setTimeout, clearTimeout } = require("node:timers");
const { app, BrowserWindow, screen, ipcMain } = require("electron");
const { IPC_CHANNELS } = require('../shared/ipc-contracts');
const { registerIpcHandlers, startSeedPoolWarmup } = require("./ipc");
const { makeStorePaths, readJsonOrDefault, atomicWriteJson, hasPendingWrites, drainPendingWrites, removeStaleTempFiles } = require("./persistence");
const { normalizePreferences, createDefaultPreferences } = require("../shared/preferences-schema");
const { resolveWindowBounds } = require("./window-bounds");

const DEBUG_LOGS = process.env.SPIDER_DEBUG === '1';

function debugLog(...args) {
  if (DEBUG_LOGS) {
    console.log(...args);
  }
}

if (process.env.SPIDER_USER_DATA_DIR) {
  app.setPath("userData", process.env.SPIDER_USER_DATA_DIR);
}

process.on('uncaughtException', (err) => {
  try { console.error('Main uncaughtException:', err && err.stack ? err.stack : err); } catch (_e) { void _e; }
});
process.on('unhandledRejection', (reason) => {
  try { console.error('Main unhandledRejection:', reason); } catch (_e) { void _e; }
});

debugLog('Main process starting. __dirname=', __dirname);

let mainWindow = null;
let windowStatePath = null;
let pendingWindowStateWrite = null;
let extraWindowState = {};
const WINDOW_STATE_WRITE_DEBOUNCE_MS = 250;
const QUIT_DRAIN_TIMEOUT_MS = 2000;
let quitDrained = false;

function collectWindowState() {
  try {
    if (!mainWindow) return null;
    // The un-maximized size, so restoring down after a relaunch still works.
    const bounds = mainWindow.getNormalBounds();
    return Object.assign({
      version: 1,
      bounds,
      isMaximized: mainWindow.isMaximized(),
      isFullScreen: mainWindow.isFullScreen()
    }, extraWindowState || {});
  } catch {
    return null;
  }
}

function scheduleWindowStateSave() {
  try {
    if (!windowStatePath) return;
    if (pendingWindowStateWrite) clearTimeout(pendingWindowStateWrite);
    pendingWindowStateWrite = setTimeout(async () => {
      pendingWindowStateWrite = null;
      try {
        const st = collectWindowState();
        if (st) await atomicWriteJson(windowStatePath, st);
      } catch (err) { console.warn('Failed to write window state:', err); }
    }, WINDOW_STATE_WRITE_DEBOUNCE_MS);
  } catch (_e) { void _e; }
}

function createWindow(startFullScreen = false, lastWindowState = null, storePaths = null) {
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
  let winX = undefined;
  let winY = undefined;
  let restoredSize = false;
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

  // Restore last bounds when available
  try {
    if (lastWindowState && lastWindowState.bounds) {
      const b = lastWindowState.bounds;
      if (b && typeof b.width === 'number' && typeof b.height === 'number') {
        winWidth = b.width;
        winHeight = b.height;
        restoredSize = true;
      }
      if (b && typeof b.x === 'number' && typeof b.y === 'number') {
        // The monitor these bounds were saved on may no longer be
        // connected; validate against the current display layout before
        // trusting the restored position.
        const displays = screen.getAllDisplays();
        const primaryWorkArea = screen.getPrimaryDisplay().workArea;
        const resolved = resolveWindowBounds(
          { x: b.x, y: b.y, width: winWidth, height: winHeight },
          displays,
          primaryWorkArea
        );
        winWidth = resolved.width;
        winHeight = resolved.height;
        winX = resolved.x;
        winY = resolved.y;
      }
    }
  } catch (_e) { void _e; }

  const minWidth = Math.min(1024, winWidth);
  const minHeight = Math.min(720, winHeight);

  const windowOptions = {
    width: winWidth,
    height: winHeight,
    minWidth: minWidth,
    minHeight: minHeight,
    // Saved bounds include the window frame. Treating them as a content size
    // would add the frame again, growing the window on every launch.
    useContentSize: !restoredSize,
    backgroundColor: "#133229",
    icon: path.join(__dirname, "../../assets/icon.png"),
    autoHideMenuBar: true,
    fullscreen: Boolean(startFullScreen),
    x: winX,
    y: winY,
    webPreferences: {
      preload: path.join(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  };

  mainWindow = new BrowserWindow(windowOptions);
  // Before loading the page, so it is laid out once at the maximized size.
  if (!startFullScreen && lastWindowState && lastWindowState.isMaximized) {
    mainWindow.maximize();
  }
  const indexPath = path.join(__dirname, "../renderer/index.html");
  try {
    debugLog('Loading renderer file:', indexPath, 'exists=', fs.existsSync(indexPath));
    // Prefer waiting for 'ready-to-show' so we can control visibility and focus.
    mainWindow.once('ready-to-show', () => {
      try {
        mainWindow.show();
        mainWindow.focus();
        // Only center the window when no explicit restored coordinates
        // were provided. Respect persisted x/y when available.
        if (!mainWindow.isMaximized() && (typeof winX !== 'number' || typeof winY !== 'number')) {
          mainWindow.center();
        }
        debugLog('Main window ready-to-show and shown.');
      } catch (_e) { void _e; }
    });

    mainWindow.webContents.once('did-finish-load', () => {
      try { debugLog('Renderer finished load, url=', mainWindow.webContents.getURL()); } catch (_e) { void _e; }
      try {
        // Only open DevTools when explicitly requested via env var.
        // This prevents the devtools from popping up automatically.
        const openDev = process.env.SPIDER_OPEN_DEVTOOLS === '1';
        if (openDev) {
          try { mainWindow.webContents.openDevTools({ mode: 'detach' }); } catch (_e) { void _e; }
          debugLog('DevTools opened automatically for debugging.');
        }
      } catch (_e) { void _e; }
      // Kick off the seed-pool warm-up (background beam-search fills) only
      // once the renderer has finished loading, so it doesn't compete with
      // window creation and first paint.
      try {
        if (storePaths) startSeedPoolWarmup(storePaths);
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

    if (DEBUG_LOGS) {
      try {
        mainWindow.webContents.on('console-message', (event, level, message, line, sourceId) => {
          try { debugLog(`[Renderer console:${level}] ${message} (${sourceId}:${line})`); } catch (_e) { void _e; }
        });
      } catch (_e) { void _e; }
    }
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

  // Persist window state on common events (debounced)
  try {
    ['resize','move','maximize','unmaximize','enter-full-screen','leave-full-screen'].forEach((ev) => {
      try { mainWindow.on(ev, scheduleWindowStateSave); } catch (_e) { void _e; }
    });
    // Initial save once ready to show
    mainWindow.once('ready-to-show', () => scheduleWindowStateSave());
  } catch (_e) { void _e; }

  mainWindow.on('closed', () => {
    try { mainWindow = null; } catch (_e) { void _e; }
  });
}

// IPC handlers for window state (queried/controlled by renderer via preload)
ipcMain.handle(IPC_CHANNELS.GET_WINDOW_STATE, async () => {
  try {
    const st = collectWindowState();
    if (!st) return { isMaximized: false, isFullScreen: false, isMinimized: false };
    return Object.assign({ isMinimized: mainWindow ? mainWindow.isMinimized() : false }, st);
  } catch (err) {
    console.error('[ipc] GET_WINDOW_STATE failed:', err);
    return { isMaximized: false, isFullScreen: false, isMinimized: false };
  }
});

ipcMain.handle(IPC_CHANNELS.SET_WINDOW_STATE, async (_event, payload) => {
  try {
    debugLog('[main] SET_WINDOW_STATE payload:', payload);
    if (!mainWindow) return { ok: false, error: 'no-window' };
    const state = payload && payload.state ? String(payload.state) : '';
    if (state === 'maximize') {
      if (!mainWindow.isMaximized()) mainWindow.maximize();
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
    } else if (state === 'restore' || state === 'windowed' || state === 'unmaximize') {
      if (mainWindow.isFullScreen()) mainWindow.setFullScreen(false);
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
    } else if (state === 'fullscreen') {
      if (!mainWindow.isFullScreen()) mainWindow.setFullScreen(true);
    } else if (state === 'toggle-fullscreen') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
    // Merge any extra window-state keys passed by the renderer (e.g. lastGameCompleted)
    try {
      if (payload && typeof payload === 'object') {
        const extras = Object.assign({}, payload);
        delete extras.state;
        let hasExtra = false;
        for (const k of Object.keys(extras)) {
          if (typeof extras[k] !== 'undefined') {
            extraWindowState[k] = extras[k];
            hasExtra = true;
          }
        }
            if (hasExtra) {
              // Persist updated window state (debounced)
              scheduleWindowStateSave();
              // If an important marker like lastGameCompleted was set, write
              // the window-state file immediately to avoid losing it when the
              // app is closed quickly after the win.
              try {
                if (windowStatePath) {
                  const st = collectWindowState();
                  if (st) await atomicWriteJson(windowStatePath, st);
                }
              } catch (writeErr) {
                console.warn('Immediate window-state write failed:', writeErr);
              }
            }
      }
    } catch (e) { void e; }
    // Persist the changed state
    scheduleWindowStateSave();
    return { ok: true };
  } catch (err) {
    console.error('[ipc] SET_WINDOW_STATE failed:', err);
    return { ok: false, error: err && err.message };
  }
});

app.whenReady().then(async () => {
  const userDataStoreDir = path.join(app.getPath("userData"), "savedata");
  const storePaths = makeStorePaths(userDataStoreDir);
  windowStatePath = path.join(userDataStoreDir, 'window-state.json');
  registerIpcHandlers({ storePaths });
  void removeStaleTempFiles([...Object.values(storePaths), windowStatePath]);
  // Load preferences and honor startFullScreen when creating the window.
  let prefs = null;
  try {
    const raw = await readJsonOrDefault(storePaths.preferences, null);
    prefs = raw ? normalizePreferences(raw) : createDefaultPreferences();
  } catch {
    prefs = createDefaultPreferences();
  }
  // Load last window state (if any) and prefer restoring fullscreen if recorded
  let lastWindowState = null;
  try {
    lastWindowState = await readJsonOrDefault(windowStatePath, null);
  } catch (e) { void e; }
  // If the persisted window-state file contained extra keys (for example
  // `lastGameCompleted` written by the renderer), load them into
  // `extraWindowState` so `getWindowState()` will return them on startup.
  try {
    if (lastWindowState && typeof lastWindowState === 'object') {
      const copy = Object.assign({}, lastWindowState);
      // Remove known window-state fields so extras don't collide
      delete copy.version;
      delete copy.bounds;
      delete copy.isMaximized;
      delete copy.isFullScreen;
      extraWindowState = copy;
    }
  } catch (_e) { void _e; }
  const startFull = Boolean((lastWindowState && lastWindowState.isFullScreen) || (prefs && prefs.ui && prefs.ui.startFullScreen));
  createWindow(startFull, lastWindowState, storePaths);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Let the final save reach disk before the process exits. This must be
// will-quit: before-quit fires before the renderer has sent that save.
app.on("will-quit", (event) => {
  // Only intervene when a write is pending. With nothing to wait for, the
  // app.quit() below would run before this event has returned; Electron ignores
  // it at that point and the process would stay running with no window.
  if (quitDrained || !hasPendingWrites()) return;
  event.preventDefault();
  drainPendingWrites(QUIT_DRAIN_TIMEOUT_MS).finally(() => {
    quitDrained = true;
    app.quit();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
