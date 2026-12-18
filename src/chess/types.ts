export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type BoardThemeId = 'brown' | 'green' | 'walnut' | 'slate';

export interface BoardThemeSpec {
  readonly id: BoardThemeId;
  readonly label: string;
  readonly light: string;
  readonly dark: string;
  readonly highlightLight: string;
  readonly highlightDark: string;
  readonly selected: string;
  readonly coordLight: string;
  readonly coordDark: string;
}

export type EngineLevelId = 'beginner' | 'club' | 'tactical';

export interface EngineLevelConfig {
  readonly id: EngineLevelId;
  readonly label: string;
  readonly eloLabel: string;
  readonly depth: number;
  readonly randomnessCp: number;
  readonly description: string;
}

export type PlayMode = 'analysis' | 'vs-engine';

export interface MoveRecord {
  readonly ply: number; // 1-indexed ply
  readonly san: string;
  readonly uci: string;
  readonly from: string;
  readonly to: string;
  readonly color: PieceColor;
  readonly piece: PieceType;
  readonly captured?: PieceType;
  readonly promotion?: PromotionPiece;
  readonly fenAfter: string;
}

export interface VariationBranch {
  readonly id: string;
  readonly branchPly: number; // mainline ply from which this variation starts (0 = from startFen)
  readonly label: string;
  readonly startFen: string;
  readonly moves: readonly MoveRecord[];
}

export interface CoachNote {
  readonly id: string;
  readonly createdAt: string;
  readonly fen: string;
  readonly ply: number;
  readonly title: string;
  readonly summary: string;
  readonly mode: 'position' | 'opening';
  readonly fullText: string;
}

export interface GameRecord {
  readonly id: string;
  readonly title: string;
  readonly event: string;
  readonly site: string;
  readonly date: string;
  readonly white: string;
  readonly black: string;
  readonly whiteElo?: number;
  readonly blackElo?: number;
  readonly result: '1-0' | '0-1' | '1/2-1/2' | '*';
  readonly eco: string;
  readonly openingName: string;
  readonly startFen?: string;
  readonly pgn: string;
  readonly moves: readonly string[]; // SAN moves
  readonly isSeeded: boolean;
  readonly description?: string;
  readonly coachNotes: readonly CoachNote[];
  readonly updatedAt: string;
}

export interface OpeningEntry {
  readonly eco: string;
  readonly name: string;
  readonly side: 'White' | 'Black';
  readonly moves: readonly string[]; // SAN moves
  readonly fen: string;
  readonly summary: string;
  readonly keyPlans: readonly string[];
  readonly keyTrap: string;
}

export type PuzzleTheme =
  | 'Mate in 1'
  | 'Mate in 2'
  | 'Fork'
  | 'Pin'
  | 'Skewer'
  | 'Back-Rank'
  | 'Discovered Attack'
  | 'Smothered Mate';

export interface PuzzleItem {
  readonly id: string;
  readonly title: string;
  readonly rating: number;
  readonly themes: readonly PuzzleTheme[];
  readonly fen: string;
  readonly sideToMove: PieceColor;
  /** Solution moves in UCI format (e.g., ['d1d8', 'a8d8', 'e1e8'] or single move ['f7f8q']) */
  readonly solutionUci: readonly string[];
  readonly hintText: string;
  readonly explanation: string;
}

export interface PuzzleProgress {
  readonly rating: number;
  readonly solvedIds: readonly string[];
  readonly attemptedIds: readonly string[];
  readonly streak: number;
  readonly bestStreak: number;
}

export interface EngineEvaluation {
  /** Evaluation in centipawns from White's perspective (+ = White better, - = Black better). */
  readonly scoreCp: number;
  /** If mate is found, positive = White mates in N, negative = Black mates in N. */
  readonly mateIn: number | null;
  readonly bestMoveUci: string | null;
  readonly bestMoveSan: string | null;
  readonly pvSan: readonly string[];
  readonly depth: number;
  readonly nodes: number;
  readonly fen: string;
}

export interface BoardArrow {
  readonly from: string;
  readonly to: string;
  readonly color?: string;
}

export interface WorkspacePreferences {
  readonly boardTheme: BoardThemeId;
  readonly colorScheme: 'auto' | 'dark' | 'light';
  readonly engineEnabled: boolean;
  readonly showBestMoveArrow: boolean;
  readonly engineLevel: EngineLevelId;
}

export interface EnCroissantWorkspace {
  readonly version: number;
  readonly games: readonly GameRecord[];
  readonly bookmarkedOpenings: readonly string[]; // ECO codes
  readonly puzzleProgress: PuzzleProgress;
  readonly preferences: WorkspacePreferences;
}
