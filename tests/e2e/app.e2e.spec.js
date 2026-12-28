const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test, expect, _electron: electron } = require("@playwright/test");

const APP_ROOT = path.resolve(__dirname, "../..");

function parseStatusMetrics(statusText) {
  const seedMatch = statusText.match(/Seed:\s*([^|]+)/);
  const movesMatch = statusText.match(/Moves:\s*(\d+)/);
  return {
    seed: seedMatch ? seedMatch[1].trim() : "",
    moves: movesMatch ? Number(movesMatch[1]) : 0
  };
}

async function getStatusMetrics(windowPage) {
  const text = await windowPage.locator("#status").innerText();
  return parseStatusMetrics(text);
}

async function waitForMovesToIncrease(windowPage, previousMoves) {
  await expect.poll(async () => {
    const metrics = await getStatusMetrics(windowPage);
    return metrics.moves;
  }).toBeGreaterThan(previousMoves);
}

async function waitForMovesToEqual(windowPage, expectedMoves) {
  await expect.poll(async () => {
    const metrics = await getStatusMetrics(windowPage);
    return metrics.moves;
  }).toBe(expectedMoves);
}

async function findLegalSingleCardMove(windowPage) {
  return windowPage.evaluate(() => {
    const columns = Array.from(document.querySelectorAll(".column"));
    const topCards = columns.map((column) => {
      const upCards = Array.from(column.querySelectorAll(".card[data-face='up']"));
      if (upCards.length === 0) {
        return null;
      }
      const cardEl = upCards[upCards.length - 1];
      const rank = Number(cardEl.dataset.rank);
      const cardId = cardEl.dataset.cardId || "";
      // Detect whether the card center is covered by another element.
      let covered = false;
      try {
        const r = cardEl.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const el = document.elementFromPoint(cx, cy);
        const topCard = el && el.closest && el.closest('.card');
        if (topCard && topCard !== cardEl) covered = true;
      } catch { /* ignore DOM errors */ }

      return { rank, cardId, covered };
    });

    for (let sourceCol = 0; sourceCol < columns.length; sourceCol += 1) {
      const source = topCards[sourceCol];
      if (!source || Number.isNaN(source.rank) || !source.cardId) {
        continue;
      }

      for (let targetCol = 0; targetCol < columns.length; targetCol += 1) {
        if (sourceCol === targetCol) {
          continue;
        }

        const target = topCards[targetCol];
        if (!target || target.rank === source.rank + 1) {
          return {
            sourceCol,
            targetCol,
            cardId: source.cardId
          };
        }
      }
    }

    // Fallback: return any face-up card and any different column as a target
    for (let sourceCol = 0; sourceCol < columns.length; sourceCol += 1) {
      const source = topCards[sourceCol];
      if (source && source.cardId) {
        for (let targetCol = 0; targetCol < columns.length; targetCol += 1) {
          if (targetCol !== sourceCol) {
            return { sourceCol, targetCol, cardId: source.cardId };
          }
        }
      }
    }

    return null;
  });
}

