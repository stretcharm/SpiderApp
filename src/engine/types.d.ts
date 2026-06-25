// Core engine types for gradual TypeScript migration and editor tooling

export type Suit = "S" | "H" | "C" | "D";

export interface Card {
  id: string;
  suit: Suit;
  rank: number;
}

export interface Column {
  down: Card[];
  up: Card[];
}

export type GameStatus = "in_progress" | "won" | "lost";

export interface GameState {
  mode: number;
  seed: string;
  columns: Column[];
  stockDeals: Card[][];
  completedRuns: number;
  completedRunCards: Card[];
  score: number;
  moves: number;
  status: GameStatus;
  commandSequence: number;
  commandLog: any[];
}

export type MoveCommand = {
  type: "MOVE";
  sourceColumn: number;
  startIndex: number;
  targetColumn: number;
};

export type DealStockCommand = { type: "DEAL_STOCK" };

export type Command = MoveCommand | DealStockCommand;

export interface ApplyCommandResult {
  state: GameState;
  logEntry: any;
}

export type RankedMove = MoveCommand & { rankScore: number };

export type WinnabilityStatus = "likely_winnable" | "uncertain" | "likely_unwinnable";

export interface WinnabilityResult {
  status: WinnabilityStatus;
  runsCompleted: number;
  difficulty: string;
  score: number;
  winRate: number;
}
