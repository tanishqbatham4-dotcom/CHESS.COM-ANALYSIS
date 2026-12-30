export type Color = "white" | "black";

export interface PlayerStats {
  accuracy: number;
  counts: Record<string, number>;
  avgCpl: number;
}

export interface MoveAnalysis {
  san: string;
  uci: string;
  fen: string;
  evalBefore: number;
  evalAfter: number;
  bestMoveUci: string;
  bestMoveSan: string;
  classification: string;
  cpl: number;
  winChanceBefore: number;
  winChanceAfter: number;
  color: Color;
  moveNumber: number;
  isBook: boolean;
}

export interface GameInfo {
  white: string;
  black: string;
  result: string;
  date: string;
  timeControl: string;
  opening: string;
  whiteRating?: string;
  blackRating?: string;
  source: string;
}

export interface AnalyzedGame {
  info: GameInfo;
  moves: MoveAnalysis[];
  whiteStats: PlayerStats;
  blackStats: PlayerStats;
}

export const CLASSIFICATION_META: Record<string, { label: string; color: string }> = {
  brilliant: { label: "Brilliant", color: "#22d3ee" },
  great: { label: "Great", color: "#60a5fa" },
  best: { label: "Best", color: "#4ade80" },
  excellent: { label: "Excellent", color: "#4ade80" },
  good: { label: "Good", color: "#95b46a" },
  book: { label: "Book", color: "#b8a1e3" },
  inaccuracy: { label: "Inaccuracy", color: "#fbbf24" },
  mistake: { label: "Mistake", color: "#f97316" },
  miss: { label: "Miss", color: "#fb923c" },
  blunder: { label: "Blunder", color: "#ef4444" },
  forced: { label: "Forced", color: "#8b98a5" },
};
