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

async function findLegalSingleCardMove(windowPage) {
  return windowPage.evaluate(() => {
    const rankMap = {
      A: 1,
      J: 11,
      Q: 12,
      K: 13
    };

    function parseRank(text) {
      const rankToken = text.trim().slice(0, -1);
      if (rankMap[rankToken]) {
        return rankMap[rankToken];
      }
      return Number(rankToken);
    }

    const columns = Array.from(document.querySelectorAll(".column"));
    const topCards = columns.map((column) => {
      const upCards = Array.from(column.querySelectorAll(".card[data-face='up']"));
      if (upCards.length === 0) {
        return null;
      }
      const cardEl = upCards[upCards.length - 1];
      return {
        text: cardEl.textContent,
        rank: parseRank(cardEl.textContent)
      };
    });

    for (let sourceCol = 0; sourceCol < columns.length; sourceCol += 1) {
      const source = topCards[sourceCol];
      if (!source || Number.isNaN(source.rank)) {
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
            targetCol
          };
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

    const source = windowPage
      .locator(`.column[data-column='${candidate.sourceCol}'] .card[data-face='up']`)
      .last();

    const before = await getStatusMetrics(windowPage);

    await source.click();
    await source.click();

    const after = await getStatusMetrics(windowPage);
    expect(after.moves).toBeGreaterThan(before.moves);
  });

  test("drag-and-drop flow updates moves", async () => {
    const candidate = await findLegalSingleCardMove(windowPage);
    expect(candidate).not.toBeNull();

    const source = windowPage
      .locator(`.column[data-column='${candidate.sourceCol}'] .card[data-face='up']`)
      .last();
    const targetColumn = windowPage.locator(`.column[data-column='${candidate.targetCol}']`);

    const before = await getStatusMetrics(windowPage);
    const sourceBox = await source.boundingBox();
    const targetBox = await targetColumn.boundingBox();

    expect(sourceBox).not.toBeNull();
    expect(targetBox).not.toBeNull();

    const fromX = sourceBox.x + sourceBox.width / 2;
    const fromY = sourceBox.y + sourceBox.height / 2;
    const toX = targetBox.x + targetBox.width / 2;
    const toY = targetBox.y + Math.min(targetBox.height / 2, 180);

    await windowPage.mouse.move(fromX, fromY);
    await windowPage.mouse.down();
    await windowPage.mouse.move(toX, toY, { steps: 12 });
    await windowPage.mouse.up();

    const after = await getStatusMetrics(windowPage);
    expect(after.moves).toBeGreaterThan(before.moves);
  });

  test("keyboard shortcuts trigger new game, undo, redo, and hint selection", async () => {
    const beforeNewGame = await getStatusMetrics(windowPage);
    await windowPage.keyboard.press("n");
    const afterNewGame = await getStatusMetrics(windowPage);
    expect(afterNewGame.seed).not.toEqual(beforeNewGame.seed);

    const candidate = await findLegalSingleCardMove(windowPage);
    expect(candidate).not.toBeNull();

    const source = windowPage
      .locator(`.column[data-column='${candidate.sourceCol}'] .card[data-face='up']`)
      .last();

    const beforeMove = await getStatusMetrics(windowPage);
    await source.click();
    await source.click();
    const afterMove = await getStatusMetrics(windowPage);
    expect(afterMove.moves).toBeGreaterThan(beforeMove.moves);

    await windowPage.keyboard.press("Control+z");
    const afterUndo = await getStatusMetrics(windowPage);
    expect(afterUndo.moves).toBeLessThan(afterMove.moves);

    await windowPage.keyboard.press("Control+y");
    const afterRedo = await getStatusMetrics(windowPage);
    expect(afterRedo.moves).toBe(afterMove.moves);

    await windowPage.keyboard.press("h");
    const selectedCount = await windowPage.locator(".card.selected").count();
    expect(selectedCount).toBeGreaterThan(0);
  });
});