async function resolveGameWindow(electronApp) {
  const timeoutAt = Date.now() + 30_000;
  while (Date.now() < timeoutAt) {
    const windows = electronApp.windows();
    for (const page of windows) {
      const url = page.url();
      if (url.includes("index.html")) {
        return page;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return electronApp.firstWindow();
}

test.describe("Electron UI parity e2e", () => {
  let electronApp;
  let windowPage;
  let isolatedUserData;

  test.beforeEach(async () => {
    isolatedUserData = fs.mkdtempSync(path.join(os.tmpdir(), "spider-e2e-"));
    electronApp = await electron.launch({
      args: [APP_ROOT],
      env: {
        ...process.env,
        SPIDER_USER_DATA_DIR: isolatedUserData,
        ELECTRON_DISABLE_SECURITY_WARNINGS: "true"
      }
    });

    windowPage = await resolveGameWindow(electronApp);
    await windowPage.waitForSelector("#board .column");
    await expect(windowPage.locator("#newGameButton")).toBeVisible();
  });

  test.afterEach(async () => {
    await electronApp.close();
  });

  test("click-to-move flow updates moves", async () => {
    const candidate = await findLegalSingleCardMove(windowPage);
    expect(candidate).not.toBeNull();

    const source = windowPage.locator(`.card[data-card-id='${candidate.cardId}']`);
    const targetColumn = windowPage.locator(`.column[data-column='${candidate.targetCol}']`);

    const before = await getStatusMetrics(windowPage);

    // Click source, then click the target column to complete the move
    await source.click({ force: true });
    await targetColumn.click({ force: true, position: { x: 10, y: 10 } });
    await waitForMovesToIncrease(windowPage, before.moves);
  });

  for (const [width, height] of [[1024, 768], [972, 691], [820, 700]]) {
    test(`every top card is reachable in a ${width}x${height} window (#160)`, async () => {
      await electronApp.evaluate(({ BrowserWindow }, size) => {
        const win = BrowserWindow.getAllWindows()[0];
        win.setMinimumSize(300, 300);
        win.setContentSize(size.width, size.height);
      }, { width, height });
      await expect.poll(() => windowPage.evaluate(() => window.innerWidth)).toBe(width);

      await expect.poll(() => windowPage.evaluate(() =>
        Array.from(document.querySelectorAll(".column")).filter((column) => {
          const cards = column.querySelectorAll(".card[data-face='up']");
          const topCard = cards[cards.length - 1];
          const rect = topCard.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
          return hit && hit.closest(".card") === topCard;
        }).length
      )).toBe(10);
    });
  }

  test("drag-and-drop flow updates moves", async () => {
    const candidate = await findLegalSingleCardMove(windowPage);
    expect(candidate).not.toBeNull();

    const source = windowPage.locator(`.card[data-card-id='${candidate.cardId}']`);
    const targetColumn = windowPage.locator(`.column[data-column='${candidate.targetCol}']`);

    const before = await getStatusMetrics(windowPage);
    await source.dragTo(targetColumn, { force: true });
    await waitForMovesToIncrease(windowPage, before.moves);
  });

  // The drag path resolves the hovered column from column rects cached at
  // drag start (rather than elementFromPoint per pointermove) and moves the
  // ghost with a transform (rather than left/top). This drives a real
  // mid-drag state to pin both.
  test("mid-drag highlights the hovered column and moves the ghost by transform", async () => {
    const candidate = await findLegalSingleCardMove(windowPage);
    expect(candidate).not.toBeNull();

    const source = windowPage.locator(`.card[data-card-id='${candidate.cardId}']`);
    const targetColumn = windowPage.locator(`.column[data-column='${candidate.targetCol}']`);

    const sourceBox = await source.boundingBox();
    const targetBox = await targetColumn.boundingBox();
    expect(sourceBox).not.toBeNull();
    expect(targetBox).not.toBeNull();

    await windowPage.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
    await windowPage.mouse.down();
    // Two moves: the first crosses the drag threshold, the second lands on the
    // target so the highlight is recomputed from the cached geometry.
    await windowPage.mouse.move(sourceBox.x + sourceBox.width / 2 + 40, sourceBox.y + sourceBox.height / 2 + 40);
    await windowPage.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2);

    // Exactly one column is highlighted, and it is the one under the pointer.
    const highlighted = await windowPage.evaluate(() => {
      const els = Array.from(document.querySelectorAll(".drop-target-valid, .drop-target-invalid"));
      return els.map((el) => Number(el.dataset.column));
    });
    expect(highlighted).toEqual([candidate.targetCol]);

    // The ghost is positioned by transform, not by left/top offsets.
    const ghost = await windowPage.evaluate(() => {
      const el = document.querySelector(".drag-ghost");
      if (!el) return null;
      return { left: el.style.left, top: el.style.top, transform: el.style.transform };
    });
    expect(ghost).not.toBeNull();
    expect(ghost.left).toBe("");
    expect(ghost.top).toBe("");
    expect(ghost.transform).toContain("translate3d");

    const before = await getStatusMetrics(windowPage);
    await windowPage.mouse.up();
    await waitForMovesToIncrease(windowPage, before.moves);

    // Highlight classes and the ghost are cleaned up after the drop.
    await expect(windowPage.locator(".drag-ghost")).toHaveCount(0);
    await expect(windowPage.locator(".drop-target-valid, .drop-target-invalid")).toHaveCount(0);
  });

  test("keyboard shortcuts trigger new game, undo, redo, and hint selection", async () => {
    const initialCandidate = await findLegalSingleCardMove(windowPage);
    expect(initialCandidate).not.toBeNull();

    const initialSource = windowPage.locator(`.card[data-card-id='${initialCandidate.cardId}']`);
    const initialTargetColumn = windowPage.locator(`.column[data-column='${initialCandidate.targetCol}']`);
    const beforeNewGame = await getStatusMetrics(windowPage);
    await initialSource.click({ force: true });
    await initialTargetColumn.click({ force: true, position: { x: 10, y: 10 } });
    await waitForMovesToIncrease(windowPage, beforeNewGame.moves);

    // Start a new game and wait for the seed to change, then assert moves reset
    // Use the New Game button (more reliable in headless / Electron) and auto-accept confirms
    await windowPage.evaluate(() => { window.confirm = () => true; });
    await windowPage.locator("#newGameButton").click();
    await waitForMovesToEqual(windowPage, 0);

    const candidate = await findLegalSingleCardMove(windowPage);
    expect(candidate).not.toBeNull();

    const source = windowPage.locator(`.card[data-card-id='${candidate.cardId}']`);
    const targetColumnForMove = windowPage.locator(`.column[data-column='${candidate.targetCol}']`);

    const beforeMove = await getStatusMetrics(windowPage);
    await source.click({ force: true });
    await targetColumnForMove.click({ force: true, position: { x: 10, y: 10 } });
    await waitForMovesToIncrease(windowPage, beforeMove.moves);
    const afterMove = await getStatusMetrics(windowPage);

    await windowPage.keyboard.press("Control+z");
    await expect.poll(async () => {
      const metrics = await getStatusMetrics(windowPage);
      return metrics.moves;
    }).toBeLessThan(afterMove.moves);

    await windowPage.keyboard.press("Control+y");
    await waitForMovesToEqual(windowPage, afterMove.moves);

    await windowPage.keyboard.press("h");
    await expect.poll(async () => {
      return windowPage.locator(".card.selected").count();
    }).toBeGreaterThan(0);
  });

  test("holding undo button repeats undo and buttons disallow text selection", async () => {
    // Verify buttons prevent text selection on hold
    const undoUserSelect = await windowPage.locator("#undoButton").evaluate((el) => {
      const style = window.getComputedStyle(el);
      return style.userSelect || style.webkitUserSelect;
    });
    expect(undoUserSelect).toBe("none");

    // Deal out the whole stock so there is undo history left when the hold is released
    const stockCount = windowPage.locator("#stockCount");
    await expect(stockCount).toHaveText("5 deals left");
    for (const remaining of ["4 deals left", "3 deals left", "2 deals left", "1 deal left", "0 deals left"]) {
      await windowPage.locator("#dealButton").click();
      await expect(stockCount).toHaveText(remaining);
    }

    // Snapshot the stock count as the pointer is released: the click that ends the
    // hold must not undo again
    await windowPage.evaluate(() => {
      window.addEventListener("pointerup", () => {
        window.__stockAtRelease = document.getElementById("stockCount").textContent;
      }, { capture: true, once: true });
    });

    const undoBox = await windowPage.locator("#undoButton").boundingBox();
    expect(undoBox).not.toBeNull();
    await windowPage.mouse.move(undoBox.x + undoBox.width / 2, undoBox.y + undoBox.height / 2);
    await windowPage.mouse.down();
    // Release on the first repeat, while history remains for a stray click to undo
    await windowPage.waitForFunction(
      () => document.getElementById("stockCount").textContent !== "0 deals left",
      null,
      { polling: "raf" }
    );
    await windowPage.mouse.up();
    const atRelease = await windowPage.evaluate(() => window.__stockAtRelease);
    expect(atRelease).not.toBe("0 deals left");
    expect(atRelease).not.toBe("5 deals left");
    await windowPage.waitForTimeout(300);
    await expect(stockCount).toHaveText(atRelease);
  });

  test("keyboard activation works after a hold that ended off the button", async () => {
    const stockCount = windowPage.locator("#stockCount");
    await expect(stockCount).toHaveText("5 deals left");
    for (const remaining of ["4 deals left", "3 deals left", "2 deals left"]) {
      await windowPage.locator("#dealButton").click();
      await expect(stockCount).toHaveText(remaining);
    }

    // Hold until it repeats, then drag off and release so no click fires
    const undoBox = await windowPage.locator("#undoButton").boundingBox();
    expect(undoBox).not.toBeNull();
    await windowPage.mouse.move(undoBox.x + undoBox.width / 2, undoBox.y + undoBox.height / 2);
    await windowPage.mouse.down();
    await windowPage.waitForFunction(
      () => document.getElementById("stockCount").textContent !== "2 deals left",
      null,
      { polling: "raf" }
    );
    await windowPage.mouse.move(undoBox.x + undoBox.width / 2, undoBox.y + undoBox.height + 200);
    await windowPage.mouse.up();
    const afterHold = await stockCount.textContent();
    expect(afterHold).not.toBe("5 deals left");

    // Enter on the still-focused button must undo once, not be swallowed
    await windowPage.locator("#undoButton").focus();
    const remainingBefore = Number.parseInt(afterHold, 10);
    await windowPage.keyboard.press("Enter");
    const expected = remainingBefore + 1 === 1 ? "1 deal left" : `${remainingBefore + 1} deals left`;
    await expect(stockCount).toHaveText(expected);
  });

  test("controls are never visible away from their final position during startup", async () => {
    await windowPage.addInitScript(() => {
      window.__visiblePositions = [];
      const record = () => {
        const positions = ["#newGameButton", "#settingsButton", ".stat-chips"].map((selector) => {
          const el = document.querySelector(selector);
          if (!el || !el.checkVisibility({ visibilityProperty: true })) return null;
          const rect = el.getBoundingClientRect();
          return `${selector} ${Math.round(rect.x)},${Math.round(rect.y)}`;
        });
        if (positions.every(Boolean)) window.__visiblePositions.push(positions.join(" | "));
        window.requestAnimationFrame(record);
      };
      window.requestAnimationFrame(record);
    });
    await windowPage.reload();
    await windowPage.waitForSelector("#board .column .card");
    await windowPage.waitForTimeout(500);

    const positions = await windowPage.evaluate(() => [...new Set(window.__visiblePositions)]);
    expect(positions).toHaveLength(1);
  });

  test("a saved theme is applied again after a restart", async () => {
    await windowPage.evaluate(() => {
      const select = document.getElementById("settingsTheme");
      select.value = "harbor";
      select.dispatchEvent(new window.Event("change", { bubbles: true }));
    });
    const gameFile = path.join(isolatedUserData, "savedata", "game-state.json");
    await expect.poll(() => fs.existsSync(gameFile) && JSON.parse(fs.readFileSync(gameFile, "utf-8")).theme).toBe("harbor");

    await windowPage.reload();
    await windowPage.waitForSelector("#board .column .card");
    await expect(windowPage.locator("html")).toHaveAttribute("data-theme", "harbor");
  });

  test("clicking an open settings dropdown closes it", async () => {
    await windowPage.locator("#settingsButton").click();
    const button = windowPage.locator("#settingsDialog .themed-select-button").first();
    const menu = windowPage.locator("#settingsDialog .themed-select-menu").first();
    await button.click();
    await expect(menu).toBeVisible();
    await button.click();
    await expect(menu).toBeHidden();
  });

  test("the process exits when no writes are pending at quit (#153)", async () => {
    // Let the startup saves finish, then drop the closing ones.
    await windowPage.waitForTimeout(1500);
    const closed = electronApp.waitForEvent("close", { timeout: 10_000 });
    await electronApp.evaluate(({ app, ipcMain }) => {
      for (const channel of ["spider:save-game", "spider:save-stats", "spider:save-achievements"]) {
        ipcMain.removeHandler(channel);
        ipcMain.handle(channel, () => ({ ok: true }));
      }
      setTimeout(() => app.quit(), 0);
    });
    await closed;
  });

  for (const closeMethod of ["window close", "app quit"]) {
    test(`${closeMethod} writes the game once and leaves no temp files (#153)`, async () => {
      const saveDir = path.join(isolatedUserData, "savedata");
      const gameFile = path.join(saveDir, "game-state.json");
      const writeLog = path.join(isolatedUserData, "write-log.txt");
      await expect.poll(() => fs.existsSync(gameFile)).toBe(true);
      const savedElapsedMs = JSON.parse(fs.readFileSync(gameFile, "utf-8")).elapsedMs;

      // Let time pass with no moves, so only the closing save can record it.
      await windowPage.waitForTimeout(1500);

      await electronApp.evaluate((_electron, logPath) => {
        const nodeFs = process.getBuiltinModule("node:fs");
        const original = nodeFs.promises.writeFile;
        // Slow each write down so exiting without waiting for it always loses it.
        nodeFs.promises.writeFile = async (file, ...rest) => {
          nodeFs.appendFileSync(logPath, `${file}\n`);
          await original(file, ...rest);
          await new Promise((resolve) => setTimeout(resolve, 300));
        };
      }, writeLog);

      const closed = electronApp.waitForEvent("close");
      await electronApp.evaluate(({ app, BrowserWindow }, method) => {
        // Deferred so this call returns before the app goes away.
        setTimeout(() => {
          if (method === "app quit") app.quit();
          else BrowserWindow.getAllWindows()[0].close();
        }, 0);
      }, closeMethod);
      await closed;

      const gameWrites = fs.readFileSync(writeLog, "utf-8").split("\n").filter((line) => line.includes("game-state.json"));
      expect(gameWrites).toHaveLength(1);
      expect(fs.readdirSync(saveDir).filter((name) => name.endsWith(".tmp"))).toEqual([]);
      expect(JSON.parse(fs.readFileSync(gameFile, "utf-8")).elapsedMs).toBeGreaterThanOrEqual(savedElapsedMs + 1500);
    });
  }
});
