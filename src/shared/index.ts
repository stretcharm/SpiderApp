export { IPC_CHANNELS, IPC_ASYNC, IPC_INTERNAL } from './ipc-contracts';

export { createDefaultPreferences, normalizePreferences, ALLOWED as PREFERENCES_ALLOWED } from './preferences-schema';
export type { Preferences, PreferencesUI, PreferencesAnimation, PreferencesAccessibility, PreferencesBoard, PreferencesHints } from './preferences-schema';

export { createDefaultProgression, recordGameResult } from './progression';
export type { Progression } from './progression';

export { classifyPointerAction, resolveCycledMove, resolveCycledHint, keyboardActionFromEvent, createHoldRepeater, DEFAULT_HOLD_REPEAT_DELAY_MS, DEFAULT_HOLD_REPEAT_INTERVAL_MS } from './interaction';
export type { PointerAction, KeyboardAction, Cycle } from './interaction';

// Re-export core engine types for convenience
export * from '../engine/types';
