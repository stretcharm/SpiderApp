const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, expect, _electron: electron } = require("@playwright/test");

const APP_ROOT = path.resolve(__dirname, "../..");

// Launches the app, optionally maximizes it, waits for the window state to be
// saved, closes it and returns the state it had.
async function launchAndClose(userData, { maximize = false } = {}) {
  const stateFile = path.join(userData, "savedata", "window-state.json");
  const electronApp = await electron.launch({
    args: [APP_ROOT],
    env: { ...process.env, SPIDER_USER_DATA_DIR: userData, ELECTRON_DISABLE_SECURITY_WARNINGS: "true" }
  });
  try {
    const page = await electronApp.firstWindow();
    await page.waitForSelector("#board .column .card");
    const state = await electronApp.evaluate(({ BrowserWindow }, shouldMaximize) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (shouldMaximize) win.maximize();
      return { bounds: win.getNormalBounds(), isMaximized: win.isMaximized() };
    }, maximize);
    await expect.poll(() => {
      try { return JSON.parse(fs.readFileSync(stateFile, "utf-8")); } catch { return null; }
    }).toMatchObject(state);
    return state;
  } finally {
    await electronApp.close();
  }
}

test("window bounds are unchanged after reopening the app (#161)", async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "spider-e2e-"));
  const first = await launchAndClose(userData);
  expect(await launchAndClose(userData)).toEqual(first);
  expect(await launchAndClose(userData)).toEqual(first);
});

test("a maximized window reopens maximized and keeps its restored size (#161)", async () => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), "spider-e2e-"));
  const first = await launchAndClose(userData, { maximize: true });
  expect(first.isMaximized).toBe(true);
  expect(await launchAndClose(userData)).toEqual(first);
  expect(await launchAndClose(userData)).toEqual(first);
});
