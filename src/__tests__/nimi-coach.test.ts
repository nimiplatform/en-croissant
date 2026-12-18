import { describe, expect, it, vi } from 'vitest';
import { STARTER_OPENINGS } from '../chess/openings';
import {
  buildPositionCoachMessages,
  parseOpeningStudyResponse,
  parsePositionCoachResponse,
  streamPositionCoach,
} from '../nimi/coach';
import {
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  SLOT_CHESS_COACH,
} from '../nimi/runtime';

describe('AI Chess Coach prompts, parsers & streaming', () => {
  it('grounds position coach prompt in FEN, PGN moves, ECO opening, and engine eval', () => {
    const messages = buildPositionCoachMessages({
      fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      movesSan: ['e4', 'c5'],
      currentPly: 2,
      openingLabel: 'B20 Sicilian Defense',
      evaluation: {
        scoreCp: 32,
        mateIn: null,
        bestMoveUci: 'g1f3',
        bestMoveSan: 'Nf3',
        pvSan: ['Nf3', 'd6', 'd4'],
        depth: 2,
        nodes: 1200,
        fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
      },
      question: 'Should I play Nf3 or Nc3?',
    });

    expect(messages).toHaveLength(2);
    expect(messages[1].text).toContain('B20 Sicilian Defense');
    expect(messages[1].text).toContain('1. e4 c5');
    expect(messages[1].text).toContain('+0.3');
    expect(messages[1].text).toContain('Nf3');
    expect(messages[1].text).toContain('Should I play Nf3 or Nc3?');
  });

  it('parses fenced JSON coaching output and gracefully falls back on plain prose', () => {
    const structured = parsePositionCoachResponse(
      `Here is your coaching breakdown:\n\`\`\`json\n${JSON.stringify({
        headline: 'White holds central initiative',
        summary: 'White has smooth development and targets d5.',
        evaluationVerdict: 'Slight edge for White (+0.4).',
        strategicPlans: ['Play d4 to open the center', 'Castle kingside quickly'],
        tacticalThreats: ['Watch for ...Qa5+ forks'],
        blunderCheck: 'No tactical blunders detected.',
        candidateMoves: [
          { move: 'Nf3', idea: 'Develops knight and prepares d4' },
          { move: 'c3', idea: 'Alapin setup supporting d4' },
        ],
      })}\n\`\`\``,
    );

    expect(structured.headline).toBe('White holds central initiative');
    expect(structured.strategicPlans).toHaveLength(2);
    expect(structured.candidateMoves[0]).toEqual({
      move: 'Nf3',
      idea: 'Develops knight and prepares d4',
    });

    const prose = parsePositionCoachResponse(
      'White stands slightly better after controlling the center.\n\nFocus on castling kingside before opening the e-file.',
    );
    expect(prose.summary).toContain('controlling the center');
    expect(prose.strategicPlans.length).toBeGreaterThan(0);

    const study = parseOpeningStudyResponse(
      `\`\`\`json\n${JSON.stringify({
        title: 'Najdorf Counterplay Plan',
        overview: 'Fight dynamically for the d5 square.',
        keyTraps: ['Poisoned Pawn b2 trap'],
        studyDrills: ['Play 5 blitz games from 5...a6'],
        middlegameIdeas: ['Exchange sacrifice on c3'],
      })}\n\`\`\``,
      'Fallback',
    );
    expect(study.title).toBe('Najdorf Counterplay Plan');
    expect(study.keyTraps).toContain('Poisoned Pawn b2 trap');
    expect(study.studyDrills).toHaveLength(1);
  });

  it('streams AI Coach deltas via chess_coach slot and handles connection-required cleanly', async () => {
    const blocked = await streamPositionCoach({
      request: {
        fen: STARTER_OPENINGS[0].fen,
        movesSan: STARTER_OPENINGS[0].moves,
        currentPly: STARTER_OPENINGS[0].moves.length,
      },
      requireRuntimeFn: async () => ({
        ok: false,
        reason: 'disconnected',
        reasonCode: NIMI_CONNECTION_REQUIRED_REASON_CODE,
        prompted: true,
      }),
    });
    expect(blocked).toEqual({ status: 'connection-required' });

    const requireSpy = vi.fn(async () => ({
      ok: true as const,
      scope: {
        signal: new AbortController().signal,
        client: {
          ai: {
            text: {
              streamTurn: async () => ({
                cancel: async () => undefined,
                async *[Symbol.asyncIterator]() {
                  yield {
                    type: 'delta',
                    text: '{"headline":"Najdorf Tension","summary":"Sharp battle.","evaluationVerdict":"Equal","strategicPlans":["...b5"],"tacticalThreats":["Bg5"],"blunderCheck":"Clean","candidateMoves":[{"move":"Be3","idea":"English Attack"}]}',
                  };
                  yield { type: 'completed' };
                },
              }),
            },
          },
        },
      } as never,
    }));

    const chunks: string[] = [];
    const ok = await streamPositionCoach({
      request: {
        fen: STARTER_OPENINGS[0].fen,
        movesSan: STARTER_OPENINGS[0].moves,
        currentPly: STARTER_OPENINGS[0].moves.length,
      },
      onDelta: (c) => chunks.push(c),
      requireRuntimeFn: requireSpy,
    });

    expect(requireSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ai',
        slotId: SLOT_CHESS_COACH,
      }),
    );
    expect(chunks.length).toBe(1);
    expect(ok.status).toBe('completed');
    if (ok.status === 'completed') {
      expect(ok.data.headline).toBe('Najdorf Tension');
      expect(ok.data.candidateMoves[0]?.move).toBe('Be3');
    }
  });
});
