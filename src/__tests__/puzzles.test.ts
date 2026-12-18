import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  CURATED_PUZZLES,
  evaluatePuzzleMove,
  updatePuzzleProgress,
} from '../chess/puzzles';
import { applyUciMoveOnFen } from '../chess/rules';

describe('Tactical Puzzles engine & Elo progression', () => {
  it('verifies all curated puzzles have valid FENs and 100% legal solution lines', () => {
    expect(CURATED_PUZZLES.length).toBeGreaterThanOrEqual(8);
    for (const puzzle of CURATED_PUZZLES) {
      let fen = puzzle.fen;
      const chess = new Chess(fen);
      expect(chess.turn()).toBe(puzzle.sideToMove);

      for (let i = 0; i < puzzle.solutionUci.length; i += 1) {
        const applied = applyUciMoveOnFen(fen, puzzle.solutionUci[i], i + 1);
        expect(applied, `Puzzle ${puzzle.id} step ${i} (${puzzle.solutionUci[i]})`).not.toBeNull();
        fen = applied!.fenAfter;
      }

      if (
        puzzle.themes.includes('Mate in 1') ||
        puzzle.themes.includes('Mate in 2') ||
        puzzle.themes.includes('Smothered Mate')
      ) {
        const finalChess = new Chess(fen);
        expect(
          finalChess.isCheckmate(),
          `Mate puzzle ${puzzle.id} should end in checkmate`,
        ).toBe(true);
      }
    }
  });

  it('validates single-move, multi-move continuation, wrong, and illegal puzzle moves', () => {
    // 1. Mate in 1 puzzle
    const mate1 = CURATED_PUZZLES[0];
    expect(evaluatePuzzleMove(mate1, mate1.fen, 0, 'd1d2').status).toBe('wrong');
    expect(evaluatePuzzleMove(mate1, mate1.fen, 0, 'e2e4').status).toBe('illegal');
    const solved = evaluatePuzzleMove(mate1, mate1.fen, 0, 'd1d8');
    expect(solved.status).toBe('solved');

    // 2. Multi-move Philidor Smothered Mate
    const smothered = CURATED_PUZZLES.find((p) => p.id === 'puz-philidor-smothered')!;
    const step1 = evaluatePuzzleMove(smothered, smothered.fen, 0, 'b3g8');
    expect(step1.status).toBe('continue');
    if (step1.status === 'continue') {
      expect(step1.replyUci).toBe('f8g8');
      expect(step1.nextStepIndex).toBe(2);
      const step2 = evaluatePuzzleMove(
        smothered,
        step1.afterReplyFen,
        step1.nextStepIndex,
        'h6f7',
      );
      expect(step2.status).toBe('solved');
    }
  });

  it('updates Elo rating, streak, and avoids double-awarding already solved puzzles', () => {
    const base = {
      rating: 1200,
      solvedIds: [],
      attemptedIds: [],
      streak: 0,
      bestStreak: 0,
    };
    const puzzle = CURATED_PUZZLES[4]; // rating 1340

    const afterWin = updatePuzzleProgress(base, puzzle, 'solved');
    expect(afterWin.rating).toBeGreaterThan(1200);
    expect(afterWin.solvedIds).toContain(puzzle.id);
    expect(afterWin.streak).toBe(1);
    expect(afterWin.bestStreak).toBe(1);

    // Solving same puzzle again should not inflate rating
    const repeatWin = updatePuzzleProgress(afterWin, puzzle, 'solved');
    expect(repeatWin.rating).toBe(afterWin.rating);

    // Failing an unsolved puzzle deducts rating and resets streak
    const other = CURATED_PUZZLES[0];
    const afterFail = updatePuzzleProgress(afterWin, other, 'failed');
    expect(afterFail.rating).toBeLessThan(afterWin.rating);
    expect(afterFail.streak).toBe(0);
    expect(afterFail.bestStreak).toBe(1);
  });
});
