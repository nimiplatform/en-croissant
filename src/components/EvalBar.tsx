import { evalToWhitePercent, formatEvalScore } from '../chess/engine';
import type { EngineEvaluation, PieceColor } from '../chess/types';

interface EvalBarProps {
  readonly evaluation: EngineEvaluation | null;
  readonly orientation: PieceColor;
  readonly evaluating?: boolean;
}

export function EvalBar({
  evaluation,
  orientation,
  evaluating = false,
}: EvalBarProps) {
  const whitePct = evaluation ? evalToWhitePercent(evaluation) : 50;
  const label = evaluation ? formatEvalScore(evaluation) : '0.0';
  const whiteAhead = evaluation
    ? evaluation.mateIn !== null
      ? evaluation.mateIn >= 0
      : evaluation.scoreCp >= 0
    : true;

  // When oriented White, White sits at the bottom. When oriented Black, White sits at the top.
  const topIsBlack = orientation === 'w';

  return (
    <div
      data-testid="chess-eval-bar"
      data-score={label}
      title={`Local engine evaluation: ${label}`}
      aria-label={`Engine evaluation ${label}`}
      className="relative flex h-full w-8 shrink-0 flex-col overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[#23252b] shadow-sm select-none"
    >
      {topIsBlack ? (
        <>
          <div
            className="w-full bg-[#24262c] transition-[height] duration-300 ease-out"
            style={{ height: `${100 - whitePct}%` }}
          />
          <div
            className="w-full flex-1 bg-[#f1efe9] transition-[height] duration-300 ease-out"
          />
        </>
      ) : (
        <>
          <div
            className="w-full bg-[#f1efe9] transition-[height] duration-300 ease-out"
            style={{ height: `${whitePct}%` }}
          />
          <div
            className="w-full flex-1 bg-[#24262c] transition-[height] duration-300 ease-out"
          />
        </>
      )}

      {/* Center equality tick */}
      <div className="pointer-events-none absolute top-1/2 left-0 right-0 h-[1px] bg-amber-500/60" />

      {/* Score label positioned inside the stronger side's region */}
      <span
        className={`pointer-events-none absolute left-0 right-0 text-center font-mono text-[10px] font-bold tabular-nums leading-none ${
          evaluating ? 'opacity-70' : ''
        } ${
          whiteAhead
            ? topIsBlack
              ? 'bottom-1.5 text-[#181a1f]'
              : 'top-1.5 text-[#181a1f]'
            : topIsBlack
              ? 'top-1.5 text-[#f1f3f5]'
              : 'bottom-1.5 text-[#f1f3f5]'
        }`}
      >
        {label}
      </span>
    </div>
  );
}
