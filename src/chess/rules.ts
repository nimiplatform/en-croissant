import { Chess, type Move, type Square } from 'chess.js';
import type {
  BoardThemeId,
  BoardThemeSpec,
  MoveRecord,
  PieceColor,
  PieceType,
  PromotionPiece,
} from './types';

export const INITIAL_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const BOARD_THEMES: Record<BoardThemeId, BoardThemeSpec> = {
  brown: {
    id: 'brown',
    label: 'Classic Brown',
    light: '#f0d9b5',
    dark: '#b58863',
    highlightLight: '#f6f682',
    highlightDark: '#bacb43',
    selected: 'rgba(20, 184, 166, 0.55)',
    coordLight: '#b58863',
    coordDark: '#f0d9b5',
  },
  green: {
    id: 'green',
    label: 'Tournament Green',
    light: '#eeeed2',
    dark: '#769656',
    highlightLight: '#f6f682',
    highlightDark: '#baca44',
    selected: 'rgba(14, 165, 233, 0.5)',
    coordLight: '#769656',
    coordDark: '#eeeed2',
  },
  walnut: {
    id: 'walnut',
    label: 'Warm Walnut',
    light: '#ead4b0',
    dark: '#96613d',
    highlightLight: '#f3d87d',
    highlightDark: '#c5a147',
    selected: 'rgba(34, 211, 238, 0.5)',
    coordLight: '#96613d',
    coordDark: '#ead4b0',
  },
  slate: {
    id: 'slate',
    label: 'Slate Blue',
    light: '#dee3e6',
    dark: '#8ca2ad',
    highlightLight: '#cde69c',
    highlightDark: '#9bc46c',
    selected: 'rgba(56, 189, 248, 0.55)',
    coordLight: '#6b828e',
    coordDark: '#dee3e6',
  },
};

export interface GameStatusInfo {
  readonly turn: PieceColor;
  readonly inCheck: boolean;
  readonly isGameOver: boolean;
  readonly isCheckmate: boolean;
  readonly isStalemate: boolean;
  readonly isThreefoldRepetition: boolean;
  readonly isInsufficientMaterial: boolean;
  readonly isFiftyMoveDraw: boolean;
  readonly isDraw: boolean;
  readonly winner: PieceColor | null;
  readonly result: '1-0' | '0-1' | '1/2-1/2' | '*';
  readonly label: string;
  readonly checkedKingSquare: string | null;
}

export interface MaterialBalance {
  /** Pieces captured BY White (black pieces removed from board). */
  readonly whiteCaptured: readonly PieceType[];
  /** Pieces captured BY Black (white pieces removed from board). */
  readonly blackCaptured: readonly PieceType[];
  /** Positive means White leads in material; negative means Black leads. */
  readonly advantage: number;
}

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const START_COUNTS: Record<PieceType, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
  k: 1,
};

const CAPTURE_ORDER: readonly PieceType[] = ['q', 'r', 'b', 'n', 'p'];

export function createChessFromFen(fen?: string): Chess {
  return fen ? new Chess(fen) : new Chess();
}

export function validateFenString(fen: string): { valid: boolean; error?: string } {
  const trimmed = fen.trim();
  if (!trimmed) return { valid: false, error: 'FEN string cannot be empty.' };
  try {
    new Chess(trimmed);
    return { valid: true };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid FEN notation.',
    };
  }
}

export function getCheckedKingSquare(chess: Chess): string | null {
  if (!chess.inCheck()) return null;
  const turn = chess.turn();
  const board = chess.board();
  for (let r = 0; r < 8; r += 1) {
    for (let f = 0; f < 8; f += 1) {
      const cell = board[r]?.[f];
      if (cell && cell.type === 'k' && cell.color === turn) {
        return cell.square;
      }
    }
  }
  return null;
}

