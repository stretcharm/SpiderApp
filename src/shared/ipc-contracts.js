const IPC_CHANNELS = {
  SAVE_GAME: "spider:save-game",
  LOAD_GAME: "spider:load-game",
  SAVE_STATS: "spider:save-stats",
  LOAD_STATS: "spider:load-stats",
  SAVE_ACHIEVEMENTS: "spider:save-achievements",
  LOAD_ACHIEVEMENTS: "spider:load-achievements",
  SAVE_PROGRESSION: "spider:save-progression",
  SAVE_PREFERENCES: "spider:save-preferences",
  LOAD_PREFERENCES: "spider:load-preferences",
  GET_APP_VERSION: "spider:get-app-version",
  GET_IS_PACKAGED: "spider:get-is-packaged",
  GET_WINDOW_STATE: "spider:get-window-state",
  SET_WINDOW_STATE: "spider:set-window-state"
};
 
const IPC_INTERNAL = {
  EXIT_APP: "spider:exit-app"
};
const IPC_ASYNC = {
  ANALYZE_WINNABILITY_ASYNC: "spider:analyze-winnability-async",
  FIND_WINNABLE_SEED_ASYNC: "spider:find-winnable-seed-async"
};

module.exports = {
  IPC_CHANNELS,
  IPC_ASYNC,
  IPC_INTERNAL
};
