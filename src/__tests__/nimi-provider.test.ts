import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultWorkspace } from '../chess/storage';
import {
  CHESS_GET_STATS_OP,
  CHESS_LIST_GAMES_OP,
  dispatchChessIntegrationOperation,
  EN_CROISSANT_CHESS_INTEGRATION_ID,
  EN_CROISSANT_CHESS_OPERATIONS,
  requestChessIntegrationScope,
  serveChessIntegrationScope,
  type ChessGetStatsOutput,
  type ChessListGamesOutput,
} from '../nimi/chess-provider';
import { NIMI_CONNECTION_REQUIRED_REASON_CODE } from '../nimi/runtime';

describe('Cross-app Chess Integration Provider (integration.provide)', () => {
  it('declares chess.list_games and chess.get_stats with strict read/non-retry contract', () => {
    expect(EN_CROISSANT_CHESS_INTEGRATION_ID).toBe(
      'io.github.nimiplatform.en-croissant.chess.v1',
    );
    expect(EN_CROISSANT_CHESS_OPERATIONS.map((op) => op.name)).toEqual([
      CHESS_LIST_GAMES_OP,
      CHESS_GET_STATS_OP,
    ]);
    for (const op of EN_CROISSANT_CHESS_OPERATIONS) {
      expect(op.effect).toBe('read');
      expect(op.retryPolicy).toBe('none');
      expect(op.supportsCancel).toBe(false);
    }
  });

  it('dispatches chess.list_games with filtering and chess.get_stats accurately', () => {
    const ws = createDefaultWorkspace();

    const listResult = dispatchChessIntegrationOperation(
      () => ws,
      CHESS_LIST_GAMES_OP,
      JSON.stringify({ query: 'Kasparov' }),
      '2026-12-18T10:00:00.000Z',
    ) as ChessListGamesOutput;
    expect(listResult.totalMatching).toBe(1);
    expect(listResult.games[0]?.white).toBe('Garry Kasparov');
    expect(listResult.games[0]?.eco).toBe('B07');

    const statsResult = dispatchChessIntegrationOperation(
      () => ws,
      CHESS_GET_STATS_OP,
      '{}',
      '2026-12-18T10:00:00.000Z',
    ) as ChessGetStatsOutput;
    expect(statsResult.totalGames).toBe(ws.games.length);
    expect(statsResult.puzzleRating).toBe(1200);
    expect(statsResult.bookmarkedOpenings).toContain('B90');

    expect(() =>
      dispatchChessIntegrationOperation(() => ws, 'chess.unknown', '{}'),
    ).toThrow('CHESS_UNSUPPORTED_OPERATION');
  });

  it('registers provider, completes polled integration calls, and unregisters on abort', async () => {
    const ws = createDefaultWorkspace();
    const controller = new AbortController();
    let pollCount = 0;

    const completeSpy = vi.fn(async () => {
      controller.abort();
      return { ok: true };
    });
    const unregisterSpy = vi.fn(async () => ({ ok: true }));
    const registerSpy = vi.fn(async () => ({
      targetRef: 'target-en-croissant-1',
    }));

    const fakeProvider = {
      registerProvider: registerSpy,
      pollProvider: vi.fn(async () => {
        pollCount += 1;
        if (pollCount === 1) {
          return {
            calls: [
              {
                callId: 'call-1',
                targetRef: 'target-en-croissant-1',
                operation: CHESS_GET_STATS_OP,
                inputJson: '{}',
              },
            ],
          };
        }
        return { calls: [] };
      }),
      completeProvider: completeSpy,
      unregisterProvider: unregisterSpy,
    } as unknown as NimiAppIntegrationProvider;

    await serveChessIntegrationScope(fakeProvider, () => ws, controller.signal, {
      nowIso: () => '2026-12-18T10:00:00.000Z',
    });

    expect(registerSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        integrationId: EN_CROISSANT_CHESS_INTEGRATION_ID,
      }),
    );
    expect(completeSpy).toHaveBeenCalledTimes(1);
    const completedCallArg = (completeSpy.mock.calls as unknown as Array<Array<{
      callId: string;
      resultJson: string;
      errorCode: string;
    }>>)[0]?.[0];
    expect(completedCallArg?.errorCode).toBe('');
    const parsedStats = JSON.parse(completedCallArg?.resultJson ?? '{}') as ChessGetStatsOutput;
    expect(parsedStats.totalGames).toBe(4);
    expect(unregisterSpy).toHaveBeenCalledWith({
      targetRef: 'target-en-croissant-1',
    });
  });

  it('omits action field when requesting integration runtime scope', async () => {
    const spy = vi.fn(async () => ({
      ok: false as const,
      reason: 'disconnected' as const,
      reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
      prompted: true,
    }));

    await requestChessIntegrationScope(spy);
    expect(spy).toHaveBeenCalledTimes(1);
    const arg = (spy.mock.calls as unknown as Array<Array<Record<string, unknown>>>)[0]?.[0];
    expect(arg).toEqual({ feature: 'En Croissant Chess Integration' });
    expect('action' in (arg ?? {})).toBe(false);
  });
});
