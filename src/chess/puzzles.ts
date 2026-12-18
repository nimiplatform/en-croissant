import { applyUciMoveOnFen } from './rules';
import type { PuzzleItem, PuzzleProgress, PuzzleTheme } from './types';

export const PUZZLE_THEMES: readonly PuzzleTheme[] = [
  'Mate in 1',
  'Mate in 2',
  'Fork',
  'Pin',
  'Skewer',
  'Back-Rank',
  'Discovered Attack',
  'Smothered Mate',
];

export const CURATED_PUZZLES: readonly PuzzleItem[] = [
  {
    id: 'puz-back-rank-1',
    title: 'Corridor Back-Rank Mate',
    rating: 950,
    themes: ['Mate in 1', 'Back-Rank'],
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    sideToMove: 'w',
    solutionUci: ['d1d8'],
    hintText:
      "Black's pawns trap the king on the 8th rank. Slide your rook all the way to the back rank.",
    explanation:
      '1. Rd8# delivers an immediate back-rank checkmate because the g8 king is boxed in by f7, g7, and h7.',
  },
  {
    id: 'puz-knight-fork-royal',
    title: 'Royal Knight Fork',
    rating: 1100,
    themes: ['Fork'],
    fen: 'q3k3/5ppp/8/1N6/8/8/5PPP/6K1 w - - 0 1',
    sideToMove: 'w',
    solutionUci: ['b5c7', 'e8d7', 'c7a8'],
    hintText:
      'Look for a checking knight jump that simultaneously attacks the Black king and queen.',
    explanation:
      '1. Nc7+ forks the e8 king and a8 queen! After 1...Kd7, 2. Nxa8 wins the queen cleanly.',
  },
  {
    id: 'puz-diagonal-pin',
    title: 'Absolute Diagonal Pin',
    rating: 1180,
    themes: ['Pin'],
    fen: '6k1/6pp/4q3/8/8/1P1B4/5PPP/6K1 w - - 0 1',
    sideToMove: 'w',
    solutionUci: ['d3c4', 'e6c4', 'b3c4'],
    hintText:
      "Notice the Black queen and king share the a2-g8 diagonal. Use your pawn-supported bishop to pin the queen.",
    explanation:
      '1. Bc4 pins Black’s queen on e6 to the g8 king while supported by the b3 pawn. After 1...Qxc4 2. bxc4, White wins the queen for a bishop.',
  },
  {
    id: 'puz-rook-skewer',
    title: '8th-Rank Rook Skewer',
    rating: 1240,
    themes: ['Skewer'],
    fen: '2k4r/2p2ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
    sideToMove: 'w',
    solutionUci: ['a1a8', 'c8d7', 'a8h8'],
    hintText:
      'The Black king and h8 rook are aligned on the 8th rank. Check from behind the king!',
    explanation:
      '1. Ra8+ skewers the c8 king to the undefended h8 rook. Once the king moves (1...Kd7), 2. Rxh8 wins a full rook.',
  },
  {
    id: 'puz-opera-mate-in-2',
    title: 'Opera House Queen Sacrifice',
    rating: 1340,
    themes: ['Mate in 2', 'Back-Rank'],
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
    sideToMove: 'w',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
    hintText:
      'Channel Paul Morphy! Deflect the d7 knight from guarding d8 while your g5 bishop covers both e7 and d8.',
    explanation:
      '1. Qb8+!! forces 1...Nxb8, deflecting the knight so 2. Rd8# (supported by Bg5!) completes the immortal Opera Game checkmate.',
  },
  {
    id: 'puz-queen-corridor-m2',
    title: 'Back-Rank Deflection',
    rating: 1400,
    themes: ['Mate in 2', 'Back-Rank'],
    fen: 'r5k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1',
    sideToMove: 'w',
    solutionUci: ['d2d8', 'a8d8', 'd1d8'],
    hintText:
      'Black’s a8 rook is overloaded defending the back rank. Sacrifice the queen on d8!',
    explanation:
      '1. Qd8+! forces 1...Rxd8, allowing 2. Rxd8# for a clean battery checkmate.',
  },
  {
    id: 'puz-discovered-attack',
    title: 'Discovered Check Queen Win',
    rating: 1520,
    themes: ['Discovered Attack'],
    fen: '6k1/pp3ppp/3q4/3B4/8/8/5PPP/3Q2K1 w - - 0 1',
    sideToMove: 'w',
    solutionUci: ['d5f7', 'g8f7', 'd1d6'],
    hintText:
      'Your d5 bishop masks your queen’s attack on d6. Move the bishop with check!',
    explanation:
      '1. Bxf7+! checks the Black king while uncovering White’s queen against the undefended d6 queen. After 1...Kxf7, 2. Qxd6 wins the queen.',
  },
  {
    id: 'puz-philidor-smothered',
    title: "Philidor's Legacy Smothered Mate",
    rating: 1680,
    themes: ['Smothered Mate', 'Mate in 2'],
    fen: '5r1k/6pp/7N/8/8/1Q6/5PPP/6K1 w - - 0 1',
    sideToMove: 'w',
    solutionUci: ['b3g8', 'f8g8', 'h6f7'],
    hintText:
      'Force Black’s rook to occupy the g8 escape square so your knight can deliver mate on f7.',
    explanation:
      '1. Qg8+!! Rxg8 (forced because Nh6 protects g8) 2. Nf7# delivers Philidor’s immortal smothered checkmate!',
  },
];

