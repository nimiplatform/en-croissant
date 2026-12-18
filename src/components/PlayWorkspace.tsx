import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  BookmarkCheck,
  Bot,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  GitBranch,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Undo2,
} from 'lucide-react';
import {
  ENGINE_LEVELS,
  formatEvalScore,
} from '../chess/engine';
import type { DetectedOpening } from '../chess/openings';
import { StandalonePieceIcon } from '../chess/pieces';
import {
  buildPgnString,
  computeMaterialBalance,
  getGameStatus,
  buildChessHistoryForFen,
  validateFenString,
} from '../chess/rules';
import type {
  BoardArrow,
  BoardThemeId,
  CoachNote,
  EngineEvaluation,
  EngineLevelId,
  MoveRecord,
  PieceColor,
  PlayMode,
  PromotionPiece,
  VariationBranch,
} from '../chess/types';
import { ChessboardSvg } from './ChessboardSvg';
import { EvalBar } from './EvalBar';

interface PlayWorkspaceProps {
  readonly activeGameId: string | null;
  readonly activeGameTitle: string;
  readonly whiteName: string;
  readonly blackName: string;
  readonly startFen?: string;
  readonly mainline: readonly MoveRecord[];
  readonly currentPly: number;
  readonly variations: readonly VariationBranch[];
  readonly activeVariationId: string | null;
  readonly activeVariationPly: number;
  readonly orientation: PieceColor;
  readonly boardTheme: BoardThemeId;
  readonly playMode: PlayMode;
  readonly playerColor: PieceColor;
  readonly engineEnabled: boolean;
  readonly showBestMoveArrow: boolean;
  readonly engineLevel: EngineLevelId;
  readonly engineThinking: boolean;
  readonly evaluation: EngineEvaluation | null;
  readonly detectedOpening: DetectedOpening | null;
  readonly coachNotes: readonly CoachNote[];
  readonly onMakeMove: (move: {
    readonly from: string;
    readonly to: string;
    readonly promotion?: PromotionPiece;
  }) => void;
  readonly onJumpToPly: (ply: number) => void;
  readonly onSelectVariation: (variationId: string | null, ply?: number) => void;
  readonly onPromoteVariation: (variationId: string) => void;
  readonly onFlipBoard: () => void;
  readonly onUndoMove: () => void;
  readonly onNewGame: () => void;
  readonly onLoadFen: (fen: string) => void;
  readonly onSaveToLibrary: () => void;
  readonly onPlayModeChange: (mode: PlayMode) => void;
  readonly onPlayerColorChange: (color: PieceColor) => void;
  readonly onEngineEnabledChange: (enabled: boolean) => void;
  readonly onShowArrowChange: (show: boolean) => void;
  readonly onEngineLevelChange: (level: EngineLevelId) => void;
  readonly onPlayEngineBestMove: () => void;
  readonly onOpenAiCoach: () => void;
}

