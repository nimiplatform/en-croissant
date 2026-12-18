import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Crown,
  Moon,
  Palette,
  Puzzle,
  Sparkles,
  Sun,
  Swords,
} from 'lucide-react';
import { runEngineAsync } from './chess/engine-worker';
import { detectOpeningFromMoves } from './chess/openings';
import { updatePuzzleProgress } from './chess/puzzles';
import {
  applyMoveOnFen,
  applySanMoves,
  applyUciMoveOnFen,
  BOARD_THEMES,
  buildChessHistoryForFen,
  buildPgnString,
  getGameStatus,
  INITIAL_FEN,
} from './chess/rules';
import { loadWorkspace, saveWorkspace } from './chess/storage';
import type {
  BoardThemeId,
  CoachNote,
  EnCroissantWorkspace,
  EngineEvaluation,
  EngineLevelId,
  GameRecord,
  MoveRecord,
  OpeningEntry,
  PieceColor,
  PlayMode,
  PromotionPiece,
  PuzzleItem,
  VariationBranch,
} from './chess/types';
import { AiCoachDrawer, type CoachDrawerMode } from './components/AiCoachDrawer';
import { LibraryWorkspace } from './components/LibraryWorkspace';
import { PlayWorkspace } from './components/PlayWorkspace';
import { PuzzlesWorkspace } from './components/PuzzlesWorkspace';
import { attachChessIntegrationProvider } from './nimi/chess-provider';
import { startPassiveNimiLifecycleObserver } from './nimi/runtime';

type ActiveTab = 'play' | 'library' | 'puzzles';

