const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
import {
  atomicWriteText,
  atomicWriteJson,
  hasPendingWrites,
  drainPendingWrites,
  removeStaleTempFiles,
  readJsonOrDefault,
  makeStorePaths
} from "../src/main/persistence";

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

  it("drains every pending write, including queued ones (#153)", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spider-"));
    const paths = makeStorePaths(tempRoot);
    void atomicWriteJson(paths.game, { moves: 1 });
    void atomicWriteJson(paths.game, { moves: 2 });
    void atomicWriteJson(paths.stats, { wins: 3 });
    expect(hasPendingWrites()).toBe(true);

    await drainPendingWrites(5000);
    expect(hasPendingWrites()).toBe(false);

    expect(JSON.parse(fs.readFileSync(paths.game, "utf-8"))).toEqual({ moves: 2 });
    expect(JSON.parse(fs.readFileSync(paths.stats, "utf-8"))).toEqual({ wins: 3 });
    expect(fs.readdirSync(tempRoot).sort()).toEqual(["game-state.json", "stats.json"]);
  });

  it("stops draining at the timeout when a write hangs (#153)", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spider-"));
    const paths = makeStorePaths(tempRoot);
    let release;
    const spy = vi.spyOn(fs.promises, "writeFile").mockReturnValue(new Promise((resolve) => { release = resolve; }));
    const write = atomicWriteJson(paths.game, {}).catch(() => {});
    try {
      let drained = false;
      const drain = drainPendingWrites(100).then(() => { drained = true; });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(drained).toBe(false);
      await drain;
    } finally {
      release();
      spy.mockRestore();
      await write;
    }
  });

  it("removes only stale temp files belonging to the store files (#153)", async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "spider-"));
    const paths = makeStorePaths(tempRoot);
    const old = new Date(Date.now() - 3_600_000);
    const stale = ["game-state.json.123.4.tmp", "stats.json.tmp"];
    const kept = ["game-state.json", "game-state.json.backup.tmp", "other.json.123.4.tmp"];
    for (const name of [...stale, ...kept]) {
      fs.writeFileSync(path.join(tempRoot, name), "");
      fs.utimesSync(path.join(tempRoot, name), old, old);
    }
    // Recent: may belong to another running instance.
    fs.writeFileSync(path.join(tempRoot, "game-state.json.456.0.tmp"), "");

    await removeStaleTempFiles(Object.values(paths));

    expect(fs.readdirSync(tempRoot).sort()).toEqual([...kept, "game-state.json.456.0.tmp"].sort());
  });

  it("ignores a missing store directory when cleaning up (#153)", async () => {
    const paths = makeStorePaths(path.join(os.tmpdir(), "spider-does-not-exist"));
    await expect(removeStaleTempFiles(Object.values(paths))).resolves.toBeUndefined();
  });
});
