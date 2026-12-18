import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  chooseEngineMove,
  evalToWhitePercent,
  evaluatePosition,
  formatEvalScore,
} from '../chess/engine';
import { INITIAL_FEN } from '../chess/rules';

describe('Local Alpha-Beta Chess Engine', () => {
  it('finds immediate Mate in 1 and reports positive mateIn score', () => {
    const mateIn1Fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
    const ev = evaluatePosition(mateIn1Fen, { depth: 2, randomnessCp: 0 });
    expect(ev.bestMoveUci).toBe('d1d8');
    expect(ev.bestMoveSan).toBe('Rd8#');
    expect(ev.mateIn).toBe(1);
    expect(formatEvalScore(ev)).toBe('+M1');
    expect(evalToWhitePercent(ev)).toBeGreaterThanOrEqual(95);
  });

  it('captures an undefended enemy queen and reflects strong material advantage', () => {
    const freeQueenFen = '4k3/8/8/3q4/8/8/3R4/4K3 w - - 0 1';
    const ev = evaluatePosition(freeQueenFen, { depth: 2, randomnessCp: 0 });
    expect(ev.bestMoveUci).toBe('d2d5');
    expect(ev.bestMoveSan).toBe('Rxd5');
    expect(ev.scoreCp).toBeGreaterThan(350);
  });

  it('evaluates starting position near balanced and distinguishes Black advantage', () => {
    const startEval = evaluatePosition(INITIAL_FEN, { depth: 2, randomnessCp: 0 });
    expect(Math.abs(startEval.scoreCp)).toBeLessThan(120);
    expect(startEval.bestMoveUci).not.toBeNull();
    expect(startEval.pvSan.length).toBeGreaterThan(0);

    // Black up a full queen
    const blackWinningFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNB1KBNR b KQkq - 0 1';
    const blackEval = evaluatePosition(blackWinningFen, { depth: 1, randomnessCp: 0 });
    expect(blackEval.scoreCp).toBeLessThan(-600);
    expect(evalToWhitePercent(blackEval)).toBeLessThan(20);
  });

  it('produces legal moves across Beginner, Club, and Tactical presets', () => {
    const position = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
    for (const level of ['beginner', 'club', 'tactical'] as const) {
      const ev = chooseEngineMove(position, level);
      expect(ev.bestMoveUci).toBeTruthy();
      expect(ev.bestMoveSan).toBeTruthy();
      const chess = new Chess(position);
      const applied = chess.move(ev.bestMoveSan!);
      expect(applied).not.toBeNull();
    }
  });
});
