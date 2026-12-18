import { Chess, type Move } from 'chess.js';
import type {
  EngineEvaluation,
  EngineLevelConfig,
  EngineLevelId,
  PieceType,
} from './types';

export const ENGINE_LEVELS: Record<EngineLevelId, EngineLevelConfig> = {
  beginner: {
    id: 'beginner',
    label: 'Beginner',
    eloLabel: '~900 ELO',
    depth: 1,
    randomnessCp: 95,
    description: 'Fast 1-ply lookahead with natural human-like inaccuracies.',
  },
  club: {
    id: 'club',
    label: 'Club',
    eloLabel: '~1450 ELO',
    depth: 2,
    randomnessCp: 18,
    description: '2-ply Alpha-Beta with quiescence capture search.',
  },
  tactical: {
    id: 'tactical',
    label: 'Tactical',
    eloLabel: '~1900 ELO',
    depth: 3,
    randomnessCp: 0,
    description: '3-ply Alpha-Beta + quiescence & MVV-LVA tactical search.',
  },
};

const MATE_SCORE = 100_000;
const MATE_THRESHOLD = 90_000;

const PIECE_VALUE_CP: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20_000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 .. rank 1 at index 7).
const PST_PAWN: readonly number[] = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  12, 12, 22, 32, 32, 22, 12, 12,
  6, 6, 12, 28, 28, 12, 6, 6,
  0, 0, 4, 24, 24, 4, 0, 0,
  5, -4, -8, 2, 2, -8, -4, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT: readonly number[] = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 12, 16, 16, 12, 0, -30,
  -30, 6, 16, 22, 22, 16, 6, -30,
  -30, 2, 16, 22, 22, 16, 2, -30,
  -30, 6, 12, 16, 16, 12, 6, -30,
  -40, -20, 0, 6, 6, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP: readonly number[] = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 8, 12, 12, 8, 0, -10,
  -10, 6, 8, 12, 12, 8, 6, -10,
  -10, 0, 12, 12, 12, 12, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK: readonly number[] = [
  0, 0, 2, 4, 4, 2, 0, 0,
  8, 12, 12, 12, 12, 12, 12, 8,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  -4, 0, 0, 0, 0, 0, 0, -4,
  0, 0, 2, 8, 8, 2, 0, 0,
];

const PST_QUEEN: readonly number[] = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 6, 6, 6, 6, 0, -10,
  -5, 0, 6, 6, 6, 6, 0, -5,
  0, 0, 6, 6, 6, 6, 0, -5,
  -10, 5, 6, 6, 6, 6, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING_MID: readonly number[] = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 32, 10, 0, 0, 10, 32, 20,
];

const PST_KING_END: readonly number[] = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

function getPstBonus(
  type: PieceType,
  color: 'w' | 'b',
  row: number,
  col: number,
  isEndgame: boolean,
): number {
  const r = color === 'w' ? row : 7 - row;
  const idx = r * 8 + col;
  switch (type) {
    case 'p':
      return PST_PAWN[idx] ?? 0;
    case 'n':
      return PST_KNIGHT[idx] ?? 0;
    case 'b':
      return PST_BISHOP[idx] ?? 0;
    case 'r':
      return PST_ROOK[idx] ?? 0;
    case 'q':
      return PST_QUEEN[idx] ?? 0;
    case 'k':
      return (isEndgame ? PST_KING_END[idx] : PST_KING_MID[idx]) ?? 0;
  }
}

/**
 * Static board evaluation in centipawns from White's perspective.
 */
export function evaluateBoardStatic(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -MATE_SCORE : MATE_SCORE;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  const board = chess.board();
  let whiteNonKing = 0;
  let blackNonKing = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const cell = board[r]?.[c];
      if (!cell || cell.type === 'k') continue;
      const val = PIECE_VALUE_CP[cell.type];
      if (cell.color === 'w') {
        whiteNonKing += val;
        if (cell.type === 'b') whiteBishops += 1;
      } else {
        blackNonKing += val;
        if (cell.type === 'b') blackBishops += 1;
      }
    }
  }

  const isEndgame = whiteNonKing + blackNonKing <= 2600;
  let score = 0;

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const cell = board[r]?.[c];
      if (!cell) continue;
      const pieceScore =
        PIECE_VALUE_CP[cell.type] + getPstBonus(cell.type, cell.color, r, c, isEndgame);
      score += cell.color === 'w' ? pieceScore : -pieceScore;
    }
  }

  // Bishop pair bonus
  if (whiteBishops >= 2) score += 30;
  if (blackBishops >= 2) score -= 30;

  // Small tempo bonus
  score += chess.turn() === 'w' ? 8 : -8;

  return score;
}

