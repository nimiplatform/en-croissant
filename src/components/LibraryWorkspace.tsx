import { useMemo, useState, type ChangeEvent } from 'react';
import {
  BookOpen,
  Download,
  FileUp,
  Play,
  Search,
  Sparkles,
  Star,
  Trash2,
  Trophy,
} from 'lucide-react';
import { detectOpeningFromMoves, STARTER_OPENINGS } from '../chess/openings';
import { formatMoveText, parsePgnString } from '../chess/rules';
import type { GameRecord, OpeningEntry } from '../chess/types';

interface LibraryWorkspaceProps {
  readonly games: readonly GameRecord[];
  readonly bookmarkedOpenings: readonly string[];
  readonly onLoadGame: (game: GameRecord) => void;
  readonly onImportGame: (game: GameRecord) => void;
  readonly onDeleteGame: (gameId: string) => void;
  readonly onLoadOpening: (opening: OpeningEntry) => void;
  readonly onToggleBookmarkOpening: (eco: string) => void;
  readonly onStudyOpeningWithAi: (eco: string) => void;
}

export function LibraryWorkspace({
  games,
  bookmarkedOpenings,
  onLoadGame,
  onImportGame,
  onDeleteGame,
  onLoadOpening,
  onToggleBookmarkOpening,
  onStudyOpeningWithAi,
}: LibraryWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [resultFilter, setResultFilter] = useState<'all' | '1-0' | '0-1' | '1/2-1/2' | '*'>('all');
  const [importOpen, setImportOpen] = useState(false);
  const [pgnDraft, setPgnDraft] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return games.filter((g) => {
      if (resultFilter !== 'all' && g.result !== resultFilter) return false;
      if (!q) return true;
      return `${g.title} ${g.white} ${g.black} ${g.openingName} ${g.eco} ${g.event}`
        .toLowerCase()
        .includes(q);
    });
  }, [games, search, resultFilter]);

  const handleImportSubmit = () => {
    try {
      const parsed = parsePgnString(pgnDraft);
      const detected = detectOpeningFromMoves(parsed.moves);
      const white = parsed.headers.White || 'White';
      const black = parsed.headers.Black || 'Black';
      const title =
        customTitle.trim() ||
        parsed.headers.Event ||
        `${white} vs ${black}`;

      const newGame: GameRecord = {
        id: `user-game-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        event: parsed.headers.Event || 'Imported PGN',
        site: parsed.headers.Site || 'Local Library',
        date: parsed.headers.Date || new Date().toISOString().slice(0, 10).replace(/-/g, '.'),
        white,
        black,
        result: parsed.result,
        eco: parsed.headers.ECO || detected?.eco || 'A00',
        openingName: parsed.headers.Opening || detected?.name || 'Custom Game',
        startFen: parsed.startFen,
        pgn: parsed.pgn,
        moves: parsed.moves,
        isSeeded: false,
        coachNotes: [],
        updatedAt: new Date().toISOString(),
      };

      onImportGame(newGame);
      setImportError(null);
      setPgnDraft('');
      setCustomTitle('');
      setImportOpen(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to parse PGN.');
    }
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPgnDraft(text);
    setImportOpen(true);
    setImportError(null);
    event.target.value = '';
  };

  const handleExportGame = (game: GameRecord) => {
    const blob = new Blob([game.pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${game.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pgn`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto grid w-full max-w-[1380px] grid-cols-1 gap-5 px-4 py-4 lg:grid-cols-[1.2fr_1fr]">
      {/* LEFT COLUMN: PGN Game Library */}
      <section className="space-y-3.5">
        <div className="ec-card space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-[var(--gold)]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                PGN Game Library ({games.length})
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
                <FileUp className="h-3.5 w-3.5" />
                Upload .pgn
                <input
                  type="file"
                  accept=".pgn,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setImportOpen((prev) => !prev);
                  setImportError(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] dark:text-[#042f2c]"
              >
                Import PGN
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player, title, ECO, or opening..."
                className="ec-input w-full py-1.5 pr-3 pl-8 text-xs"
              />
            </div>
            <div className="flex items-center gap-1 text-xs">
              {(['all', '1-0', '0-1', '1/2-1/2'] as const).map((res) => (
                <button
                  key={res}
                  type="button"
                  onClick={() => setResultFilter(res)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                    resultFilter === res
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {res === 'all' ? 'All' : res}
                </button>
              ))}
            </div>
          </div>

          {importOpen ? (
            <div className="space-y-2 rounded-xl border bg-[var(--bg-elevated)] p-3 text-xs">
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Optional game title (defaults to Event or White vs Black)"
                className="ec-input w-full px-2.5 py-1.5 text-xs"
              />
              <textarea
                rows={4}
                value={pgnDraft}
                onChange={(e) => setPgnDraft(e.target.value)}
                placeholder={'[Event "Club Game"]\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'}
                className="ec-input w-full px-2.5 py-1.5 font-mono text-[11px]"
              />
              {importError ? (
                <div className="font-medium text-red-500">{importError}</div>
              ) : null}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-lg border px-3 py-1.5 text-xs text-[var(--text-secondary)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImportSubmit}
                  className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#042f2c]"
                >
                  Validate &amp; Save PGN
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Game Cards */}
        <div className="space-y-2.5">
          {filteredGames.map((game) => (
            <article
              key={game.id}
              data-testid={`library-game-${game.id}`}
              className="ec-card space-y-2 p-4 transition hover:border-[var(--border-strong)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {game.title}
                    </h3>
                    <span className="rounded bg-[var(--gold-soft)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--gold)]">
                      {game.eco}
                    </span>
                    <span className="rounded border bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                      {game.result}
                    </span>
                    {game.coachNotes.length > 0 ? (
                      <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-text)]">
                        {game.coachNotes.length} Coach Note{game.coachNotes.length > 1 ? 's' : ''}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 text-xs text-[var(--text-secondary)]">
                    <strong>{game.white}</strong>
                    {game.whiteElo ? ` (${game.whiteElo})` : ''} vs{' '}
                    <strong>{game.black}</strong>
                    {game.blackElo ? ` (${game.blackElo})` : ''} · {game.event} ({game.date})
                  </div>
                  {game.description ? (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {game.description}
                    </p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLoadGame(game)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] dark:text-[#042f2c]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Analyze
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExportGame(game)}
                    title="Export PGN"
                    aria-label={`Export ${game.title} as PGN`}
                    className="rounded-lg border bg-[var(--bg-elevated)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  {!game.isSeeded ? (
                    <button
                      type="button"
                      onClick={() => onDeleteGame(game.id)}
                      title="Delete saved game"
                      aria-label={`Delete ${game.title}`}
                      className="rounded-lg border bg-[var(--bg-elevated)] p-1.5 text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="truncate rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-muted)]">
                {formatMoveText(game.moves.slice(0, 14), '')}
                {game.moves.length > 14 ? ` … (${Math.ceil(game.moves.length / 2)} moves)` : ''}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* RIGHT COLUMN: ECO Openings Explorer & Repertoire */}
      <section className="space-y-3.5">
        <div className="ec-card p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--accent)]" />
              <h2 className="text-sm font-bold text-[var(--text-primary)]">
                ECO Openings Explorer &amp; Repertoire
              </h2>
            </div>
            <span className="text-xs text-[var(--text-muted)]">
              {bookmarkedOpenings.length} bookmarked
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Load flagship ECO opening lines directly onto the analysis board, star favorites for your personal repertoire, or build a trap briefing with AI Chess Coach.
          </p>
        </div>

        <div className="space-y-2.5">
          {STARTER_OPENINGS.map((op) => {
            const bookmarked = bookmarkedOpenings.includes(op.eco);
            return (
              <article
                key={op.eco}
                data-testid={`opening-card-${op.eco}`}
                className="ec-card space-y-2.5 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[var(--gold-soft)] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[var(--gold)]">
                        {op.eco}
                      </span>
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {op.name}
                      </h3>
                      <span className="rounded border bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                        {op.side}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-[var(--accent-text)]">
                      {formatMoveText(op.moves)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleBookmarkOpening(op.eco)}
                    aria-label={bookmarked ? `Remove ${op.name} bookmark` : `Bookmark ${op.name}`}
                    className={`rounded-lg border p-1.5 transition ${
                      bookmarked
                        ? 'border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {op.summary}
                </p>

                <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-[var(--text-muted)]">
                  {op.keyPlans.map((plan, idx) => (
                    <li key={idx}>{plan}</li>
                  ))}
                </ul>

                <div className="rounded-lg border border-amber-500/20 bg-[var(--gold-soft)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Key Trap: </strong>
                  {op.keyTrap}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onLoadOpening(op)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] dark:text-[#042f2c]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Load on Board
                  </button>
                  <button
                    type="button"
                    onClick={() => onStudyOpeningWithAi(op.eco)}
                    className="inline-flex items-center gap-1.5 rounded-lg border bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Study Plan
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
