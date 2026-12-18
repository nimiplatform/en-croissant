import {
  getNimiShell,
  isNimiConnectionRequiredResult,
  waitForNimiShell,
  type NimiAppScope,
  type NimiShellElement,
} from '@nimiplatform/app-shell';
import type {
  NimiAppIntegrationProvider,
  NimiIntegrationProviderOperation,
} from '@nimiplatform/sdk/app';
import { CURATED_PUZZLES } from '../chess/puzzles';
import { formatMoveText } from '../chess/rules';
import { loadWorkspace } from '../chess/storage';
import type { EnCroissantWorkspace } from '../chess/types';
import { guardNimiRuntime, type RequireRuntimeFn } from './runtime';

export const EN_CROISSANT_CHESS_INTEGRATION_ID =
  'io.github.nimiplatform.en-croissant.chess.v1';
export const EN_CROISSANT_CHESS_DISPLAY_NAME = 'En Croissant · Chess Studio';
export const CHESS_LIST_GAMES_OP = 'chess.list_games';
export const CHESS_GET_STATS_OP = 'chess.get_stats';

export interface ChessListGamesInput {
  readonly query?: string;
  readonly eco?: string;
  readonly result?: '1-0' | '0-1' | '1/2-1/2' | '*' | 'all';
  readonly limit?: number;
}

export interface ExportedChessGameSummary {
  readonly id: string;
  readonly title: string;
  readonly event: string;
  readonly date: string;
  readonly white: string;
  readonly black: string;
  readonly result: '1-0' | '0-1' | '1/2-1/2' | '*';
  readonly eco: string;
  readonly openingName: string;
  readonly moveCount: number;
  readonly coachNoteCount: number;
  readonly isSeeded: boolean;
  readonly moveExcerpt: string;
}

export interface ChessListGamesOutput {
  readonly generatedAt: string;
  readonly totalMatching: number;
  readonly games: readonly ExportedChessGameSummary[];
}

export interface ChessGetStatsOutput {
  readonly generatedAt: string;
  readonly totalGames: number;
  readonly seededGames: number;
  readonly userSavedGames: number;
  readonly totalCoachNotes: number;
  readonly bookmarkedOpeningsCount: number;
  readonly bookmarkedOpenings: readonly string[];
  readonly puzzleRating: number;
  readonly puzzlesSolved: number;
  readonly puzzlesTotal: number;
  readonly puzzleStreak: number;
  readonly puzzleBestStreak: number;
  readonly engineLevel: string;
}

const LIST_GAMES_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    query: { type: 'string', maxLength: 120 },
    eco: { type: 'string', maxLength: 8 },
    result: { type: 'string', enum: ['1-0', '0-1', '1/2-1/2', '*', 'all'] },
    limit: { type: 'integer', minimum: 1, maximum: 50 },
  },
});

const LIST_GAMES_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    generatedAt: { type: 'string' },
    totalMatching: { type: 'integer' },
    games: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          title: { type: 'string' },
          event: { type: 'string' },
          date: { type: 'string' },
          white: { type: 'string' },
          black: { type: 'string' },
          result: { type: 'string' },
          eco: { type: 'string' },
          openingName: { type: 'string' },
          moveCount: { type: 'integer' },
          coachNoteCount: { type: 'integer' },
          isSeeded: { type: 'boolean' },
          moveExcerpt: { type: 'string' },
        },
        required: [
          'id',
          'title',
          'event',
          'date',
          'white',
          'black',
          'result',
          'eco',
          'openingName',
          'moveCount',
          'coachNoteCount',
          'isSeeded',
          'moveExcerpt',
        ],
      },
    },
  },
  required: ['generatedAt', 'totalMatching', 'games'],
});

const GET_STATS_INPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {},
});

const GET_STATS_OUTPUT_SCHEMA = JSON.stringify({
  type: 'object',
  additionalProperties: false,
  properties: {
    generatedAt: { type: 'string' },
    totalGames: { type: 'integer' },
    seededGames: { type: 'integer' },
    userSavedGames: { type: 'integer' },
    totalCoachNotes: { type: 'integer' },
    bookmarkedOpeningsCount: { type: 'integer' },
    bookmarkedOpenings: { type: 'array', items: { type: 'string' } },
    puzzleRating: { type: 'integer' },
    puzzlesSolved: { type: 'integer' },
    puzzlesTotal: { type: 'integer' },
    puzzleStreak: { type: 'integer' },
    puzzleBestStreak: { type: 'integer' },
    engineLevel: { type: 'string' },
  },
  required: [
    'generatedAt',
    'totalGames',
    'seededGames',
    'userSavedGames',
    'totalCoachNotes',
    'bookmarkedOpeningsCount',
    'bookmarkedOpenings',
    'puzzleRating',
    'puzzlesSolved',
    'puzzlesTotal',
    'puzzleStreak',
    'puzzleBestStreak',
    'engineLevel',
  ],
});

