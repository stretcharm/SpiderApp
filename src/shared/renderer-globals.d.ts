import type { GameState, Command, ApplyCommandResult, MoveCommand } from '../engine/types';

export type SaveSnapshot = {
  version: number;
  state: GameState;
  activeSeed: string;
  selection: any;
  clickCycle: any;
  historyPast: GameState[];
  historyFuture: GameState[];
  hintCount: number;
  elapsedMs: number;
  theme: string;
  cardFrontSet: string;
  cardBackSet: string;
  stackingMode: string;
  maxFaceUpCards: number;
  winnableGuaranteeMode: boolean;
  recordedSeeds: string[];
};

export type WindowState = {
  version?: number;
  bounds?: { x?: number; y?: number; width?: number; height?: number };
  isMaximized?: boolean;
  isFullScreen?: boolean;
  isMinimized?: boolean;
  lastGameCompleted?: boolean;
  lastGameMode?: number;
  [key: string]: any;
};

declare global {
  interface SpiderApi {
    saveGame(payloadJson: string): Promise<{ ok: boolean }>;
    loadGame(): Promise<SaveSnapshot | null>;
    saveStats(payload: any): Promise<{ ok: boolean }>;
    loadStats(): Promise<any | null>;
    saveAchievements(payload: any): Promise<{ ok: boolean }>;
    loadAchievements(): Promise<any | null>;
    savePreferences(payload: any): Promise<{ ok: boolean; prefs?: any }>;
    loadPreferences(): Promise<any>;
    exitApp(): Promise<{ ok: boolean }>;
    getAppVersion(): Promise<string | null>;
    getIsPackaged(): Promise<boolean | null>;
    getWindowState(): Promise<WindowState>;
    setWindowState(payload: { state?: string; [key: string]: any }): Promise<{ ok: boolean; error?: string }>;
  }

  interface SpiderEngine {
    createInitialState(opts: { mode: number; seed?: string }): GameState;
    applyCommand(state: GameState, command: Command): ApplyCommandResult;
    enumerateLegalMoves(state: GameState): any[];
    stateHash(state: GameState): string;
    legalStockDeal(state: GameState): boolean;
    getRankedMoves(state: GameState): any[];
    getRankedHints(state: GameState): any[];
    getBestHint(state: GameState): any | null;
    analyzeWinnability(state: GameState): any;
    findWinnableSeed(mode: number, maxAttempts?: number): any | null;
    isAutoFinishCandidate(state: GameState): boolean;
    findAutoFinishPlan(state: GameState, options?: { maxNodes?: number }): MoveCommand[] | null;
    analyzeWinnabilityAsync(mode: number, seed: string): Promise<any>;
    findWinnableSeedAsync(mode: number, maxAttempts: number): Promise<any | null>;
    getNextSeedAsync(mode: number, preferWinnable?: boolean): Promise<{ seed: string; analysis: any } | null>;
  }

  interface SpiderProgression {
    createDefaultProgression(): any;
    recordGameResult(progression: any, result: any): any;
  }

  interface SpiderInteraction {
    classifyPointerAction(...args: any[]): any;
    classifyGestureDirection(...args: any[]): any;
    resolveCycledMove(...args: any[]): any;
    resolveCycledHint(...args: any[]): any;
    keyboardActionFromEvent(...args: any[]): any;
  }

  interface SpiderPreferencesSchema {
    createDefaultPreferences(): any;
    normalizePreferences(input: any): any;
    ALLOWED: any;
  }

  interface Window {
    spiderApi: SpiderApi;
    spiderEngine: SpiderEngine;
    spiderProgression: SpiderProgression;
    spiderInteraction: SpiderInteraction;
    spiderPreferencesSchema: SpiderPreferencesSchema;
  }
}

export {};