export function getGameStatus(chess: Chess): GameStatusInfo {
  const turn = chess.turn();
  const inCheck = chess.inCheck();
  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isThreefoldRepetition = chess.isThreefoldRepetition();
  const isInsufficientMaterial = chess.isInsufficientMaterial();
  const isFiftyMoveDraw =
    typeof chess.isDrawByFiftyMoves === 'function' ? chess.isDrawByFiftyMoves() : false;
  const isDraw = chess.isDraw();
  const isGameOver = chess.isGameOver();

  let winner: PieceColor | null = null;
  let result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*';
  let label = turn === 'w' ? 'White to move' : 'Black to move';

  if (isCheckmate) {
    winner = turn === 'w' ? 'b' : 'w';
    result = winner === 'w' ? '1-0' : '0-1';
    label = `Checkmate — ${winner === 'w' ? 'White' : 'Black'} wins`;
  } else if (isStalemate) {
    result = '1/2-1/2';
    label = 'Draw — Stalemate';
  } else if (isThreefoldRepetition) {
    result = '1/2-1/2';
    label = 'Draw — Threefold repetition';
  } else if (isFiftyMoveDraw) {
    result = '1/2-1/2';
    label = 'Draw — 50-move rule';
  } else if (isInsufficientMaterial) {
    result = '1/2-1/2';
    label = 'Draw — Insufficient material';
  } else if (isDraw) {
    result = '1/2-1/2';
    label = 'Draw';
  } else if (inCheck) {
    label = `${turn === 'w' ? 'White' : 'Black'} to move (Check!)`;
  }

  return {
    turn,
    inCheck,
    isGameOver,
    isCheckmate,
    isStalemate,
    isThreefoldRepetition,
    isInsufficientMaterial,
    isFiftyMoveDraw,
    isDraw,
    winner,
    result,
    label,
    checkedKingSquare: getCheckedKingSquare(chess),
  };
}

export function computeMaterialBalance(fen: string): MaterialBalance {
  const chess = createChessFromFen(fen);
  const onBoard: Record<PieceColor, Record<PieceType, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };
  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      onBoard[cell.color][cell.type] += 1;
      if (cell.color === 'w') whiteMaterial += PIECE_VALUES[cell.type];
      else blackMaterial += PIECE_VALUES[cell.type];
    }
  }

  const whiteCaptured: PieceType[] = [];
  const blackCaptured: PieceType[] = [];

  for (const pt of CAPTURE_ORDER) {
    const missingBlack = Math.max(0, START_COUNTS[pt] - onBoard.b[pt]);
    for (let i = 0; i < missingBlack; i += 1) whiteCaptured.push(pt);

    const missingWhite = Math.max(0, START_COUNTS[pt] - onBoard.w[pt]);
    for (let i = 0; i < missingWhite; i += 1) blackCaptured.push(pt);
  }

  return {
    whiteCaptured,
    blackCaptured,
    advantage: whiteMaterial - blackMaterial,
  };
}

export function moveToUci(move: Pick<Move, 'from' | 'to' | 'promotion'>): string {
  return `${move.from}${move.to}${move.promotion ?? ''}`;
}

export function isPromotionMove(fen: string, from: string, to: string): boolean {
  const chess = createChessFromFen(fen);
  const legal = chess.moves({ square: from as Square, verbose: true });
  return legal.some((m) => m.to === to && Boolean(m.promotion));
}

export function getLegalDestinations(fen: string, square: string): readonly Move[] {
  const chess = createChessFromFen(fen);
  return chess.moves({ square: square as Square, verbose: true });
}

export function applySanMoves(
  sanMoves: readonly string[],
  startFen?: string,
): { readonly moves: readonly MoveRecord[]; readonly finalFen: string } {
  const chess = createChessFromFen(startFen);
  const records: MoveRecord[] = [];
  for (let i = 0; i < sanMoves.length; i += 1) {
    const applied = chess.move(sanMoves[i]);
    if (!applied) {
      throw new Error(`Illegal SAN move "${sanMoves[i]}" at ply ${i + 1}`);
    }
    records.push({
      ply: i + 1,
      san: applied.san,
      uci: moveToUci(applied),
      from: applied.from,
      to: applied.to,
      color: applied.color,
      piece: applied.piece,
      captured: applied.captured,
      promotion: applied.promotion as PromotionPiece | undefined,
      fenAfter: chess.fen(),
    });
  }
  return { moves: records, finalFen: chess.fen() };
}

export function applyMoveOnFen(
  fen: string,
  moveInput:
    | { readonly from: string; readonly to: string; readonly promotion?: PromotionPiece }
    | string,
  nextPly: number,
): MoveRecord | null {
  const chess = createChessFromFen(fen);
  try {
    const result = chess.move(moveInput);
    if (!result) return null;
    return {
      ply: nextPly,
      san: result.san,
      uci: moveToUci(result),
      from: result.from,
      to: result.to,
      color: result.color,
      piece: result.piece,
      captured: result.captured,
      promotion: result.promotion as PromotionPiece | undefined,
      fenAfter: chess.fen(),
    };
  } catch {
    return null;
  }
}

