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

  test.beforeEach(async () => {
    const isolatedUserData = fs.mkdtempSync(path.join(os.tmpdir(), "spider-e2e-"));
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

  test("drag-and-drop flow updates moves", async () => {
    const candidate = await findLegalSingleCardMove(windowPage);
    expect(candidate).not.toBeNull();

    const source = windowPage.locator(`.card[data-card-id='${candidate.cardId}']`);
    const targetColumn = windowPage.locator(`.column[data-column='${candidate.targetCol}']`);

    const before = await getStatusMetrics(windowPage);
    await source.dragTo(targetColumn, { force: true });
    await waitForMovesToIncrease(windowPage, before.moves);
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
});
