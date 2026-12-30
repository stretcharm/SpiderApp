describe("web bridge", () => {
  let store;
  let fullscreenElement;

  beforeEach(async () => {
    store = new Map();
    fullscreenElement = null;
    vi.stubGlobal("window", {});
    vi.stubGlobal("__APP_VERSION__", "1.2.3");
    vi.stubGlobal("localStorage", {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, value)
    });
    const control = { style: {}, closest: () => control };
    vi.stubGlobal("document", {
      getElementById: () => control,
      get fullscreenElement() { return fullscreenElement; },
      documentElement: { requestFullscreen: async () => { fullscreenElement = {}; } },
      exitFullscreen: async () => { fullscreenElement = null; }
    });
    vi.resetModules();
    await import("../src/web/bridge");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("exposes every member the Electron preload exposes", () => {
    const source = require("node:fs").readFileSync(require.resolve("../src/preload/preload.ts"), "utf-8");
    const apiBlock = source.slice(source.indexOf("const api = {"), source.indexOf("contextBridge.exposeInMainWorld('spiderApi'"));
    const members = (text) => [...text.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]);
    expect(members(apiBlock).length).toBeGreaterThan(0);
    for (const name of members(apiBlock)) expect(window.spiderApi[name], name).toBeTypeOf("function");

    const exposed = [...source.matchAll(/exposeInMainWorld\('(\w+)', \{([\s\S]*?)\n\}\)/g)];
    expect(exposed).toHaveLength(4);
    for (const [, global, body] of exposed) {
      for (const name of members(body)) expect(window[global][name], `${global}.${name}`).toBeDefined();
    }
  });

  it("round-trips saves and returns null for missing or corrupt data", async () => {
    expect(await window.spiderApi.loadGame()).toBeNull();
    expect(await window.spiderApi.saveGame('{"version":1}')).toEqual({ ok: true });
    expect(await window.spiderApi.loadGame()).toEqual({ version: 1 });
    store.set("spider:game-state", "{broken");
    expect(await window.spiderApi.loadGame()).toBeNull();
  });

  it("reports a failed write instead of throwing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    localStorage.setItem = () => { throw new Error("quota"); };
    expect(await window.spiderApi.saveGame("{}")).toMatchObject({ ok: false });
  });

  it("switches fullscreen and keeps the completed-game marker", async () => {
    await window.spiderApi.setWindowState({ lastGameCompleted: true, lastGameMode: 2 });
    await window.spiderApi.setWindowState({ state: "fullscreen" });
    expect(await window.spiderApi.getWindowState()).toMatchObject({ isFullScreen: true, lastGameCompleted: true, lastGameMode: 2 });
    await window.spiderApi.setWindowState({ state: "restore" });
    expect(await window.spiderApi.getWindowState()).toMatchObject({ isFullScreen: false });
  });
});
