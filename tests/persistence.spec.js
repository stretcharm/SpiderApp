const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { atomicWriteJson, readJsonOrDefault, makeStorePaths } = require("../src/main/persistence");

describe("persistence", () => {
  it("writes and reads game payload atomically", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spider-"));
    const paths = makeStorePaths(tempRoot);
    const payload = { seed: "abc", moves: 42 };

      await atomicWriteJson(paths.game, payload);
      const loaded = await readJsonOrDefault(paths.game, null);

    expect(loaded).toEqual(payload);
    expect(fs.existsSync(`${paths.game}.tmp`)).toBe(false);
  });

  it("returns default value when file is missing", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spider-"));
    const paths = makeStorePaths(tempRoot);
      const loaded = await readJsonOrDefault(paths.stats, { ok: true });

    expect(loaded).toEqual({ ok: true });
  });
});
