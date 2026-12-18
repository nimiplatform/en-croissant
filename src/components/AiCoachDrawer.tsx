import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  BookmarkPlus,
  Check,
  Compass,
  Info,
  Loader2,
  Sparkles,
  Square,
  Target,
  X,
} from 'lucide-react';
import { formatEvalScore } from '../chess/engine';
import { STARTER_OPENINGS, type DetectedOpening } from '../chess/openings';
import type { CoachNote, EngineEvaluation } from '../chess/types';
import {
  streamOpeningStudyPlan,
  streamPositionCoach,
  type OpeningStudyPlan,
  type PositionCoachAnalysis,
} from '../nimi/coach';
import { SLOT_CHESS_COACH } from '../nimi/runtime';

export type CoachDrawerMode = 'position' | 'opening';

const STUDY_GOAL_PRESETS = [
  'Key tactical traps & refutations',
  'Typical middlegame pawn breaks & piece plans',
  '30-minute practical opening drill checklist',
  'Common club-level mistakes to avoid',
] as const;

interface AiCoachDrawerProps {
  readonly open: boolean;
  readonly initialMode?: CoachDrawerMode;
  readonly initialOpeningEco?: string | null;
  readonly fen: string;
  readonly movesSan: readonly string[];
  readonly currentPly: number;
  readonly detectedOpening: DetectedOpening | null;
  readonly evaluation: EngineEvaluation | null;
  readonly activeGameTitle: string;
  readonly onSaveCoachNote: (note: CoachNote) => void;
  readonly onClose: () => void;
}