export function PlayWorkspace({
  activeGameTitle,
  whiteName,
  blackName,
  startFen,
  mainline,
  currentPly,
  variations,
  activeVariationId,
  activeVariationPly,
  orientation,
  boardTheme,
  playMode,
  playerColor,
  engineEnabled,
  showBestMoveArrow,
  engineLevel,
  engineThinking,
  evaluation,
  detectedOpening,
  coachNotes,
  onMakeMove,
  onJumpToPly,
  onSelectVariation,
  onPromoteVariation,
  onFlipBoard,
  onUndoMove,
  onNewGame,
  onLoadFen,
  onSaveToLibrary,
  onPlayModeChange,
  onPlayerColorChange,
  onEngineEnabledChange,
  onShowArrowChange,
  onEngineLevelChange,
  onPlayEngineBestMove,
  onOpenAiCoach,
}: PlayWorkspaceProps) {
  const [fenEditorOpen, setFenEditorOpen] = useState(false);
  const [fenDraft, setFenDraft] = useState('');
  const [fenError, setFenError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'fen' | 'pgn' | 'saved' | null>(null);

  const activeVariation = useMemo(
    () => variations.find((v) => v.id === activeVariationId) ?? null,
    [variations, activeVariationId],
  );

  // Determine active position FEN, last move, and status.
  const { currentFen, lastMove, status } = useMemo(() => {
    if (activeVariation) {
      const chess = buildChessHistoryForFen(
        activeVariation.moves,
        activeVariationPly,
        activeVariation.startFen,
      );
      const last =
        activeVariationPly > 0
          ? activeVariation.moves[activeVariationPly - 1] ?? null
          : null;
      return {
        currentFen: chess.fen(),
        lastMove: last ? { from: last.from, to: last.to } : null,
        status: getGameStatus(chess),
      };
    }

    const chess = buildChessHistoryForFen(mainline, currentPly, startFen);
    const last = currentPly > 0 ? mainline[currentPly - 1] ?? null : null;
    return {
      currentFen: chess.fen(),
      lastMove: last ? { from: last.from, to: last.to } : null,
      status: getGameStatus(chess),
    };
  }, [activeVariation, activeVariationPly, mainline, currentPly, startFen]);

  const material = useMemo(() => computeMaterialBalance(currentFen), [currentFen]);

  const arrows: readonly BoardArrow[] = useMemo(() => {
    if (
      !engineEnabled ||
      !showBestMoveArrow ||
      !evaluation?.bestMoveUci ||
      evaluation.fen !== currentFen
    ) {
      return [];
    }
    const uci = evaluation.bestMoveUci;
    if (uci.length < 4) return [];
    return [
      {
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        color: 'rgba(20, 184, 166, 0.78)',
      },
    ];
  }, [engineEnabled, showBestMoveArrow, evaluation, currentFen]);

  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation;

  const getPlayerMeta = (color: PieceColor) => {
    const isEngineSide = playMode === 'vs-engine' && color !== playerColor;
    const name =
      isEngineSide
        ? `Local Engine (${ENGINE_LEVELS[engineLevel].label} ${ENGINE_LEVELS[engineLevel].eloLabel})`
        : color === 'w'
          ? whiteName
          : blackName;
    const captured = color === 'w' ? material.whiteCaptured : material.blackCaptured;
    const advantage = color === 'w' ? material.advantage : -material.advantage;
    const isTurn = !status.isGameOver && status.turn === color;
    return { name, captured, advantage, isTurn, isEngineSide };
  };

  const topMeta = getPlayerMeta(topColor);
  const bottomMeta = getPlayerMeta(bottomColor);

  const canStepPrev = activeVariation ? activeVariationPly > 0 : currentPly > 0;
  const canStepNext = activeVariation
    ? activeVariationPly < activeVariation.moves.length
    : currentPly < mainline.length;

  const handleStepPrev = () => {
    if (activeVariation) {
      onSelectVariation(activeVariation.id, Math.max(0, activeVariationPly - 1));
    } else {
      onJumpToPly(Math.max(0, currentPly - 1));
    }
  };

  const handleStepNext = () => {
    if (activeVariation) {
      onSelectVariation(
        activeVariation.id,
        Math.min(activeVariation.moves.length, activeVariationPly + 1),
      );
    } else {
      onJumpToPly(Math.min(mainline.length, currentPly + 1));
    }
  };

  const handleStepStart = () => {
    if (activeVariation) {
      onSelectVariation(activeVariation.id, 0);
    } else {
      onJumpToPly(0);
    }
  };

  const handleStepEnd = () => {
    if (activeVariation) {
      onSelectVariation(activeVariation.id, activeVariation.moves.length);
    } else {
      onJumpToPly(mainline.length);
    }
  };

  const handleCopyFen = async () => {
    await navigator.clipboard?.writeText(currentFen).catch(() => undefined);
    setCopiedKey('fen');
    setTimeout(() => setCopiedKey((prev) => (prev === 'fen' ? null : prev)), 1800);
  };

  const handleCopyPgn = async () => {
    const pgn = buildPgnString(
      mainline.map((m) => m.san),
      {
        event: activeGameTitle,
        white: whiteName,
        black: blackName,
        result: status.result,
        eco: detectedOpening?.eco,
        openingName: detectedOpening?.name,
        startFen,
        coachSummary: coachNotes[0]?.summary,
      },
    );
    await navigator.clipboard?.writeText(pgn).catch(() => undefined);
    setCopiedKey('pgn');
    setTimeout(() => setCopiedKey((prev) => (prev === 'pgn' ? null : prev)), 1800);
  };

  const handleDownloadPgn = () => {
    const pgn = buildPgnString(
      mainline.map((m) => m.san),
      {
        event: activeGameTitle,
        white: whiteName,
        black: blackName,
        result: status.result,
        eco: detectedOpening?.eco,
        openingName: detectedOpening?.name,
        startFen,
        coachSummary: coachNotes[0]?.summary,
      },
    );
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeGameTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'game'}.pgn`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyFen = () => {
    const check = validateFenString(fenDraft);
    if (!check.valid) {
      setFenError(check.error || 'Invalid FEN');
      return;
    }
    setFenError(null);
    onLoadFen(fenDraft.trim());
    setFenEditorOpen(false);
  };

  // Group mainline moves into white/black move pairs for crisp 2-column chess notation.
  const moveRows = useMemo(() => {
    const rows: {
      readonly moveNumber: number;
      readonly white?: MoveRecord;
      readonly black?: MoveRecord;
    }[] = [];
    for (let i = 0; i < mainline.length; i += 2) {
      rows.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: mainline[i],
        black: mainline[i + 1],
      });
    }
    return rows;
  }, [mainline]);

  const totalDisplayedPlies = activeVariation
    ? activeVariation.branchPly + activeVariation.moves.length
    : mainline.length;
  const activeDisplayedPly = activeVariation
    ? activeVariation.branchPly + activeVariationPly
    : currentPly;

  return (
    <div className="mx-auto grid w-full max-w-[1380px] grid-cols-1 gap-5 px-4 py-4 lg:grid-cols-[minmax(0,660px)_minmax(340px,1fr)]">
      {/* LEFT STAGE: Eval Bar + Player Bars + Interactive SVG Chessboard + Controls */}
      <div className="flex flex-col gap-2.5">
        {/* Top Player Strip */}
        <div className="ec-card flex items-center justify-between gap-2 px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                topColor === 'w'
                  ? 'border border-black/30 bg-white'
                  : 'border border-white/25 bg-[#18181b]'
              }`}
            />
            <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {topMeta.name}
            </span>
            {topMeta.isTurn ? (
              <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent-text)]">
                {engineThinking && topMeta.isEngineSide ? 'Thinking…' : 'Turn'}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1">
            <div className="flex items-center -space-x-1.5">
              {topMeta.captured.slice(0, 12).map((pt, idx) => (
                <StandalonePieceIcon
                  key={`${pt}-${idx}`}
                  color={topColor === 'w' ? 'b' : 'w'}
                  type={pt}
                  size={18}
                />
              ))}
            </div>
            {topMeta.advantage > 0 ? (
              <span className="ml-1 font-mono text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                +{topMeta.advantage}
              </span>
            ) : null}
          </div>
        </div>

        {/* Eval Bar + Interactive SVG Chessboard */}
        <div className="flex items-stretch gap-2.5">
          <EvalBar
            evaluation={engineEnabled ? evaluation : null}
            orientation={orientation}
            evaluating={engineThinking}
          />
          <div className="min-w-0 flex-1">
            <ChessboardSvg
              fen={currentFen}
              orientation={orientation}
              themeId={boardTheme}
              lastMove={lastMove}
              arrows={arrows}
              interactive={!status.isGameOver && !(playMode === 'vs-engine' && engineThinking)}
              allowedColor={playMode === 'vs-engine' ? playerColor : 'both'}
              testId="chess-board"
              onMove={onMakeMove}
            />
          </div>
        </div>

        {/* Bottom Player Strip */}
        <div className="ec-card flex items-center justify-between gap-2 px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                bottomColor === 'w'
                  ? 'border border-black/30 bg-white'
                  : 'border border-white/25 bg-[#18181b]'
              }`}
            />
            <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {bottomMeta.name}
            </span>
            {bottomMeta.isTurn ? (
              <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--accent-text)]">
                {engineThinking && bottomMeta.isEngineSide ? 'Thinking…' : 'Turn'}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-1">
            <div className="flex items-center -space-x-1.5">
              {bottomMeta.captured.slice(0, 12).map((pt, idx) => (
                <StandalonePieceIcon
                  key={`${pt}-${idx}`}
                  color={bottomColor === 'w' ? 'b' : 'w'}
                  type={pt}
                  size={18}
                />
              ))}
            </div>
            {bottomMeta.advantage > 0 ? (
              <span className="ml-1 font-mono text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                +{bottomMeta.advantage}
              </span>
            ) : null}
          </div>
        </div>

        {/* Board Controls Toolbar */}
        <div className="ec-card flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleStepStart}
              disabled={!canStepPrev}
              title="Go to start"
              aria-label="Go to start"
              className="rounded-lg border bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ChevronFirst className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleStepPrev}
              disabled={!canStepPrev}
              title="Previous move (Left Arrow)"
              aria-label="Previous move"
              className="rounded-lg border bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleStepNext}
              disabled={!canStepNext}
              title="Next move (Right Arrow)"
              aria-label="Next move"
              className="rounded-lg border bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleStepEnd}
              disabled={!canStepNext}
              title="Go to latest move"
              aria-label="Go to end"
              className="rounded-lg border bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-35"
            >
              <ChevronLast className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onFlipBoard}
              data-testid="chess-flip-btn"
              className="inline-flex items-center gap-1 rounded-lg border bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Flip
            </button>
            <button
              type="button"
              onClick={onUndoMove}
              disabled={mainline.length === 0 && !activeVariation}
              className="inline-flex items-center gap-1 rounded-lg border bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={onNewGame}
              className="inline-flex items-center gap-1 rounded-lg border bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New
            </button>
            <button
              type="button"
              onClick={() => {
                setFenDraft(currentFen);
                setFenError(null);
                setFenEditorOpen((prev) => !prev);
              }}
              className="inline-flex items-center gap-1 rounded-lg border bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <FileCode2 className="h-3.5 w-3.5" />
              FEN
            </button>
            <button
              type="button"
              onClick={() => {
                onSaveToLibrary();
                setCopiedKey('saved');
                setTimeout(
                  () => setCopiedKey((prev) => (prev === 'saved' ? null : prev)),
                  1800,
                );
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-white dark:hover:text-[#042f2c]"
            >
              {copiedKey === 'saved' ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'saved' ? 'Saved' : 'Save Game'}
            </button>
          </div>
        </div>

        {/* Inline FEN Inspector & Import Drawer */}
        {fenEditorOpen ? (
          <div className="ec-card space-y-2 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--text-primary)]">
                FEN Position Import / Export
              </span>
              <button
                type="button"
                onClick={handleCopyFen}
                className="inline-flex items-center gap-1 text-[var(--accent-text)] hover:underline"
              >
                {copiedKey === 'fen' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'fen' ? 'Copied FEN' : 'Copy Current FEN'}
              </button>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={fenDraft}
                onChange={(e) => setFenDraft(e.target.value)}
                placeholder="Paste valid FEN string..."
                className="ec-input flex-1 px-2.5 py-1.5 font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={handleApplyFen}
                className="rounded-lg bg-[var(--accent)] px-3 py-1.5 font-semibold text-white dark:text-[#042f2c]"
              >
                Load FEN
              </button>
            </div>
            {fenError ? (
              <div className="text-[11px] font-medium text-red-500">{fenError}</div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* RIGHT INSPECTOR PANEL: Mode/Engine + Status/ECO + Move List/Variations + Coach Notes */}
      <div className="flex flex-col gap-3.5">
        {/* Game Header & Status Card */}
        <div className="ec-card space-y-2.5 p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-[var(--text-primary)]">
                {activeGameTitle}
              </h2>
              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {status.label}
              </div>
            </div>
            <span
              data-testid="chess-move-count"
              className="shrink-0 rounded-full border bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]"
            >
              {activeDisplayedPly} / {totalDisplayedPlies} plies
            </span>
          </div>

          {detectedOpening ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs">
              <div className="truncate">
                <span className="mr-1.5 rounded bg-[var(--gold-soft)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--gold)]">
                  {detectedOpening.eco}
                </span>
                <span className="font-medium text-[var(--text-primary)]">
                  {detectedOpening.name}
                </span>
              </div>
            </div>
          ) : null}

          {/* Mode Toggle: Analysis vs Play vs Local Engine */}
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => onPlayModeChange('analysis')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                playMode === 'analysis'
                  ? 'bg-[var(--accent)] text-white dark:text-[#042f2c]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" />
              Analysis Board
            </button>
            <button
              type="button"
              onClick={() => onPlayModeChange('vs-engine')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                playMode === 'vs-engine'
                  ? 'bg-[var(--accent)] text-white dark:text-[#042f2c]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              Play vs Engine
            </button>
          </div>

          {playMode === 'vs-engine' ? (
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                  Your Side
                </label>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => onPlayerColorChange('w')}
                    className={`rounded-lg border py-1 font-medium ${
                      playerColor === 'w'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    White
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayerColorChange('b')}
                    className={`rounded-lg border py-1 font-medium ${
                      playerColor === 'b'
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                    }`}
                  >
                    Black
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                  Engine Strength
                </label>
                <select
                  value={engineLevel}
                  onChange={(e) => onEngineLevelChange(e.target.value as EngineLevelId)}
                  className="ec-input w-full px-2 py-1 text-xs"
                >
                  {Object.values(ENGINE_LEVELS).map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.label} ({lvl.eloLabel})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : null}
        </div>

        {/* Local Offline Engine Evaluation Card */}
        <div className="ec-card space-y-2.5 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[var(--accent)]" />
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Local Alpha-Beta Engine
              </span>
              {evaluation && engineEnabled ? (
                <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums text-[var(--accent-text)]">
                  {formatEvalScore(evaluation)}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onShowArrowChange(!showBestMoveArrow)}
                title={showBestMoveArrow ? 'Hide best-move arrow' : 'Show best-move arrow'}
                className="rounded-md border bg-[var(--bg-elevated)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {showBestMoveArrow ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => onEngineEnabledChange(!engineEnabled)}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  engineEnabled
                    ? 'bg-[var(--accent)] text-white dark:text-[#042f2c]'
                    : 'border bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {engineEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {engineEnabled ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span>
                  {playMode === 'analysis' ? (
                    <select
                      aria-label="Analysis engine depth level"
                      value={engineLevel}
                      onChange={(e) => onEngineLevelChange(e.target.value as EngineLevelId)}
                      className="ec-input mr-2 px-1.5 py-0.5 text-[11px]"
                    >
                      {Object.values(ENGINE_LEVELS).map((lvl) => (
                        <option key={lvl.id} value={lvl.id}>
                          {lvl.label} · Depth {lvl.depth}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span>Depth {ENGINE_LEVELS[engineLevel].depth}</span>
                  )}
                  {evaluation ? `${evaluation.nodes.toLocaleString()} nodes` : 'Ready'}
                </span>
                {evaluation?.bestMoveSan && !status.isGameOver && playMode === 'analysis' ? (
                  <button
                    type="button"
                    onClick={onPlayEngineBestMove}
                    className="inline-flex items-center gap-1 rounded bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--accent-text)] hover:bg-[var(--accent-soft)]"
                  >
                    <Play className="h-3 w-3" />
                    Play {evaluation.bestMoveSan}
                  </button>
                ) : null}
              </div>

              <div className="rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                {engineThinking
                  ? 'Evaluating position…'
                  : evaluation && evaluation.pvSan.length > 0
                    ? `PV: ${evaluation.pvSan.join(' ')}`
                    : status.isGameOver
                      ? status.label
                      : 'Make a move to inspect the principal variation.'}
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-[var(--text-muted)]">
              Engine paused. Toggle ON for live centipawn evaluation and best-move arrow.
            </p>
          )}
        </div>

        {/* Move Notation & Variation Branching Card */}
        <div className="ec-card flex min-h-[240px] flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b px-3.5 py-2">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Move List &amp; Branches
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyPgn}
                className="inline-flex items-center gap-1 rounded border bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {copiedKey === 'pgn' ? (
                  <Check className="h-3 w-3 text-emerald-500" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                PGN
              </button>
              <button
                type="button"
                onClick={handleDownloadPgn}
                className="inline-flex items-center gap-1 rounded border bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Download className="h-3 w-3" />
                .pgn
              </button>
            </div>
          </div>

          {/* Variation Branch Ribbon if variations exist */}
          {variations.length > 0 ? (
            <div className="space-y-1.5 border-b bg-[var(--bg-elevated)] px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--gold)]">
                  <GitBranch className="h-3.5 w-3.5" />
                  Variations ({variations.length})
                </span>
                {activeVariation ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPromoteVariation(activeVariation.id)}
                      className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-text)]"
                    >
                      Promote to Mainline
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectVariation(null)}
                      className="rounded border px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
                    >
                      Back to Mainline
                    </button>
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {variations.map((v) => {
                  const isActive = v.id === activeVariationId;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelectVariation(v.id, v.moves.length)}
                      className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition ${
                        isActive
                          ? 'border-[var(--gold)] bg-[var(--gold-soft)] font-semibold text-[var(--text-primary)]'
                          : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {v.label}: {v.moves.map((m) => m.san).join(' ')}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Scrollable 2-Column SAN Move Table */}
          <div className="ec-scroll max-h-[240px] flex-1 overflow-y-auto p-2">
            {moveRows.length === 0 ? (
              <div className="flex h-full min-h-[120px] flex-col items-center justify-center gap-1.5 text-center text-xs text-[var(--text-muted)]">
                <span>Click any piece on the board to begin playing.</span>
                <span className="text-[11px]">
                  Step back to any earlier move and play an alternative line to create a variation branch.
                </span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-0.5 font-mono text-xs tabular-nums">
                {moveRows.map((row) => (
                  <div
                    key={row.moveNumber}
                    className="grid grid-cols-[36px_1fr_1fr] items-center rounded px-1 py-0.5 hover:bg-[var(--bg-elevated)]"
                  >
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {row.moveNumber}.
                    </span>
                    {row.white ? (
                      <button
                        type="button"
                        onClick={() => onJumpToPly(row.white!.ply)}
                        className={`rounded px-2 py-0.5 text-left transition ${
                          !activeVariation && currentPly === row.white.ply
                            ? 'bg-[var(--accent)] font-bold text-white dark:text-[#042f2c]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {row.white.san}
                      </button>
                    ) : (
                      <span />
                    )}
                    {row.black ? (
                      <button
                        type="button"
                        onClick={() => onJumpToPly(row.black!.ply)}
                        className={`rounded px-2 py-0.5 text-left transition ${
                          !activeVariation && currentPly === row.black.ply
                            ? 'bg-[var(--accent)] font-bold text-white dark:text-[#042f2c]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {row.black.san}
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Saved Coach Notes Panel */}
        <div className="ec-card space-y-2 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <BookmarkCheck className="h-3.5 w-3.5 text-[var(--accent)]" />
              Game Coach Notes ({coachNotes.length})
            </span>
            <button
              type="button"
              onClick={onOpenAiCoach}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-text)] hover:underline"
            >
              <Sparkles className="h-3 w-3" />
              Ask AI Coach
            </button>
          </div>
          {coachNotes.length === 0 ? (
            <p className="text-[11px] text-[var(--text-muted)]">
              No coach annotations saved on this game yet. Open AI Chess Coach on demand to annotate any position and save notes here.
            </p>
          ) : (
            <div className="ec-scroll max-h-40 space-y-2 overflow-y-auto">
              {coachNotes.map((note) => (
                <div
                  key={note.id}
                  data-testid="saved-coach-note"
                  className="rounded-lg border bg-[var(--bg-elevated)] p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {note.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => onJumpToPly(note.ply)}
                      className="shrink-0 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-text)]"
                    >
                      Ply {note.ply}
                    </button>
                  </div>
                  <p className="mt-1 line-clamp-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {note.summary}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
