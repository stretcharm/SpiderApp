const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
import { atomicWriteText, atomicWriteJson, readJsonOrDefault, makeStorePaths } from "../src/main/persistence";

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

  it("serialises concurrent writes to the same path without failing", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spider-"));
    const paths = makeStorePaths(tempRoot);

    const writes = [];
    for (let i = 0; i < 10; i++) {
      writes.push(atomicWriteJson(paths.game, { seed: "concurrent", moves: i }));
    }
    const results = await Promise.allSettled(writes);

    expect(results.every((r) => r.status === "fulfilled")).toBe(true);

    const loaded = await readJsonOrDefault(paths.game, null);
    expect(loaded).toEqual({ seed: "concurrent", moves: 9 });

    const leftoverTmp = fs.readdirSync(tempRoot).filter((f) => f.includes(".tmp"));
    expect(leftoverTmp).toEqual([]);
  });

  it("leaves no partial temp files behind for large concurrent payloads", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spider-"));
    const paths = makeStorePaths(tempRoot);
    const big = "x".repeat(2e6);

    const results = await Promise.allSettled([
      atomicWriteText(paths.game, JSON.stringify({ big, tag: "first" })),
      atomicWriteText(paths.game, JSON.stringify({ big, tag: "second" }))
    ]);

    expect(results.every((r) => r.status === "fulfilled")).toBe(true);

    const raw = fs.readFileSync(paths.game, "utf-8");
    const parsed = JSON.parse(raw);
    expect(parsed.tag).toBe("second");

    const leftoverTmp = fs.readdirSync(tempRoot).filter((f) => f.includes(".tmp"));
    expect(leftoverTmp).toEqual([]);
  });
});