export default function App() {
  const [workspace, setWorkspace] = useState<EnCroissantWorkspace>(() => loadWorkspace());
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;

  const [activeTab, setActiveTab] = useState<ActiveTab>('play');

  // Active board session state (strictly preserved across transient Nimi disconnects!)
  const [activeGameId, setActiveGameId] = useState<string | null>(null);
  const [activeGameTitle, setActiveGameTitle] = useState<string>('Analysis Board');
  const [whiteName, setWhiteName] = useState<string>('White');
  const [blackName, setBlackName] = useState<string>('Black');
  const [startFen, setStartFen] = useState<string | undefined>(undefined);
  const [mainline, setMainline] = useState<readonly MoveRecord[]>([]);
  const [currentPly, setCurrentPly] = useState<number>(0);
  const [variations, setVariations] = useState<readonly VariationBranch[]>([]);
  const [activeVariationId, setActiveVariationId] = useState<string | null>(null);
  const [activeVariationPly, setActiveVariationPly] = useState<number>(0);
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [playMode, setPlayMode] = useState<PlayMode>('analysis');
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [unsavedCoachNotes, setUnsavedCoachNotes] = useState<readonly CoachNote[]>([]);

  // Engine state
  const [evaluation, setEvaluation] = useState<EngineEvaluation | null>(null);
  const [engineThinking, setEngineThinking] = useState(false);

  // On-demand AI Chess Coach drawer state
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDrawerMode, setAiDrawerMode] = useState<CoachDrawerMode>('position');
  const [aiOpeningEco, setAiOpeningEco] = useState<string | null>(null);

  // Persist workspace to localStorage whenever it changes.
  useEffect(() => {
    saveWorkspace(workspace);
  }, [workspace]);

  // Apply surface_tone preference cleanly to documentElement.
  useEffect(() => {
    document.documentElement.dataset.theme = workspace.preferences.colorScheme;
  }, [workspace.preferences.colorScheme]);

  // Passive Nimi shell lifecycle + integration provider (ZERO auto-prompts, ZERO state clearing on transient disconnect).
  useEffect(() => {
    const detachLifecycle = startPassiveNimiLifecycleObserver({
      onTransientDisconnect: () => {
        // Active chess board, game library, and puzzle progress remain completely intact.
      },
    });
    const detachIntegration = attachChessIntegrationProvider({
      readWorkspace: () => workspaceRef.current,
    });
    return () => {
      detachLifecycle();
      detachIntegration();
    };
  }, []);

  const activeVariation = useMemo(
    () => variations.find((v) => v.id === activeVariationId) ?? null,
    [variations, activeVariationId],
  );

  const currentFen = useMemo(() => {
    if (activeVariation) {
      return buildChessHistoryForFen(
        activeVariation.moves,
        activeVariationPly,
        activeVariation.startFen,
      ).fen();
    }
    return buildChessHistoryForFen(mainline, currentPly, startFen).fen();
  }, [activeVariation, activeVariationPly, mainline, currentPly, startFen]);

  const currentStatus = useMemo(() => {
    if (activeVariation) {
      return getGameStatus(
        buildChessHistoryForFen(
          activeVariation.moves,
          activeVariationPly,
          activeVariation.startFen,
        ),
      );
    }
    return getGameStatus(buildChessHistoryForFen(mainline, currentPly, startFen));
  }, [activeVariation, activeVariationPly, mainline, currentPly, startFen]);

  const activeMovesSan = useMemo(() => {
    if (activeVariation) {
      return [
        ...mainline.slice(0, activeVariation.branchPly).map((m) => m.san),
        ...activeVariation.moves.slice(0, activeVariationPly).map((m) => m.san),
      ];
    }
    return mainline.map((m) => m.san);
  }, [activeVariation, activeVariationPly, mainline]);

  const detectedOpening = useMemo(
    () => (startFen && startFen !== INITIAL_FEN ? null : detectOpeningFromMoves(activeMovesSan)),
    [activeMovesSan, startFen],
  );

  const activeGameCoachNotes = useMemo(() => {
    if (activeGameId) {
      const saved = workspace.games.find((g) => g.id === activeGameId);
      if (saved) return saved.coachNotes;
    }
    return unsavedCoachNotes;
  }, [activeGameId, workspace.games, unsavedCoachNotes]);

  // Run local offline engine evaluation whenever active FEN changes on Play tab.
  useEffect(() => {
    if (activeTab !== 'play' || !workspace.preferences.engineEnabled) {
      return;
    }
    let cancelled = false;
    setEngineThinking(true);
    const timer = window.setTimeout(() => {
      void runEngineAsync({
        kind: 'evaluate',
        fen: currentFen,
        level: workspace.preferences.engineLevel,
      })
        .then((ev) => {
          if (!cancelled) {
            setEvaluation(ev);
            setEngineThinking(false);
          }
        })
        .catch(() => {
          if (!cancelled) setEngineThinking(false);
        });
    }, 35);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeTab,
    currentFen,
    workspace.preferences.engineEnabled,
    workspace.preferences.engineLevel,
  ]);

  const handleMakeMove = useCallback(
    (move: {
      readonly from: string;
      readonly to: string;
      readonly promotion?: PromotionPiece;
    }) => {
      // Branching inside an active variation
      if (activeVariation) {
        const baseFen = buildChessHistoryForFen(
          activeVariation.moves,
          activeVariationPly,
          activeVariation.startFen,
        ).fen();
        const applied = applyMoveOnFen(
          baseFen,
          move,
          activeVariation.branchPly + activeVariationPly + 1,
        );
        if (!applied) return;
        const nextVarMoves = [
          ...activeVariation.moves.slice(0, activeVariationPly),
          applied,
        ];
        setVariations((prev) =>
          prev.map((v) =>
            v.id === activeVariation.id ? { ...v, moves: nextVarMoves } : v,
          ),
        );
        setActiveVariationPly(nextVarMoves.length);
        return;
      }

      const baseFen = buildChessHistoryForFen(mainline, currentPly, startFen).fen();
      const applied = applyMoveOnFen(baseFen, move, currentPly + 1);
      if (!applied) return;

      // Appending to the end of the mainline
      if (currentPly === mainline.length) {
        setMainline((prev) => [...prev, applied]);
        setCurrentPly((prev) => prev + 1);
        return;
      }

      // If matching the existing next mainline move, simply advance ply
      if (mainline[currentPly]?.uci === applied.uci) {
        setCurrentPly(currentPly + 1);
        return;
      }

      // Stepped back and played an alternative move -> create a variation branch!
      const moveNum = Math.floor(currentPly / 2) + 1;
      const sideDots = currentPly % 2 === 0 ? '.' : '...';
      const branch: VariationBranch = {
        id: `var-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        branchPly: currentPly,
        label: `Line ${moveNum}${sideDots}`,
        startFen: baseFen,
        moves: [applied],
      };
      setVariations((prev) => [...prev, branch]);
      setActiveVariationId(branch.id);
      setActiveVariationPly(1);
    },
    [activeVariation, activeVariationPly, mainline, currentPly, startFen],
  );

  // Automatic engine reply when playing vs Engine!
  useEffect(() => {
    if (
      activeTab !== 'play' ||
      playMode !== 'vs-engine' ||
      activeVariation !== null ||
      currentPly !== mainline.length ||
      currentStatus.isGameOver ||
      currentStatus.turn === playerColor
    ) {
      return;
    }

    let cancelled = false;
    setEngineThinking(true);
    const timer = window.setTimeout(() => {
      void runEngineAsync({
        kind: 'play',
        fen: currentFen,
        level: workspace.preferences.engineLevel,
      })
        .then((ev) => {
          if (cancelled) return;
          setEvaluation(ev);
          setEngineThinking(false);
          if (ev.bestMoveUci) {
            const applied = applyUciMoveOnFen(currentFen, ev.bestMoveUci, currentPly + 1);
            if (applied) {
              setMainline((prev) => [...prev, applied]);
              setCurrentPly((prev) => prev + 1);
            }
          }
        })
        .catch(() => {
          if (!cancelled) setEngineThinking(false);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeTab,
    playMode,
    activeVariation,
    currentPly,
    mainline.length,
    currentStatus.isGameOver,
    currentStatus.turn,
    playerColor,
    currentFen,
    workspace.preferences.engineLevel,
  ]);

  // ArrowLeft / ArrowRight keyboard navigation on the Play tab.
  useEffect(() => {
    if (activeTab !== 'play') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (activeVariation) {
          setActiveVariationPly((p) => Math.max(0, p - 1));
        } else {
          setCurrentPly((p) => Math.max(0, p - 1));
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (activeVariation) {
          setActiveVariationPly((p) => Math.min(activeVariation.moves.length, p + 1));
        } else {
          setCurrentPly((p) => Math.min(mainline.length, p + 1));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, activeVariation, mainline.length]);

  const handleJumpToPly = (ply: number) => {
    setActiveVariationId(null);
    setActiveVariationPly(0);
    setCurrentPly(Math.max(0, Math.min(mainline.length, ply)));
  };

  const handleSelectVariation = (variationId: string | null, ply?: number) => {
    if (!variationId) {
      setActiveVariationId(null);
      setActiveVariationPly(0);
      return;
    }
    const target = variations.find((v) => v.id === variationId);
    if (!target) return;
    setActiveVariationId(variationId);
    setActiveVariationPly(ply ?? target.moves.length);
  };

  const handlePromoteVariation = (variationId: string) => {
    const target = variations.find((v) => v.id === variationId);
    if (!target) return;
    const promoted = [...mainline.slice(0, target.branchPly), ...target.moves];
    setMainline(promoted);
    setCurrentPly(promoted.length);
    setVariations((prev) => prev.filter((v) => v.id !== variationId));
    setActiveVariationId(null);
    setActiveVariationPly(0);
  };

  const handleUndoMove = () => {
    if (activeVariation) {
      if (activeVariation.moves.length <= 1) {
        setVariations((prev) => prev.filter((v) => v.id !== activeVariation.id));
        setActiveVariationId(null);
        setActiveVariationPly(0);
      } else {
        const trimmed = activeVariation.moves.slice(0, -1);
        setVariations((prev) =>
          prev.map((v) => (v.id === activeVariation.id ? { ...v, moves: trimmed } : v)),
        );
        setActiveVariationPly(trimmed.length);
      }
      return;
    }
    if (mainline.length === 0) return;
    const popCount =
      playMode === 'vs-engine' &&
      mainline.length >= 2 &&
      mainline[mainline.length - 1]?.color !== playerColor
        ? 2
        : 1;
    const nextMainline = mainline.slice(0, Math.max(0, mainline.length - popCount));
    setMainline(nextMainline);
    setCurrentPly(nextMainline.length);
  };

  const handleNewGame = () => {
    setActiveGameId(null);
    setActiveGameTitle(playMode === 'vs-engine' ? 'Match vs Local Engine' : 'Analysis Board');
    setWhiteName('White');
    setBlackName('Black');
    setStartFen(undefined);
    setMainline([]);
    setCurrentPly(0);
    setVariations([]);
    setActiveVariationId(null);
    setActiveVariationPly(0);
    setUnsavedCoachNotes([]);
  };

  const handleLoadFen = (fen: string) => {
    setActiveGameId(null);
    setActiveGameTitle('Custom FEN Position');
    setWhiteName('White');
    setBlackName('Black');
    setStartFen(fen);
    setMainline([]);
    setCurrentPly(0);
    setVariations([]);
    setActiveVariationId(null);
    setActiveVariationPly(0);
    setUnsavedCoachNotes([]);
  };

  const handleLoadGame = (game: GameRecord) => {
    try {
      const { moves } = applySanMoves(game.moves, game.startFen);
      setActiveGameId(game.id);
      setActiveGameTitle(game.title);
      setWhiteName(game.white);
      setBlackName(game.black);
      setStartFen(game.startFen);
      setMainline(moves);
      setCurrentPly(moves.length);
      setVariations([]);
      setActiveVariationId(null);
      setActiveVariationPly(0);
      setUnsavedCoachNotes([]);
      setPlayMode('analysis');
      setActiveTab('play');
    } catch {
      // Ignore malformed game record.
    }
  };

  const handleLoadOpening = (opening: OpeningEntry) => {
    const { moves } = applySanMoves(opening.moves);
    setActiveGameId(null);
    setActiveGameTitle(`${opening.eco} — ${opening.name}`);
    setWhiteName('White');
    setBlackName('Black');
    setStartFen(undefined);
    setMainline(moves);
    setCurrentPly(moves.length);
    setVariations([]);
    setActiveVariationId(null);
    setActiveVariationPly(0);
    setUnsavedCoachNotes([]);
    setOrientation(opening.side === 'Black' ? 'b' : 'w');
    setPlayMode('analysis');
    setActiveTab('play');
  };

  const handleSaveCurrentGameToLibrary = (extraNote?: CoachNote) => {
    const movesSan = mainline.map((m) => m.san);
    const notesToStore = extraNote
      ? [extraNote, ...activeGameCoachNotes]
      : [...activeGameCoachNotes];

    const eco = detectedOpening?.eco ?? 'A00';
    const openingName = detectedOpening?.name ?? 'Custom Game';
    const pgn = buildPgnString(movesSan, {
      event: activeGameTitle,
      white: whiteName,
      black: blackName,
      result: currentStatus.result,
      eco,
      openingName,
      startFen,
      coachSummary: notesToStore[0]?.summary,
    });

    if (activeGameId) {
      setWorkspace((prev) => ({
        ...prev,
        games: prev.games.map((g) =>
          g.id === activeGameId
            ? {
                ...g,
                moves: movesSan,
                pgn,
                result: currentStatus.result,
                coachNotes: notesToStore,
                updatedAt: new Date().toISOString(),
              }
            : g,
        ),
      }));
      return;
    }

    const newId = `game-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newRecord: GameRecord = {
      id: newId,
      title:
        activeGameTitle === 'Analysis Board' && detectedOpening
          ? detectedOpening.name
          : activeGameTitle,
      event: playMode === 'vs-engine' ? 'En Croissant vs Engine' : 'En Croissant Analysis',
      site: 'Local Studio',
      date: new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
      white: whiteName,
      black: blackName,
      result: currentStatus.result,
      eco,
      openingName,
      startFen,
      pgn,
      moves: movesSan,
      isSeeded: false,
      coachNotes: notesToStore,
      updatedAt: new Date().toISOString(),
    };

    setWorkspace((prev) => ({
      ...prev,
      games: [newRecord, ...prev.games],
    }));
    setActiveGameId(newId);
    setActiveGameTitle(newRecord.title);
    setUnsavedCoachNotes([]);
  };

  const handleSaveCoachNote = (note: CoachNote) => {
    handleSaveCurrentGameToLibrary(note);
  };

  const handlePlayBestMove = () => {
    if (!evaluation?.bestMoveUci || evaluation.bestMoveUci.length < 4) return;
    const from = evaluation.bestMoveUci.slice(0, 2);
    const to = evaluation.bestMoveUci.slice(2, 4);
    const promotion =
      evaluation.bestMoveUci.length === 5
        ? (evaluation.bestMoveUci[4] as PromotionPiece)
        : undefined;
    handleMakeMove({ from, to, promotion });
  };

  const handleUpdatePrefs = (
    patch: Partial<EnCroissantWorkspace['preferences']>,
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  };

  const cycleColorScheme = () => {
    const next =
      workspace.preferences.colorScheme === 'dark' ? 'light' : 'dark';
    handleUpdatePrefs({ colorScheme: next });
  };

  const isDarkUi =
    workspace.preferences.colorScheme === 'dark' ||
    (workspace.preferences.colorScheme === 'auto' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Clean En Croissant Header — ZERO permanent Nimi status bars or badges */}
      <header className="sticky top-0 z-30 border-b bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-[1380px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-[var(--bg-elevated)] ring-1 ring-[var(--border-subtle)]">
              <img
                src="./icon.png"
                alt="En Croissant"
                className="h-7 w-7 object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-[var(--text-primary)]">
                <span>En Croissant</span>
                <Crown className="h-3.5 w-3.5 text-[var(--gold)]" />
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                The Ultimate Chess Toolkit
              </div>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav
            aria-label="Primary workspaces"
            className="flex items-center gap-1 rounded-xl border bg-[var(--bg-elevated)] p-1"
          >
            <button
              type="button"
              data-testid="chess-tab-play"
              onClick={() => setActiveTab('play')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'play'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Swords className="h-3.5 w-3.5 text-[var(--accent)]" />
              <span>Board &amp; Engine</span>
            </button>
            <button
              type="button"
              data-testid="chess-tab-library"
              onClick={() => setActiveTab('library')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'library'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5 text-[var(--gold)]" />
              <span>Games &amp; Openings</span>
            </button>
            <button
              type="button"
              data-testid="chess-tab-puzzles"
              onClick={() => setActiveTab('puzzles')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                activeTab === 'puzzles'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Puzzle className="h-3.5 w-3.5 text-amber-500" />
              <span>Puzzles</span>
            </button>
          </nav>

          {/* Right Utilities + On-Demand AI Chess Coach Trigger */}
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-1.5 rounded-lg border bg-[var(--bg-elevated)] px-2 py-1 sm:flex">
              <Palette className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <select
                aria-label="Board theme"
                value={workspace.preferences.boardTheme}
                onChange={(e) =>
                  handleUpdatePrefs({ boardTheme: e.target.value as BoardThemeId })
                }
                className="bg-transparent text-xs font-medium text-[var(--text-secondary)] focus:outline-none"
              >
                {Object.values(BOARD_THEMES).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={cycleColorScheme}
              aria-label={isDarkUi ? 'Switch to light theme' : 'Switch to dark theme'}
              className="rounded-lg border bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {isDarkUi ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              data-testid="chess-open-ai-btn"
              onClick={() => {
                setAiDrawerMode('position');
                setAiOpeningEco(null);
                setAiDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--accent-hover)] dark:text-[#042f2c]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Chess Coach</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === 'play' ? (
          <PlayWorkspace
            activeGameId={activeGameId}
            activeGameTitle={activeGameTitle}
            whiteName={whiteName}
            blackName={blackName}
            startFen={startFen}
            mainline={mainline}
            currentPly={currentPly}
            variations={variations}
            activeVariationId={activeVariationId}
            activeVariationPly={activeVariationPly}
            orientation={orientation}
            boardTheme={workspace.preferences.boardTheme}
            playMode={playMode}
            playerColor={playerColor}
            engineEnabled={workspace.preferences.engineEnabled}
            showBestMoveArrow={workspace.preferences.showBestMoveArrow}
            engineLevel={workspace.preferences.engineLevel}
            engineThinking={engineThinking}
            evaluation={evaluation}
            detectedOpening={detectedOpening}
            coachNotes={activeGameCoachNotes}
            onMakeMove={handleMakeMove}
            onJumpToPly={handleJumpToPly}
            onSelectVariation={handleSelectVariation}
            onPromoteVariation={handlePromoteVariation}
            onFlipBoard={() => setOrientation((prev) => (prev === 'w' ? 'b' : 'w'))}
            onUndoMove={handleUndoMove}
            onNewGame={handleNewGame}
            onLoadFen={handleLoadFen}
            onSaveToLibrary={() => handleSaveCurrentGameToLibrary()}
            onPlayModeChange={(mode) => {
              setPlayMode(mode);
              if (mode === 'vs-engine') {
                setOrientation(playerColor);
              }
            }}
            onPlayerColorChange={(color) => {
              setPlayerColor(color);
              setOrientation(color);
            }}
            onEngineEnabledChange={(enabled) =>
              handleUpdatePrefs({ engineEnabled: enabled })
            }
            onShowArrowChange={(show) =>
              handleUpdatePrefs({ showBestMoveArrow: show })
            }
            onEngineLevelChange={(level: EngineLevelId) =>
              handleUpdatePrefs({ engineLevel: level })
            }
            onPlayEngineBestMove={handlePlayBestMove}
            onOpenAiCoach={() => {
              setAiDrawerMode('position');
              setAiOpeningEco(null);
              setAiDrawerOpen(true);
            }}
          />
        ) : null}

        {activeTab === 'library' ? (
          <LibraryWorkspace
            games={workspace.games}
            bookmarkedOpenings={workspace.bookmarkedOpenings}
            onLoadGame={handleLoadGame}
            onImportGame={(game) => {
              setWorkspace((prev) => ({
                ...prev,
                games: [game, ...prev.games],
              }));
              handleLoadGame(game);
            }}
            onDeleteGame={(gameId) => {
              setWorkspace((prev) => ({
                ...prev,
                games: prev.games.filter((g) => g.id !== gameId),
              }));
              if (activeGameId === gameId) setActiveGameId(null);
            }}
            onLoadOpening={handleLoadOpening}
            onToggleBookmarkOpening={(eco) => {
              setWorkspace((prev) => {
                const exists = prev.bookmarkedOpenings.includes(eco);
                return {
                  ...prev,
                  bookmarkedOpenings: exists
                    ? prev.bookmarkedOpenings.filter((e) => e !== eco)
                    : [...prev.bookmarkedOpenings, eco],
                };
              });
            }}
            onStudyOpeningWithAi={(eco) => {
              setAiDrawerMode('opening');
              setAiOpeningEco(eco);
              setAiDrawerOpen(true);
            }}
          />
        ) : null}

        {activeTab === 'puzzles' ? (
          <PuzzlesWorkspace
            progress={workspace.puzzleProgress}
            boardTheme={workspace.preferences.boardTheme}
            onRecordOutcome={(puzzle: PuzzleItem, outcome: 'solved' | 'failed') => {
              setWorkspace((prev) => ({
                ...prev,
                puzzleProgress: updatePuzzleProgress(
                  prev.puzzleProgress,
                  puzzle,
                  outcome,
                ),
              }));
            }}
            onResetProgress={() => {
              setWorkspace((prev) => ({
                ...prev,
                puzzleProgress: {
                  rating: 1200,
                  solvedIds: [],
                  attemptedIds: [],
                  streak: 0,
                  bestStreak: 0,
                },
              }));
            }}
            onOpenInAnalysis={(fen, title) => {
              handleLoadFen(fen);
              setActiveGameTitle(title);
              setPlayMode('analysis');
              setActiveTab('play');
            }}
          />
        ) : null}
      </main>

      {/* On-Demand AI Chess Coach Drawer (ONLY location where <nimi-model-pill> mounts) */}
      <AiCoachDrawer
        open={aiDrawerOpen}
        initialMode={aiDrawerMode}
        initialOpeningEco={aiOpeningEco}
        fen={currentFen}
        movesSan={activeMovesSan}
        currentPly={activeVariation ? activeVariation.branchPly + activeVariationPly : currentPly}
        detectedOpening={detectedOpening}
        evaluation={evaluation}
        activeGameTitle={activeGameTitle}
        onSaveCoachNote={handleSaveCoachNote}
        onClose={() => setAiDrawerOpen(false)}
      />
    </div>
  );
}
