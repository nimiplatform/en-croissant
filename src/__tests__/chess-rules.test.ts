import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { detectOpeningFromMoves, STARTER_OPENINGS } from '../chess/openings';
import {
  applyMoveOnFen,
  applySanMoves,
  buildPgnString,
  computeMaterialBalance,
  getGameStatus,
  INITIAL_FEN,
  parsePgnString,
  validateFenString,
} from '../chess/rules';
import { SEEDED_CLASSIC_GAMES } from '../chess/starter-games';

describe('Chess rules, PGN/FEN roundtrip & seeded content', () => {
  it('supports castling, en passant, and pawn promotion cleanly via chess.js', () => {
    // 1. Castling (kingside)
    const castleFen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
    const castleMove = applyMoveOnFen(castleFen, { from: 'e1', to: 'g1' }, 1);
    expect(castleMove?.san).toBe('O-O');
    expect(castleMove?.fenAfter).toContain('R4RK1');

    // 2. En passant capture
    const epFen = 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3';
    const epMove = applyMoveOnFen(epFen, { from: 'e5', to: 'f6' }, 5);
    expect(epMove?.san).toBe('exf6');
    expect(epMove?.captured).toBe('p');

    // 3. Pawn promotion to queen and knight
    const promoFen = '8/4P2k/8/8/8/8/8/4K3 w - - 0 1';
    const promoQ = applyMoveOnFen(promoFen, { from: 'e7', to: 'e8', promotion: 'q' }, 1);
    expect(promoQ?.san).toBe('e8=Q');
    expect(promoQ?.promotion).toBe('q');

    const promoN = applyMoveOnFen(promoFen, { from: 'e7', to: 'e8', promotion: 'n' }, 1);
    expect(promoN?.san).toBe('e8=N');
  });

  it('detects checkmate, stalemate, threefold repetition, and 50-move draw', () => {
    // Checkmate (Scholar's Mate)
    const mateChess = new Chess();
    for (const san of ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#']) {
      mateChess.move(san);
    }
    const mateStatus = getGameStatus(mateChess);
    expect(mateStatus.isCheckmate).toBe(true);
    expect(mateStatus.winner).toBe('w');
    expect(mateStatus.result).toBe('1-0');

    // Stalemate
    const staleChess = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    const staleStatus = getGameStatus(staleChess);
    expect(staleStatus.isStalemate).toBe(true);
    expect(staleStatus.isDraw).toBe(true);
    expect(staleStatus.result).toBe('1/2-1/2');

    // Threefold repetition
    const repChess = new Chess();
    for (const san of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) {
      repChess.move(san);
    }
    const repStatus = getGameStatus(repChess);
    expect(repStatus.isThreefoldRepetition).toBe(true);
    expect(repStatus.isDraw).toBe(true);

    // 50-move draw (halfmove clock = 100)
    const fiftyChess = new Chess('8/8/8/4k3/8/8/4R3/4K3 w - - 100 60');
    const fiftyStatus = getGameStatus(fiftyChess);
    expect(fiftyStatus.isFiftyMoveDraw).toBe(true);
    expect(fiftyStatus.isDraw).toBe(true);
  });

  it('roundtrips PGN export/import and validates FEN strings strictly', () => {
    const sampleMoves = ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'];
    const pgn = buildPgnString(sampleMoves, {
      event: 'Najdorf Study',
      white: 'Kasparov',
      black: 'Fischer',
      result: '*',
      eco: 'B90',
      openingName: 'Sicilian Defense: Najdorf Variation',
    });

    const parsed = parsePgnString(pgn);
    expect(parsed.moves).toEqual(sampleMoves);
    expect(parsed.headers.White).toBe('Kasparov');
    expect(parsed.headers.ECO).toBe('B90');

    expect(validateFenString(INITIAL_FEN).valid).toBe(true);
    expect(validateFenString(parsed.finalFen).valid).toBe(true);
    expect(validateFenString('not-a-fen').valid).toBe(false);

    const balance = computeMaterialBalance(parsed.finalFen);
    expect(balance.advantage).toBe(0);
    expect(balance.whiteCaptured).toEqual(['p']);
    expect(balance.blackCaptured).toEqual(['p']);
  });

  it('verifies all 4 seeded Grandmaster games are 100% legal through chess.js', () => {
    expect(SEEDED_CLASSIC_GAMES.length).toBeGreaterThanOrEqual(4);
    for (const game of SEEDED_CLASSIC_GAMES) {
      const { moves, finalFen } = applySanMoves(game.moves, game.startFen);
      expect(moves.length).toBe(game.moves.length);
      expect(validateFenString(finalFen).valid).toBe(true);

      const reparsed = parsePgnString(game.pgn);
      expect(reparsed.moves).toEqual(game.moves);
    }
  });

  it('verifies all starter ECO openings and live ECO prefix detection', () => {
    expect(STARTER_OPENINGS.length).toBeGreaterThanOrEqual(5);
    for (const op of STARTER_OPENINGS) {
      const detected = detectOpeningFromMoves(op.moves);
      expect(detected).not.toBeNull();
      expect(detected?.eco).toBe(op.eco);
      expect(validateFenString(op.fen).valid).toBe(true);
    }
  });
});