export function AiCoachDrawer({
  open,
  initialMode = 'position',
  initialOpeningEco = null,
  fen,
  movesSan,
  currentPly,
  detectedOpening,
  evaluation,
  activeGameTitle,
  onSaveCoachNote,
  onClose,
}: AiCoachDrawerProps) {
  const [mode, setMode] = useState<CoachDrawerMode>(initialMode);
  const [question, setQuestion] = useState('');
  const [selectedEco, setSelectedEco] = useState<string>(
    initialOpeningEco || detectedOpening?.eco || STARTER_OPENINGS[0].eco,
  );
  const [studyGoal, setStudyGoal] = useState<string>(STUDY_GOAL_PRESETS[0]);

  const [running, setRunning] = useState(false);
  const [streamPreview, setStreamPreview] = useState('');
  const [positionResult, setPositionResult] = useState<PositionCoachAnalysis | null>(null);
  const [openingResult, setOpeningResult] = useState<OpeningStudyPlan | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      if (initialOpeningEco) {
        setSelectedEco(initialOpeningEco);
      } else if (detectedOpening?.eco) {
        const match = STARTER_OPENINGS.find((o) => o.eco === detectedOpening.eco);
        if (match) setSelectedEco(match.eco);
      }
      setSavedFeedback(null);
    } else if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
      setRunning(false);
    }
  }, [open, initialMode, initialOpeningEco, detectedOpening?.eco]);

  const selectedOpening = useMemo(
    () =>
      STARTER_OPENINGS.find((o) => o.eco === selectedEco) ?? STARTER_OPENINGS[0],
    [selectedEco],
  );

  if (!open) return null;

  const cancelRunning = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
  };

  const handleAnalyze = async () => {
    cancelRunning();
    setErrorMessage(null);
    setSavedFeedback(null);
    setStreamPreview('');
    setRunning(true);

    const controller = new AbortController();
    abortRef.current = controller;

    if (mode === 'position') {
      const outcome = await streamPositionCoach({
        request: {
          fen,
          movesSan,
          currentPly,
          openingLabel: detectedOpening
            ? `${detectedOpening.eco} ${detectedOpening.name}`
            : null,
          evaluation,
          question,
        },
        signal: controller.signal,
        onDelta: (_chunk, accumulated) => setStreamPreview(accumulated),
      });

      if (abortRef.current === controller) abortRef.current = null;
      setRunning(false);

      if (outcome.status === 'completed') {
        setPositionResult(outcome.data);
        setStreamPreview('');
      } else if (outcome.status === 'failed') {
        setErrorMessage(outcome.message);
      }
      // On 'connection-required' or 'canceled', exit cleanly without redundant error toasts.
      return;
    }

    const outcome = await streamOpeningStudyPlan({
      request: {
        opening: selectedOpening,
        studyGoal,
        currentFen: fen,
      },
      signal: controller.signal,
      onDelta: (_chunk, accumulated) => setStreamPreview(accumulated),
    });

    if (abortRef.current === controller) abortRef.current = null;
    setRunning(false);

    if (outcome.status === 'completed') {
      setOpeningResult(outcome.data);
      setStreamPreview('');
    } else if (outcome.status === 'failed') {
      setErrorMessage(outcome.message);
    }
  };

  const hasSavableOutput =
    (mode === 'position' && positionResult !== null) ||
    (mode === 'opening' && openingResult !== null);

  const handleSaveNote = () => {
    if (mode === 'position' && positionResult) {
      const note: CoachNote = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        fen,
        ply: currentPly,
        title: positionResult.headline,
        summary: positionResult.summary,
        mode: 'position',
        fullText: [
          positionResult.summary,
          `Evaluation: ${positionResult.evaluationVerdict}`,
          positionResult.strategicPlans.length > 0
            ? `Plans: ${positionResult.strategicPlans.join(' | ')}`
            : '',
          positionResult.candidateMoves.length > 0
            ? `Candidates: ${positionResult.candidateMoves.map((c) => `${c.move} (${c.idea})`).join('; ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
      };
      onSaveCoachNote(note);
      setSavedFeedback(`Saved coach note to "${activeGameTitle}".`);
      return;
    }

    if (mode === 'opening' && openingResult) {
      const note: CoachNote = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
        fen,
        ply: currentPly,
        title: openingResult.title,
        summary: openingResult.overview,
        mode: 'opening',
        fullText: [
          openingResult.overview,
          openingResult.keyTraps.length > 0
            ? `Key Traps: ${openingResult.keyTraps.join(' | ')}`
            : '',
          openingResult.studyDrills.length > 0
            ? `Drills: ${openingResult.studyDrills.join(' | ')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
      };
      onSaveCoachNote(note);
      setSavedFeedback(`Saved opening study note to "${activeGameTitle}".`);
    }
  };

  const evalBadge = evaluation ? formatEvalScore(evaluation) : '—';
  const sideToMove = fen.split(' ')[1] === 'b' ? 'Black' : 'White';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="AI Chess Coach"
      data-testid="chess-ai-drawer"
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l bg-[var(--bg-surface)] shadow-2xl">
        {/* Header — ONLY place <nimi-model-pill slot-id="chess_coach"> is mounted */}
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)]">
                <Sparkles className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-base font-semibold leading-tight text-[var(--text-primary)]">
                  AI Chess Coach
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Grounded in live FEN, PGN &amp; local engine evaluation
                </p>
              </div>
            </div>
            <div className="pt-0.5">
              <nimi-model-pill slot-id={SLOT_CHESS_COACH}></nimi-model-pill>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Chess Coach"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* AI Informational Notice */}
        <div className="flex items-start gap-2 border-b bg-[var(--bg-elevated)] px-5 py-2 text-[11px] text-[var(--text-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
          <span>
            AI-generated chess annotations run on demand via your configured Nimi model. Verify
            sharp tactical lines with the local evaluation bar.
          </span>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1.5 border-b px-5 py-2.5">
          <button
            type="button"
            onClick={() => {
              setMode('position');
              setErrorMessage(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'position'
                ? 'bg-[var(--accent)] text-white dark:text-[#042f2c]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Target className="h-3.5 w-3.5" />
            <span>Position &amp; Game Coach</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('opening');
              setErrorMessage(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              mode === 'opening'
                ? 'bg-[var(--accent)] text-white dark:text-[#042f2c]'
                : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Opening &amp; Study Plan</span>
          </button>
        </div>

        {/* Body */}
        <div className="ec-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {mode === 'position' ? (
            <div className="space-y-3">
              {/* Live Grounded Position Snapshot */}
              <div className="rounded-xl border bg-[var(--bg-elevated)] p-3 text-xs">
                <div className="flex items-center justify-between gap-2 font-semibold text-[var(--text-primary)]">
                  <span>{activeGameTitle}</span>
                  <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[var(--accent-text)]">
                    Eval {evalBadge}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-muted)]">
                  <span>{sideToMove} to move</span>
                  <span>Ply {currentPly}</span>
                  {detectedOpening ? (
                    <span>
                      {detectedOpening.eco} · {detectedOpening.name}
                    </span>
                  ) : null}
                  {evaluation?.bestMoveSan ? (
                    <span>Engine top: {evaluation.bestMoveSan}</span>
                  ) : null}
                </div>
                <div className="mt-1.5 truncate font-mono text-[10px] text-[var(--text-muted)]">
                  FEN: {fen}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Coaching Question (Optional)
                </label>
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="e.g., What is my main strategic plan? Did my last move miss a tactic?"
                  className="ec-input w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Target ECO Opening
                </label>
                <select
                  value={selectedEco}
                  onChange={(e) => setSelectedEco(e.target.value)}
                  className="ec-input w-full px-3 py-2 text-sm"
                >
                  {STARTER_OPENINGS.map((op) => (
                    <option key={op.eco} value={op.eco}>
                      {op.eco} — {op.name} ({op.side})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                  Study Focus / Repertoire Goal
                </label>
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  {STUDY_GOAL_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setStudyGoal(preset)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                        studyGoal === preset
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-text)]'
                          : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={studyGoal}
                  onChange={(e) => setStudyGoal(e.target.value)}
                  className="ec-input w-full px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {/* Action Row */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="chess-ai-analyze-btn"
              disabled={running}
              onClick={handleAnalyze}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] disabled:opacity-50 dark:text-[#042f2c]"
            >
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>
                {mode === 'position'
                  ? 'Analyze Position & Candidate Moves'
                  : 'Generate Opening Study Plan'}
              </span>
            </button>
            {running ? (
              <button
                type="button"
                onClick={cancelRunning}
                className="inline-flex items-center gap-1 rounded-xl border px-3 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <Square className="h-3.5 w-3.5" />
                Stop
              </button>
            ) : null}
          </div>

          {/* Error Display */}
          {errorMessage ? (
            <div
              data-testid="chess-ai-error"
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/12 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-400"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}

          {/* Streaming Live Preview */}
          {running && streamPreview ? (
            <div
              data-testid="chess-ai-output"
              className="rounded-xl border bg-[var(--bg-elevated)] p-3.5 font-mono text-xs whitespace-pre-wrap text-[var(--text-secondary)]"
            >
              {streamPreview}
            </div>
          ) : null}

          {/* Completed Position Coach Output */}
          {!running && mode === 'position' && positionResult ? (
            <div
              data-testid="chess-ai-output"
              className="space-y-3.5 rounded-xl border bg-[var(--bg-elevated)] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {positionResult.headline}
                </h3>
                <span className="shrink-0 rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent-text)]">
                  Ply {currentPly}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {positionResult.summary}
              </p>

              <div className="rounded-lg border bg-[var(--bg-surface)] p-2.5 text-xs">
                <span className="font-semibold text-[var(--text-primary)]">Assessment: </span>
                <span className="text-[var(--text-secondary)]">
                  {positionResult.evaluationVerdict}
                </span>
              </div>

              {positionResult.candidateMoves.length > 0 ? (
                <div>
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Candidate Moves
                  </div>
                  <div className="space-y-1.5">
                    {positionResult.candidateMoves.map((cm, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded-lg border bg-[var(--bg-surface)] px-2.5 py-2 text-xs"
                      >
                        <span className="shrink-0 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono font-bold text-[var(--accent-text)]">
                          {cm.move}
                        </span>
                        <span className="text-[var(--text-secondary)]">{cm.idea}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              {positionResult.strategicPlans.length > 0 ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Strategic Plans
                  </div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                    {positionResult.strategicPlans.map((plan, idx) => (
                      <li key={idx}>{plan}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {positionResult.tacticalThreats.length > 0 ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Tactical Threats
                  </div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                    {positionResult.tacticalThreats.map((threat, idx) => (
                      <li key={idx}>{threat}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className="rounded-lg border border-amber-500/25 bg-[var(--gold-soft)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Blunder Check: </strong>
                {positionResult.blunderCheck}
              </div>
            </div>
          ) : null}

          {/* Completed Opening Study Plan Output */}
          {!running && mode === 'opening' && openingResult ? (
            <div
              data-testid="chess-ai-output"
              className="space-y-3.5 rounded-xl border bg-[var(--bg-elevated)] p-4"
            >
              <div className="flex items-center gap-2">
                <Compass className="h-4 w-4 text-[var(--accent)]" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {openingResult.title}
                </h3>
              </div>

              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {openingResult.overview}
              </p>

              {openingResult.keyTraps.length > 0 ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Key Traps &amp; Refutations
                  </div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                    {openingResult.keyTraps.map((trap, idx) => (
                      <li key={idx}>{trap}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {openingResult.studyDrills.length > 0 ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Repertoire Study Drills
                  </div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                    {openingResult.studyDrills.map((drill, idx) => (
                      <li key={idx}>{drill}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {openingResult.middlegameIdeas.length > 0 ? (
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Middlegame Plans
                  </div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                    {openingResult.middlegameIdeas.map((idea, idx) => (
                      <li key={idx}>{idea}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* 1-Click Save Coach Note to Game */}
          {hasSavableOutput ? (
            <div className="space-y-2">
              <button
                type="button"
                data-testid="chess-ai-save-note-btn"
                onClick={handleSaveNote}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-2.5 text-xs font-semibold text-[var(--accent-text)] transition hover:bg-[var(--accent)] hover:text-white dark:hover:text-[#042f2c]"
              >
                <BookmarkPlus className="h-4 w-4" />
                <span>Save Coach Note to Game</span>
              </button>
              {savedFeedback ? (
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                  <Check className="h-3.5 w-3.5" />
                  <span>{savedFeedback}</span>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