export type PuzzleMoveCheckResult =
  | {
      readonly status: 'solved';
      readonly playerFen: string;
      readonly playerSan: string;
    }
  | {
      readonly status: 'continue';
      readonly playerFen: string;
      readonly playerSan: string;
      readonly replyUci: string;
      readonly replySan: string;
      readonly afterReplyFen: string;
      readonly nextStepIndex: number;
    }
  | {
      readonly status: 'wrong';
      readonly attemptedSan: string;
    }
  | {
      readonly status: 'illegal';
    };

/**
 * Validates a user's candidate UCI move against the current puzzle step.
 * If correct and more moves remain, automatically applies the opponent's forced reply.
 */
export function evaluatePuzzleMove(
  puzzle: PuzzleItem,
  currentFen: string,
  stepIndex: number,
  candidateUci: string,
): PuzzleMoveCheckResult {
  const normalized = candidateUci.trim().toLowerCase();
  const applied = applyUciMoveOnFen(currentFen, normalized, stepIndex + 1);
  if (!applied) {
    return { status: 'illegal' };
  }

  const expected = puzzle.solutionUci[stepIndex]?.toLowerCase();
  if (!expected || normalized !== expected) {
    return { status: 'wrong', attemptedSan: applied.san };
  }

  const nextIndex = stepIndex + 1;
  if (nextIndex >= puzzle.solutionUci.length) {
    return {
      status: 'solved',
      playerFen: applied.fenAfter,
      playerSan: applied.san,
    };
  }

  const replyUci = puzzle.solutionUci[nextIndex];
  const replyApplied = applyUciMoveOnFen(applied.fenAfter, replyUci, nextIndex + 1);
  if (!replyApplied) {
    return {
      status: 'solved',
      playerFen: applied.fenAfter,
      playerSan: applied.san,
    };
  }

  return {
    status: 'continue',
    playerFen: applied.fenAfter,
    playerSan: applied.san,
    replyUci: replyApplied.uci,
    replySan: replyApplied.san,
    afterReplyFen: replyApplied.fenAfter,
    nextStepIndex: nextIndex + 1,
  };
}

/**
 * Standard Elo rating update for puzzle completion or failure.
 */
export function updatePuzzleProgress(
  prev: PuzzleProgress,
  puzzle: PuzzleItem,
  outcome: 'solved' | 'failed',
): PuzzleProgress {
  const alreadySolved = prev.solvedIds.includes(puzzle.id);
  const attemptedIds = prev.attemptedIds.includes(puzzle.id)
    ? prev.attemptedIds
    : [...prev.attemptedIds, puzzle.id];

  const kFactor = 28;
  const expectedScore = 1 / (1 + Math.pow(10, (puzzle.rating - prev.rating) / 400));

  if (outcome === 'solved') {
    const solvedIds = alreadySolved ? prev.solvedIds : [...prev.solvedIds, puzzle.id];
    const delta = alreadySolved ? 0 : Math.max(6, Math.round(kFactor * (1 - expectedScore)));
    const nextStreak = alreadySolved ? prev.streak : prev.streak + 1;
    return {
      rating: prev.rating + delta,
      solvedIds,
      attemptedIds,
      streak: nextStreak,
      bestStreak: Math.max(prev.bestStreak, nextStreak),
    };
  }

  const penalty = alreadySolved ? 0 : Math.max(6, Math.round(kFactor * expectedScore));
  return {
    rating: Math.max(600, prev.rating - penalty),
    solvedIds: prev.solvedIds,
    attemptedIds,
    streak: 0,
    bestStreak: prev.bestStreak,
  };
}