function scoreMoveForOrdering(move: Move): number {
  let score = 0;
  if (move.captured) {
    // MVV-LVA: prioritize high-value victim captured by low-value attacker
    score += 10 * PIECE_VALUE_CP[move.captured] - PIECE_VALUE_CP[move.piece] + 2000;
  }
  if (move.promotion) {
    score += PIECE_VALUE_CP[move.promotion] + 1500;
  }
  if (move.san.includes('+')) {
    score += 400;
  }
  if (move.san.includes('#')) {
    score += 50_000;
  }
  if (move.san === 'O-O' || move.san === 'O-O-O') {
    score += 120;
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => scoreMoveForOrdering(b) - scoreMoveForOrdering(a));
}

interface SearchContext {
  nodes: number;
  maxNodes: number;
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  ply: number,
  qDepth: number,
  ctx: SearchContext,
): number {
  ctx.nodes += 1;
  const sideSign = chess.turn() === 'w' ? 1 : -1;
  const standPat = sideSign * evaluateBoardStatic(chess);

  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (qDepth <= 0 || ctx.nodes >= ctx.maxNodes) return alpha;

  const tacticalMoves = orderMoves(
    chess
      .moves({ verbose: true })
      .filter((m) => Boolean(m.captured) || Boolean(m.promotion)),
  );

  for (const move of tacticalMoves) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, ply + 1, qDepth - 1, ctx);
    chess.undo();

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }

  return alpha;
}

interface NegamaxResult {
  readonly score: number;
  readonly pv: readonly Move[];
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  ctx: SearchContext,
): NegamaxResult {
  ctx.nodes += 1;

  if (chess.isCheckmate()) {
    return { score: -(MATE_SCORE - ply), pv: [] };
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return { score: 0, pv: [] };
  }

  if (depth <= 0 || ctx.nodes >= ctx.maxNodes) {
    const qScore = quiescence(chess, alpha, beta, ply, 3, ctx);
    return { score: qScore, pv: [] };
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) {
    return { score: 0, pv: [] };
  }

  let bestScore = -Infinity;
  let bestPv: readonly Move[] = [];
  let localAlpha = alpha;

  for (const move of moves) {
    chess.move(move);
    const child = negamax(chess, depth - 1, -beta, -localAlpha, ply + 1, ctx);
    chess.undo();

    const score = -child.score;
    if (score > bestScore) {
      bestScore = score;
      bestPv = [move, ...child.pv];
    }
    if (score > localAlpha) {
      localAlpha = score;
    }
    if (localAlpha >= beta) {
      break;
    }
  }

  return { score: bestScore, pv: bestPv };
}

export interface SearchOptions {
  readonly depth?: number;
  readonly level?: EngineLevelId;
  readonly maxNodes?: number;
  /** Deterministic seed or 0 for pure optimal search. */
  readonly randomnessCp?: number;
}

/**
 * Runs Minimax / Alpha-Beta search with Quiescence & MVV-LVA on a FEN position.
 * Returns centipawn score normalized to White's perspective (+ = White better).
 */
