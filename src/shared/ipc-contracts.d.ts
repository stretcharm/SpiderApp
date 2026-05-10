export const IPC_CHANNELS: {
  SAVE_GAME: string;
  LOAD_GAME: string;
  SAVE_STATS: string;
  LOAD_STATS: string;
  SAVE_ACHIEVEMENTS: string;
  LOAD_ACHIEVEMENTS: string;
  SAVE_PREFERENCES: string;
  LOAD_PREFERENCES: string;
  GET_APP_VERSION: string;
  GET_IS_PACKAGED: string;
};

export const IPC_INTERNAL: {
  EXIT_APP: string;
};

export const IPC_ASYNC: {
  ANALYZE_WINNABILITY_ASYNC: string;
  FIND_WINNABLE_SEED_ASYNC: string;
};

export type IpcChannels = typeof IPC_CHANNELS;
export type IpcInternal = typeof IPC_INTERNAL;
export type IpcAsync = typeof IPC_ASYNC;
