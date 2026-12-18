import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Compass,
  Eye,
  Flame,
  Lightbulb,
  RotateCcw,
  Trophy,
  XCircle,
} from 'lucide-react';
import {
  CURATED_PUZZLES,
  evaluatePuzzleMove,
  PUZZLE_THEMES,
} from '../chess/puzzles';
import { applyUciMoveOnFen } from '../chess/rules';
import type {
  BoardArrow,
  BoardThemeId,
  PromotionPiece,
  PuzzleItem,
  PuzzleProgress,
  PuzzleTheme,
} from '../chess/types';
import { ChessboardSvg } from './ChessboardSvg';

interface PuzzlesWorkspaceProps {
  readonly progress: PuzzleProgress;
  readonly boardTheme: BoardThemeId;
  readonly onRecordOutcome: (puzzle: PuzzleItem, outcome: 'solved' | 'failed') => void;
  readonly onResetProgress: () => void;
  readonly onOpenInAnalysis: (fen: string, title: string) => void;
}

export function PuzzlesWorkspace({
  progress,
  boardTheme,
  onRecordOutcome,
  onResetProgress,
  onOpenInAnalysis,
}: PuzzlesWorkspaceProps) {
  const [selectedTheme, setSelectedTheme] = useState<PuzzleTheme | 'All'>('All');
  const [activePuzzleId, setActivePuzzleId] = useState<string>(CURATED_PUZZLES[0].id);

  const filteredPuzzles = useMemo(
    () =>
      selectedTheme === 'All'
        ? CURATED_PUZZLES
        : CURATED_PUZZLES.filter((p) => p.themes.includes(selectedTheme)),
    [selectedTheme],
  );

  const puzzle = useMemo(
    () =>
      CURATED_PUZZLES.find((p) => p.id === activePuzzleId) ??
      filteredPuzzles[0] ??
      CURATED_PUZZLES[0],
    [activePuzzleId, filteredPuzzles],
  );

  const [fen, setFen] = useState(puzzle.fen);
  const [stepIndex, setStepIndex] = useState(0);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<'playing' | 'wrong' | 'solved' | 'revealed'>('playing');
  const [feedback, setFeedback] = useState<string>(
    `${puzzle.sideToMove === 'w' ? 'White' : 'Black'} to move — find the strongest tactical blow!`,
  );
  const [hintLevel, setHintLevel] = useState<0 | 1 | 2>(0);
  const [recordedFailureForAttempt, setRecordedFailureForAttempt] = useState(false);

  // Reset puzzle board when switching puzzles.
  useEffect(() => {
    setFen(puzzle.fen);
    setStepIndex(0);
    setLastMove(null);
    setStatus('playing');
    setFeedback(
      `${puzzle.sideToMove === 'w' ? 'White' : 'Black'} to move — find the strongest tactical blow!`,
    );
    setHintLevel(0);
    setRecordedFailureForAttempt(false);
  }, [puzzle]);

  const handleRetry = () => {
    setFen(puzzle.fen);
    setStepIndex(0);
    setLastMove(null);
    setStatus('playing');
    setFeedback(
      `${puzzle.sideToMove === 'w' ? 'White' : 'Black'} to move — try the tactical motif again.`,
    );
    setHintLevel(0);
  };

  const handleMove = (move: {
    readonly from: string;
    readonly to: string;
    readonly promotion?: PromotionPiece;
  }) => {
    if (status === 'solved' || status === 'revealed') return;
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
    const result = evaluatePuzzleMove(puzzle, fen, stepIndex, uci);

    if (result.status === 'illegal') return;

    if (result.status === 'wrong') {
      setStatus('wrong');
      setFeedback(`${result.attemptedSan} misses the winning tactic. Try another candidate move!`);
      if (!recordedFailureForAttempt) {
        setRecordedFailureForAttempt(true);
        onRecordOutcome(puzzle, 'failed');
      }
      return;
    }

    if (result.status === 'solved') {
      setFen(result.playerFen);
      setLastMove({ from: move.from, to: move.to });
      setStatus('solved');
      setHintLevel(0);
      setFeedback(`Brilliant! ${result.playerSan} solves "${puzzle.title}". ${puzzle.explanation}`);
      onRecordOutcome(puzzle, 'solved');
      return;
    }

    // Multi-move continuation: show player's move and opponent's forced reply.
    setFen(result.afterReplyFen);
    setStepIndex(result.nextStepIndex);
    setLastMove({
      from: result.replyUci.slice(0, 2),
      to: result.replyUci.slice(2, 4),
    });
    setStatus('playing');
    setHintLevel(0);
    setFeedback(
      `Good move (${result.playerSan})! Opponent replied ${result.replySan}. Finish the tactic!`,
    );
  };

  const handleShowSolution = () => {
    let cursorFen = puzzle.fen;
    let last: { from: string; to: string } | null = null;
    for (let i = 0; i < puzzle.solutionUci.length; i += 1) {
      const applied = applyUciMoveOnFen(cursorFen, puzzle.solutionUci[i], i + 1);
      if (!applied) break;
      cursorFen = applied.fenAfter;
      last = { from: applied.from, to: applied.to };
    }
    setFen(cursorFen);
    setLastMove(last);
    setStatus('revealed');
    setHintLevel(0);
    setFeedback(puzzle.explanation);
  };

  const handleNextPuzzle = () => {
    const list = filteredPuzzles.length > 0 ? filteredPuzzles : CURATED_PUZZLES;
    const idx = list.findIndex((p) => p.id === puzzle.id);
    const next = list[(idx + 1) % list.length];
    if (next) setActivePuzzleId(next.id);
  };

  const expectedUci = puzzle.solutionUci[stepIndex] ?? null;
  const hintSquare = hintLevel >= 1 && expectedUci ? expectedUci.slice(0, 2) : null;
  const hintArrows: readonly BoardArrow[] =
    hintLevel >= 2 && expectedUci && expectedUci.length >= 4
      ? [
          {
            from: expectedUci.slice(0, 2),
            to: expectedUci.slice(2, 4),
            color: 'rgba(245, 158, 11, 0.85)',
          },
        ]
      : [];

  return (
    <div className="mx-auto grid w-full max-w-[1380px] grid-cols-1 gap-5 px-4 py-4 lg:grid-cols-[minmax(0,620px)_minmax(340px,1fr)]">
      {/* LEFT: Interactive Puzzle Board */}
      <div className="space-y-3">
        <ChessboardSvg
          fen={fen}
          orientation={puzzle.sideToMove}
          themeId={boardTheme}
          lastMove={lastMove}
          hintSquare={hintSquare}
          arrows={hintArrows}
          interactive={status === 'playing' || status === 'wrong'}
          allowedColor={puzzle.sideToMove}
          testId="chess-board"
          onMove={handleMove}
        />

        {/* Feedback Banner */}
        <div
          data-testid="puzzle-feedback"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
            status === 'solved'
              ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : status === 'wrong'
                ? 'border-red-500/35 bg-red-500/12 text-red-700 dark:text-red-300'
                : 'ec-card text-[var(--text-secondary)]'
          }`}
        >
          {status === 'solved' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : status === 'wrong' ? (
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <Compass className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" />
          )}
          <span>{feedback}</span>
        </div>
      </div>

      {/* RIGHT: Elo Tracker + Puzzle Controls + Curated Catalog */}
      <div className="space-y-3.5">
        {/* Elo Rating & Streak Card */}
        <div className="ec-card grid grid-cols-3 gap-2 p-4 text-center">
          <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5">
            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
              <Trophy className="h-3 w-3 text-[var(--gold)]" />
              Puzzle Elo
            </div>
            <div
              data-testid="puzzle-elo-rating"
              className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]"
            >
              {progress.rating}
            </div>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5">
            <div className="text-[10px] font-semibold uppercase text-[var(--text-muted)]">
              Solved
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--accent-text)]">
              {progress.solvedIds.length}/{CURATED_PUZZLES.length}
            </div>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5">
            <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase text-[var(--text-muted)]">
              <Flame className="h-3 w-3 text-amber-500" />
              Streak
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
              {progress.streak}
            </div>
          </div>
        </div>

        {/* Active Puzzle Details & Actions */}
        <div className="ec-card space-y-3 p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                {puzzle.title}
              </h2>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {puzzle.themes.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </div>
            <span className="shrink-0 rounded-lg border bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs font-bold tabular-nums text-[var(--gold)]">
              {puzzle.rating}
            </span>
          </div>

          {hintLevel >= 1 ? (
            <div className="rounded-lg border border-amber-500/25 bg-[var(--gold-soft)] px-3 py-2 text-xs text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Hint: </strong>
              {puzzle.hintText}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setHintLevel((prev) => (prev === 0 ? 1 : 2))}
              disabled={status === 'solved' || status === 'revealed'}
              className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
              {hintLevel === 0 ? 'Hint' : 'Show Move Arrow'}
            </button>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={handleShowSolution}
              className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Eye className="h-3.5 w-3.5" />
              Solution
            </button>
            <button
              type="button"
              onClick={handleNextPuzzle}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] dark:text-[#042f2c]"
            >
              Next Puzzle
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center justify-between border-t pt-2.5 text-xs">
            <button
              type="button"
              onClick={() => onOpenInAnalysis(puzzle.fen, `Puzzle: ${puzzle.title}`)}
              className="font-semibold text-[var(--accent-text)] hover:underline"
            >
              Open Position in Analysis Board →
            </button>
            {progress.solvedIds.length > 0 ? (
              <button
                type="button"
                onClick={onResetProgress}
                className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Reset Rating
              </button>
            ) : null}
          </div>
        </div>

        {/* Theme Filter & Puzzle List */}
        <div className="ec-card space-y-2.5 p-4">
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setSelectedTheme('All')}
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                selectedTheme === 'All'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
              }`}
            >
              All ({CURATED_PUZZLES.length})
            </button>
            {PUZZLE_THEMES.map((theme) => (
              <button
                key={theme}
                type="button"
                onClick={() => setSelectedTheme(theme)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  selectedTheme === theme
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {theme}
              </button>
            ))}
          </div>

          <div className="ec-scroll max-h-[260px] space-y-1.5 overflow-y-auto">
            {filteredPuzzles.map((item) => {
              const isSolved = progress.solvedIds.includes(item.id);
              const isSelected = item.id === puzzle.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActivePuzzleId(item.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      {isSolved ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      ) : null}
                      <span className="truncate">{item.title}</span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {item.themes.join(' · ')}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[var(--gold)]">
                    {item.rating}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