export function evaluatePosition(
  fen: string,
  options: SearchOptions = {},
): EngineEvaluation {
  const chess = new Chess(fen);
  const levelCfg = options.level ? ENGINE_LEVELS[options.level] : ENGINE_LEVELS.club;
  const depth = Math.max(1, Math.min(4, options.depth ?? levelCfg.depth));
  const maxNodes = options.maxNodes ?? (depth >= 3 ? 28_000 : 12_000);
  const randomnessCp = options.randomnessCp ?? 0;

  if (chess.isGameOver()) {
    const staticScore = evaluateBoardStatic(chess);
    const mateIn = chess.isCheckmate() ? (chess.turn() === 'w' ? -0 : 0) : null;
    return {
      scoreCp: staticScore,
      mateIn,
      bestMoveUci: null,
      bestMoveSan: null,
      pvSan: [],
      depth,
      nodes: 1,
      fen,
    };
  }

  const ctx: SearchContext = { nodes: 0, maxNodes };
  const moves = orderMoves(chess.moves({ verbose: true }));
  const sideSign = chess.turn() === 'w' ? 1 : -1;

  interface ScoredRoot {
    move: Move;
    scoreFromSide: number;
    pv: readonly Move[];
  }

  const scoredRoots: ScoredRoot[] = [];
  let alpha = -MATE_SCORE * 2;
  const beta = MATE_SCORE * 2;

  for (const move of moves) {
    chess.move(move);
    let scoreFromSide: number;
    let pvTail: readonly Move[] = [];

    if (chess.isCheckmate()) {
      scoreFromSide = MATE_SCORE - 1;
    } else if (chess.isDraw() || chess.isStalemate()) {
      scoreFromSide = 0;
    } else if (depth === 1) {
      scoreFromSide = -quiescence(chess, -beta, -alpha, 1, 2, ctx);
    } else {
      const child = negamax(chess, depth - 1, -beta, -alpha, 1, ctx);
      scoreFromSide = -child.score;
      pvTail = child.pv;
    }

    chess.undo();

    scoredRoots.push({
      move,
      scoreFromSide,
      pv: [move, ...pvTail],
    });

    if (scoreFromSide > alpha) {
      alpha = scoreFromSide;
    }
  }

  scoredRoots.sort((a, b) => b.scoreFromSide - a.scoreFromSide);

  let chosen = scoredRoots[0];
  if (randomnessCp > 0 && scoredRoots.length > 1 && chosen.scoreFromSide < MATE_THRESHOLD) {
    const topScore = chosen.scoreFromSide;
    const candidates = scoredRoots.filter((r) => topScore - r.scoreFromSide <= randomnessCp);
    if (candidates.length > 1) {
      const pickIndex = Math.floor(Math.random() * candidates.length);
      chosen = candidates[pickIndex] ?? chosen;
    }
  }

  const scoreWhiteCp = sideSign * chosen.scoreFromSide;
  let mateIn: number | null = null;
  if (Math.abs(scoreWhiteCp) >= MATE_THRESHOLD) {
    const pliesToMate = Math.max(1, MATE_SCORE - Math.abs(scoreWhiteCp));
    const movesToMate = Math.max(1, Math.ceil(pliesToMate / 2));
    mateIn = scoreWhiteCp > 0 ? movesToMate : -movesToMate;
  }

  const bestMove = chosen.move;
  return {
    scoreCp: scoreWhiteCp,
    mateIn,
    bestMoveUci: `${bestMove.from}${bestMove.to}${bestMove.promotion ?? ''}`,
    bestMoveSan: bestMove.san,
    pvSan: chosen.pv.slice(0, 6).map((m) => m.san),
    depth,
    nodes: ctx.nodes,
    fen,
  };
}

export function chooseEngineMove(fen: string, level: EngineLevelId): EngineEvaluation {
  const cfg = ENGINE_LEVELS[level];
  return evaluatePosition(fen, {
    level,
    depth: cfg.depth,
    randomnessCp: cfg.randomnessCp,
  });
}

export function formatEvalScore(evaluation: Pick<EngineEvaluation, 'scoreCp' | 'mateIn'>): string {
  if (evaluation.mateIn !== null) {
    if (evaluation.mateIn === 0) return '#';
    return evaluation.mateIn > 0 ? `+M${evaluation.mateIn}` : `-M${Math.abs(evaluation.mateIn)}`;
  }
  const pawns = evaluation.scoreCp / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
}

/**
 * Maps centipawn/mate evaluation to White's visual fill percentage (4% to 96%)
 * for the vertical evaluation bar using a smooth logistic curve.
 */
export function evalToWhitePercent(
  evaluation: Pick<EngineEvaluation, 'scoreCp' | 'mateIn'>,
): number {
  if (evaluation.mateIn !== null) {
    return evaluation.mateIn >= 0 ? 97 : 3;
  }
  const clampedCp = Math.max(-1200, Math.min(1200, evaluation.scoreCp));
  const winProb = 1 / (1 + Math.exp(-0.004 * clampedCp));
  return Math.round(Math.max(4, Math.min(96, winProb * 100)));
}
