const { IPC_CHANNELS } = require("../src/shared/ipc-contracts");

describe("ipc contracts", () => {
  it("has stable channel names for persistence domains", () => {
    expect(IPC_CHANNELS).toEqual({
      SAVE_GAME: "spider:save-game",
      LOAD_GAME: "spider:load-game",
      SAVE_STATS: "spider:save-stats",
      LOAD_STATS: "spider:load-stats",
      SAVE_ACHIEVEMENTS: "spider:save-achievements",
      LOAD_ACHIEVEMENTS: "spider:load-achievements",
      SAVE_PROGRESSION: "spider:save-progression",
      SAVE_PREFERENCES: "spider:save-preferences",
      LOAD_PREFERENCES: "spider:load-preferences"
      ,
      GET_APP_VERSION: "spider:get-app-version",
      GET_IS_PACKAGED: "spider:get-is-packaged",
      GET_WINDOW_STATE: "spider:get-window-state",
      SET_WINDOW_STATE: "spider:set-window-state"
    });
  });
});