export const EN_CROISSANT_CHESS_OPERATIONS: readonly NimiIntegrationProviderOperation[] =
  Object.freeze([
    {
      name: CHESS_LIST_GAMES_OP,
      displayName: 'List PGN chess games',
      description:
        'List saved and classic grandmaster PGN games in En Croissant with players, ECO opening, result, move count, coach note count, and move excerpt.',
      inputSchemaJson: LIST_GAMES_INPUT_SCHEMA,
      outputSchemaJson: LIST_GAMES_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
    {
      name: CHESS_GET_STATS_OP,
      displayName: 'Get chess studio & puzzle statistics',
      description:
        'Return En Croissant library counts, saved coach notes, bookmarked ECO openings, and tactical puzzle Elo rating and streak statistics.',
      inputSchemaJson: GET_STATS_INPUT_SCHEMA,
      outputSchemaJson: GET_STATS_OUTPUT_SCHEMA,
      effect: 'read',
      supportsCancel: false,
      retryPolicy: 'none',
    },
  ]);

export function selectChessGamesSnapshot(
  workspace: EnCroissantWorkspace,
  input: ChessListGamesInput = {},
  nowIso: string = new Date().toISOString(),
): ChessListGamesOutput {
  const query = input.query?.trim().toLowerCase() ?? '';
  const ecoNeedle = input.eco?.trim().toUpperCase() ?? '';
  const resultFilter =
    input.result === '1-0' ||
    input.result === '0-1' ||
    input.result === '1/2-1/2' ||
    input.result === '*'
      ? input.result
      : 'all';
  const rawLimit =
    typeof input.limit === 'number' && Number.isFinite(input.limit)
      ? Math.trunc(input.limit)
      : 25;
  const limit = Math.max(1, Math.min(50, rawLimit));

  const matched = workspace.games.filter((g) => {
    if (resultFilter !== 'all' && g.result !== resultFilter) return false;
    if (ecoNeedle && !g.eco.toUpperCase().startsWith(ecoNeedle)) return false;
    if (query) {
      const hay = `${g.title} ${g.white} ${g.black} ${g.openingName} ${g.event} ${g.eco}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  const games: ExportedChessGameSummary[] = matched.slice(0, limit).map((g) => ({
    id: g.id,
    title: g.title,
    event: g.event,
    date: g.date,
    white: g.white,
    black: g.black,
    result: g.result,
    eco: g.eco,
    openingName: g.openingName,
    moveCount: Math.ceil(g.moves.length / 2),
    coachNoteCount: g.coachNotes.length,
    isSeeded: g.isSeeded,
    moveExcerpt: formatMoveText(g.moves.slice(0, 12)),
  }));

  return {
    generatedAt: nowIso,
    totalMatching: matched.length,
    games,
  };
}

export function selectChessStatsSnapshot(
  workspace: EnCroissantWorkspace,
  nowIso: string = new Date().toISOString(),
): ChessGetStatsOutput {
  const seededGames = workspace.games.filter((g) => g.isSeeded).length;
  const userSavedGames = workspace.games.length - seededGames;
  const totalCoachNotes = workspace.games.reduce(
    (sum, g) => sum + g.coachNotes.length,
    0,
  );

  return {
    generatedAt: nowIso,
    totalGames: workspace.games.length,
    seededGames,
    userSavedGames,
    totalCoachNotes,
    bookmarkedOpeningsCount: workspace.bookmarkedOpenings.length,
    bookmarkedOpenings: [...workspace.bookmarkedOpenings],
    puzzleRating: workspace.puzzleProgress.rating,
    puzzlesSolved: workspace.puzzleProgress.solvedIds.length,
    puzzlesTotal: CURATED_PUZZLES.length,
    puzzleStreak: workspace.puzzleProgress.streak,
    puzzleBestStreak: workspace.puzzleProgress.bestStreak,
    engineLevel: workspace.preferences.engineLevel,
  };
}

export function dispatchChessIntegrationOperation(
  readWorkspace: () => EnCroissantWorkspace,
  operation: string,
  inputJson: string,
  nowIso: string = new Date().toISOString(),
): unknown {
  let parsed: unknown = {};
  if (inputJson && inputJson.trim().length > 0) {
    try {
      parsed = JSON.parse(inputJson) as unknown;
    } catch {
      throw new Error('CHESS_INVALID_INPUT');
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('CHESS_INVALID_INPUT');
  }
  const obj = parsed as Record<string, unknown>;

  if (operation === CHESS_LIST_GAMES_OP) {
    return selectChessGamesSnapshot(
      readWorkspace(),
      {
        query: typeof obj.query === 'string' ? obj.query : undefined,
        eco: typeof obj.eco === 'string' ? obj.eco : undefined,
        result:
          obj.result === '1-0' ||
          obj.result === '0-1' ||
          obj.result === '1/2-1/2' ||
          obj.result === '*' ||
          obj.result === 'all'
            ? obj.result
            : undefined,
        limit: typeof obj.limit === 'number' ? obj.limit : undefined,
      },
      nowIso,
    );
  }

  if (operation === CHESS_GET_STATS_OP) {
    return selectChessStatsSnapshot(readWorkspace(), nowIso);
  }

  throw new Error('CHESS_UNSUPPORTED_OPERATION');
}

export async function serveChessIntegrationScope(
  provider: NimiAppIntegrationProvider,
  readWorkspace: () => EnCroissantWorkspace,
  signal: AbortSignal,
  options: { readonly nowIso?: () => string } = {},
): Promise<void> {
  const target = await provider.registerProvider({
    integrationId: EN_CROISSANT_CHESS_INTEGRATION_ID,
    displayName: EN_CROISSANT_CHESS_DISPLAY_NAME,
    skill:
      'Read saved and classic grandmaster PGN games, coach annotations, bookmarked ECO openings, and tactical puzzle Elo statistics from En Croissant.',
    operations: [...EN_CROISSANT_CHESS_OPERATIONS],
  });

  try {
    while (!signal.aborted) {
      let batch;
      try {
        batch = await provider.pollProvider({ waitMs: 25000 });
      } catch {
        if (signal.aborted) break;
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }

      for (const call of batch.calls) {
        if (signal.aborted) return;
        let resultJson = '';
        let errorCode = '';
        try {
          if (call.targetRef !== target.targetRef) {
            throw new Error('CHESS_TARGET_MISMATCH');
          }
          const payload = dispatchChessIntegrationOperation(
            readWorkspace,
            call.operation,
            call.inputJson,
            options.nowIso?.() ?? new Date().toISOString(),
          );
          resultJson = JSON.stringify(payload);
        } catch (cause) {
          resultJson = '';
          errorCode =
            cause instanceof Error && /^CHESS_[A-Z_]+$/.test(cause.message)
              ? cause.message
              : 'CHESS_OPERATION_FAILED';
        }
        if (!signal.aborted) {
          await provider
            .completeProvider({
              callId: call.callId,
              resultJson,
              errorCode,
            })
            .catch(() => undefined);
        }
      }
    }
  } finally {
    await provider
      .unregisterProvider({ targetRef: target.targetRef })
      .catch(() => undefined);
  }
}

/**
 * Resolves `scope.client.integration` directly without importing runtime SDK code.
 */
export function resolveIntegrationProviderFromScope(
  scope: NimiAppScope,
): NimiAppIntegrationProvider | null {
  const candidate = (
    scope.client as { integration?: Partial<NimiAppIntegrationProvider> }
  ).integration;
  if (
    candidate &&
    typeof candidate.registerProvider === 'function' &&
    typeof candidate.unregisterProvider === 'function' &&
    typeof candidate.pollProvider === 'function' &&
    typeof candidate.completeProvider === 'function'
  ) {
    return candidate as NimiAppIntegrationProvider;
  }
  return null;
}

/**
 * On-demand helper for integration runtime requests (explicitly omits `action`).
 */
export async function requestChessIntegrationScope(
  requireRuntimeFn: RequireRuntimeFn = guardNimiRuntime,
): Promise<NimiAppScope | null> {
  const guard = await requireRuntimeFn({
    feature: 'En Croissant Chess Integration',
  });
  if (isNimiConnectionRequiredResult(guard) || !guard.ok) {
    return null;
  }
  return guard.scope;
}

/**
 * Passively attaches to `<nimi-shell>` and registers `io.github.nimiplatform.en-croissant.chess.v1`
 * whenever a connected Runtime scope provides `scope.client.integration`.
 */
export function attachChessIntegrationProvider(
  options: {
    readonly shell?: NimiShellElement | null;
    readonly readWorkspace?: () => EnCroissantWorkspace;
  } = {},
): () => void {
  const readWorkspace = options.readWorkspace ?? loadWorkspace;
  let disposed = false;
  let activeController: AbortController | null = null;
  let activeScopeRef: NimiAppScope | null = null;
  let boundShell: NimiShellElement | null = null;

  const stopCurrent = () => {
    activeController?.abort();
    activeController = null;
    activeScopeRef = null;
  };

  const startForScope = (scope: NimiAppScope | null | undefined) => {
    if (disposed) return;
    if (!scope || scope.signal.aborted) {
      stopCurrent();
      return;
    }
    if (activeScopeRef === scope) return;
    stopCurrent();

    const provider = resolveIntegrationProviderFromScope(scope);
    if (!provider) return;

    const controller = new AbortController();
    activeController = controller;
    activeScopeRef = scope;

    const onScopeAbort = () => controller.abort();
    scope.signal.addEventListener('abort', onScopeAbort, { once: true });

    void serveChessIntegrationScope(provider, readWorkspace, controller.signal)
      .catch(() => undefined)
      .finally(() => {
        scope.signal.removeEventListener('abort', onScopeAbort);
        if (activeController === controller) {
          activeController = null;
          activeScopeRef = null;
        }
      });
  };

  const onScopeChange = (event: Event) => {
    const detail = (event as CustomEvent<{ scope?: NimiAppScope | null }>).detail;
    startForScope(detail?.scope ?? null);
  };

  const onDisconnected = () => stopCurrent();
  const onRevoked = () => stopCurrent();

  const bind = (shell: NimiShellElement) => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    startForScope(shell.scope);
  };

  const immediate = options.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    stopCurrent();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