export function applyUciMoveOnFen(
  fen: string,
  uci: string,
  nextPly: number,
): MoveRecord | null {
  const trimmed = uci.trim().toLowerCase();
  if (trimmed.length < 4 || trimmed.length > 5) return null;
  const from = trimmed.slice(0, 2);
  const to = trimmed.slice(2, 4);
  const promotion = trimmed.length === 5 ? (trimmed[4] as PromotionPiece) : undefined;
  return applyMoveOnFen(fen, { from, to, promotion }, nextPly);
}

export function formatMoveText(moves: readonly string[], result: string = '*'): string {
  const tokens: string[] = [];
  for (let i = 0; i < moves.length; i += 1) {
    if (i % 2 === 0) {
      tokens.push(`${Math.floor(i / 2) + 1}. ${moves[i]}`);
    } else {
      tokens.push(moves[i]);
    }
  }
  if (result && result !== '*') {
    tokens.push(result);
  }
  return tokens.join(' ');
}

export interface PgnExportMeta {
  readonly event?: string;
  readonly site?: string;
  readonly date?: string;
  readonly white?: string;
  readonly black?: string;
  readonly result?: '1-0' | '0-1' | '1/2-1/2' | '*';
  readonly eco?: string;
  readonly openingName?: string;
  readonly startFen?: string;
  readonly coachSummary?: string;
}

export function buildPgnString(
  moves: readonly string[],
  meta: PgnExportMeta = {},
): string {
  const result = meta.result ?? '*';
  const headers: string[] = [
    `[Event "${meta.event || 'Casual Game'}"]`,
    `[Site "${meta.site || 'En Croissant'}"]`,
    `[Date "${meta.date || new Date().toISOString().slice(0, 10).replace(/-/g, '.')}"]`,
    `[White "${meta.white || 'White'}"]`,
    `[Black "${meta.black || 'Black'}"]`,
    `[Result "${result}"]`,
  ];
  if (meta.eco) headers.push(`[ECO "${meta.eco}"]`);
  if (meta.openingName) headers.push(`[Opening "${meta.openingName}"]`);
  if (meta.startFen && meta.startFen !== INITIAL_FEN) {
    headers.push('[SetUp "1"]');
    headers.push(`[FEN "${meta.startFen}"]`);
  }

  const body = formatMoveText(moves, result);
  const comment = meta.coachSummary
    ? ` { Coach Note: ${meta.coachSummary.replace(/[{}]/g, '')} }`
    : '';
  return `${headers.join('\n')}\n\n${body}${comment}\n`;
}

export interface ParsedPgnResult {
  readonly headers: Record<string, string>;
  readonly moves: readonly string[];
  readonly startFen?: string;
  readonly finalFen: string;
  readonly result: '1-0' | '0-1' | '1/2-1/2' | '*';
  readonly pgn: string;
}

export function parsePgnString(rawPgn: string): ParsedPgnResult {
  const trimmed = rawPgn.trim();
  if (!trimmed) {
    throw new Error('PGN input is empty.');
  }
  const chess = new Chess();
  chess.loadPgn(trimmed);
  const rawHeaders = chess.getHeaders();
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawHeaders)) {
    if (typeof v === 'string') headers[k] = v;
  }

  const startFen = headers.FEN && headers.FEN !== INITIAL_FEN ? headers.FEN : undefined;
  const moves = chess.history();
  const rawResult = headers.Result;
  const result: '1-0' | '0-1' | '1/2-1/2' | '*' =
    rawResult === '1-0' || rawResult === '0-1' || rawResult === '1/2-1/2'
      ? rawResult
      : getGameStatus(chess).result;

  return {
    headers,
    moves,
    startFen,
    finalFen: chess.fen(),
    result,
    pgn: buildPgnString(moves, {
      event: headers.Event,
      site: headers.Site,
      date: headers.Date,
      white: headers.White,
      black: headers.Black,
      result,
      eco: headers.ECO,
      openingName: headers.Opening,
      startFen,
    }),
  };
}

export function buildChessHistoryForFen(
  moves: readonly MoveRecord[],
  plyIndex: number,
  startFen?: string,
): Chess {
  const chess = createChessFromFen(startFen);
  const limit = Math.max(0, Math.min(plyIndex, moves.length));
  for (let i = 0; i < limit; i += 1) {
    chess.move(moves[i].san);
  }
  return chess;
}
