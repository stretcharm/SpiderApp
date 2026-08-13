export const IPC_CHANNELS = {
  SAVE_GAME: "spider:save-game",
  LOAD_GAME: "spider:load-game",
  SAVE_STATS: "spider:save-stats",
  LOAD_STATS: "spider:load-stats",
  SAVE_ACHIEVEMENTS: "spider:save-achievements",
  LOAD_ACHIEVEMENTS: "spider:load-achievements",
  SAVE_PREFERENCES: "spider:save-preferences",
  LOAD_PREFERENCES: "spider:load-preferences",
  GET_APP_VERSION: "spider:get-app-version",
  GET_IS_PACKAGED: "spider:get-is-packaged",
  // Window controls
  GET_WINDOW_STATE: "spider:get-window-state",
  SET_WINDOW_STATE: "spider:set-window-state",
} as const;

export const IPC_INTERNAL = {
  EXIT_APP: "spider:exit-app",
} as const;

export const IPC_ASYNC = {
  ANALYZE_WINNABILITY_ASYNC: "spider:analyze-winnability-async",
  FIND_WINNABLE_SEED_ASYNC: "spider:find-winnable-seed-async",
  GET_NEXT_SEED_ASYNC: "spider:get-next-seed-async",
} as const;

export type IpcChannels = typeof IPC_CHANNELS;
export type IpcInternal = typeof IPC_INTERNAL;
export type IpcAsync = typeof IPC_ASYNC;

export default {
  IPC_CHANNELS,
  IPC_INTERNAL,
  IPC_ASYNC,
};
