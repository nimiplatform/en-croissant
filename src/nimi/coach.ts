import type {
  NimiLocalAppTextMessage,
  NimiLocalAppTextTurnEvent,
} from '@nimiplatform/sdk/app';
import { formatEvalScore } from '../chess/engine';
import { formatMoveText } from '../chess/rules';
import type { EngineEvaluation, OpeningEntry } from '../chess/types';
import {
  guardNimiRuntime,
  isNimiConnectionRequiredResult,
  registerActiveNimiOperation,
  SLOT_CHESS_COACH,
  type RequireRuntimeFn,
} from './runtime';

export interface PositionCoachRequest {
  readonly fen: string;
  readonly movesSan: readonly string[];
  readonly currentPly: number;
  readonly openingLabel?: string | null;
  readonly evaluation?: EngineEvaluation | null;
  readonly question?: string;
}

export interface PositionCoachAnalysis {
  readonly headline: string;
  readonly summary: string;
  readonly evaluationVerdict: string;
  readonly strategicPlans: readonly string[];
  readonly tacticalThreats: readonly string[];
  readonly blunderCheck: string;
  readonly candidateMoves: readonly {
    readonly move: string;
    readonly idea: string;
  }[];
  readonly rawText: string;
}

export interface OpeningStudyRequest {
  readonly opening: Pick<OpeningEntry, 'eco' | 'name' | 'side' | 'moves' | 'summary'>;
  readonly studyGoal: string;
  readonly currentFen?: string;
}

export interface OpeningStudyPlan {
  readonly title: string;
  readonly overview: string;
  readonly keyTraps: readonly string[];
  readonly studyDrills: readonly string[];
  readonly middlegameIdeas: readonly string[];
  readonly rawText: string;
}

export type CoachStreamOutcome<T> =
  | { readonly status: 'completed'; readonly data: T }
  | { readonly status: 'connection-required' }
  | { readonly status: 'canceled' }
  | { readonly status: 'failed'; readonly message: string };

function extractJsonBlock(rawText: string): string | null {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]?.trim()) {
    return fenced[1].trim();
  }
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  return rawText.slice(start, end + 1).trim();
}

function toStringArray(value: unknown, limit = 6): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
    .slice(0, limit);
}

export function buildPositionCoachMessages(
  req: PositionCoachRequest,
): readonly NimiLocalAppTextMessage[] {
  const turn = req.fen.split(' ')[1] === 'b' ? 'Black' : 'White';
  const pgnLine =
    req.movesSan.length > 0 ? formatMoveText(req.movesSan.slice(0, req.currentPly)) : '(Starting position)';
  const evalText = req.evaluation
    ? `${formatEvalScore(req.evaluation)} (depth ${req.evaluation.depth}, best move: ${req.evaluation.bestMoveSan ?? 'none'}, PV: ${req.evaluation.pvSan.join(' ') || 'n/a'})`
    : 'Not computed';

  const focus = req.question?.trim()
    ? `Player question: ${req.question.trim()}`
    : 'Explain the strategic plans, tactical threats, blunder/inaccuracy assessment, and top candidate moves.';

  return [
    {
      role: 'system',
      text: [
        'You are En Croissant AI Chess Coach, a concise, accurate FIDE-level chess instructor.',
        'Ground all analysis strictly in the provided FEN, PGN move sequence, and local engine evaluation. Never invent pieces on empty squares.',
        'Respond with a brief human-readable overview followed by a fenced ```json block matching:',
        '{"headline":"...","summary":"2-3 sentence takeaway","evaluationVerdict":"...","strategicPlans":["..."],"tacticalThreats":["..."],"blunderCheck":"...","candidateMoves":[{"move":"SAN","idea":"why"}]}',
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        focus,
        `Side to move: ${turn}`,
        `Current Ply: ${req.currentPly} of ${req.movesSan.length}`,
        `Opening: ${req.openingLabel || 'Unclassified / Custom position'}`,
        `FEN: ${req.fen}`,
        `PGN Moves: ${pgnLine}`,
        `Local Engine Eval: ${evalText}`,
      ].join('\n'),
    },
  ];
}

export function parsePositionCoachResponse(rawText: string): PositionCoachAnalysis {
  const cleaned = rawText.trim();
  const jsonText = extractJsonBlock(cleaned);
  if (jsonText) {
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const headline =
          typeof parsed.headline === 'string' && parsed.headline.trim()
            ? parsed.headline.trim()
            : 'Position & Game Analysis';
        const summary =
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : cleaned.replace(/```[\s\S]*?```/g, '').trim() || headline;
        const evaluationVerdict =
          typeof parsed.evaluationVerdict === 'string' && parsed.evaluationVerdict.trim()
            ? parsed.evaluationVerdict.trim()
            : 'Balanced tension — follow concrete candidate lines.';
        const strategicPlans = toStringArray(parsed.strategicPlans);
        const tacticalThreats = toStringArray(parsed.tacticalThreats);
        const blunderCheck =
          typeof parsed.blunderCheck === 'string' && parsed.blunderCheck.trim()
            ? parsed.blunderCheck.trim()
            : 'No immediate tactical blunder flagged in the recent sequence.';

        const candidateMoves: { move: string; idea: string }[] = [];
        if (Array.isArray(parsed.candidateMoves)) {
          for (const item of parsed.candidateMoves) {
            if (item && typeof item === 'object' && !Array.isArray(item)) {
              const obj = item as Record<string, unknown>;
              const move = typeof obj.move === 'string' ? obj.move.trim() : '';
              const idea = typeof obj.idea === 'string' ? obj.idea.trim() : '';
              if (move && idea) candidateMoves.push({ move, idea });
            } else if (typeof item === 'string' && item.trim()) {
              candidateMoves.push({ move: item.trim(), idea: 'Candidate continuation' });
            }
          }
        }

        return {
          headline,
          summary,
          evaluationVerdict,
          strategicPlans,
          tacticalThreats,
          blunderCheck,
          candidateMoves: candidateMoves.slice(0, 5),
          rawText: cleaned,
        };
      }
    } catch {
      // Fall through to prose fallback.
    }
  }

  const prose = cleaned.replace(/```[\s\S]*?```/g, '').trim() || cleaned;
  const paragraphs = prose
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return {
    headline: 'AI Chess Coach Position Review',
    summary: paragraphs[0] ?? 'Position evaluated.',
    evaluationVerdict: paragraphs[1] ?? 'Review candidate moves with the local engine.',
    strategicPlans: paragraphs.slice(1, 3),
    tacticalThreats: [],
    blunderCheck: 'Compare recent moves against the engine evaluation bar to spot inaccuracies.',
    candidateMoves: [],
    rawText: cleaned,
  };
}

export function buildOpeningStudyMessages(
  req: OpeningStudyRequest,
): readonly NimiLocalAppTextMessage[] {
  const moveLine = formatMoveText(req.opening.moves);
  return [
    {
      role: 'system',
      text: [
        'You are En Croissant AI Chess Coach building a focused opening repertoire drill and trap briefing.',
        'Provide practical, concrete opening ideas and traps accurate to the named ECO opening.',
        'Include a fenced ```json block with keys:',
        '{"title":"...","overview":"...","keyTraps":["..."],"studyDrills":["..."],"middlegameIdeas":["..."]}',
      ].join('\n'),
    },
    {
      role: 'user',
      text: [
        `ECO: ${req.opening.eco} — ${req.opening.name} (${req.opening.side} repertoire)`,
        `Mainline: ${moveLine}`,
        `Baseline summary: ${req.opening.summary}`,
        `Study Goal: ${req.studyGoal.trim() || 'Key traps, typical pawn breaks, and a practical training drill'}`,
        req.currentFen ? `Current board FEN: ${req.currentFen}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    },
  ];
}

export function parseOpeningStudyResponse(
  rawText: string,
  fallbackTitle: string,
): OpeningStudyPlan {
  const cleaned = rawText.trim();
  const jsonText = extractJsonBlock(cleaned);
  if (jsonText) {
    try {
      const parsed = JSON.parse(jsonText) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return {
          title:
            typeof parsed.title === 'string' && parsed.title.trim()
              ? parsed.title.trim()
              : fallbackTitle,
          overview:
            typeof parsed.overview === 'string' && parsed.overview.trim()
              ? parsed.overview.trim()
              : cleaned.replace(/```[\s\S]*?```/g, '').trim() || fallbackTitle,
          keyTraps: toStringArray(parsed.keyTraps),
          studyDrills: toStringArray(parsed.studyDrills),
          middlegameIdeas: toStringArray(parsed.middlegameIdeas),
          rawText: cleaned,
        };
      }
    } catch {
      // Fallback to plain prose parsing.
    }
  }

  const prose = cleaned.replace(/```[\s\S]*?```/g, '').trim() || cleaned;
  return {
    title: fallbackTitle,
    overview: prose,
    keyTraps: [],
    studyDrills: [],
    middlegameIdeas: [],
    rawText: cleaned,
  };
}

async function runCoachTextStream(options: {
  readonly feature: string;
  readonly messages: readonly NimiLocalAppTextMessage[];
  readonly signal?: AbortSignal;
  readonly onDelta?: (chunk: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<
  | { readonly status: 'completed'; readonly text: string }
  | { readonly status: 'connection-required' }
  | { readonly status: 'canceled' }
  | { readonly status: 'failed'; readonly message: string }
> {
  const requireFn = options.requireRuntimeFn ?? guardNimiRuntime;
  const runtime = await requireFn({
    feature: options.feature,
    action: 'ai',
    slotId: SLOT_CHESS_COACH,
    signal: options.signal,
  });

  if (isNimiConnectionRequiredResult(runtime) || !runtime.ok) {
    return { status: 'connection-required' };
  }

  const { scope } = runtime;
  if (options.signal?.aborted || scope.signal.aborted) {
    return { status: 'canceled' };
  }

  let fullText = '';
  let aborted = false;

  const stream = await scope.client.ai.text.streamTurn({
    selection: { slotId: SLOT_CHESS_COACH },
    messages: options.messages,
  });

  const cancelStream = () => {
    aborted = true;
    void stream.cancel().catch(() => undefined);
  };

  const unregister = registerActiveNimiOperation(cancelStream);
  options.signal?.addEventListener('abort', cancelStream, { once: true });
  scope.signal.addEventListener('abort', cancelStream, { once: true });

  try {
    for await (const event of stream as AsyncIterable<NimiLocalAppTextTurnEvent>) {
      if (aborted || options.signal?.aborted || scope.signal.aborted) {
        return { status: 'canceled' };
      }
      if (event.type === 'delta' && event.text) {
        fullText += event.text;
        options.onDelta?.(event.text, fullText);
      } else if (event.type === 'failed') {
        const hint = event.actionHint ? ` (${event.actionHint})` : '';
        return {
          status: 'failed',
          message: `${event.reasonCode || 'AI Chess Coach failed'}${hint}`,
        };
      } else if (event.type === 'completed') {
        return { status: 'completed', text: fullText };
      }
    }
    return aborted ? { status: 'canceled' } : { status: 'completed', text: fullText };
  } catch (error) {
    if (aborted || options.signal?.aborted || scope.signal.aborted) {
      return { status: 'canceled' };
    }
    return {
      status: 'failed',
      message: error instanceof Error ? error.message : String(error),
    };
  } finally {
    unregister();
    options.signal?.removeEventListener('abort', cancelStream);
    scope.signal.removeEventListener('abort', cancelStream);
  }
}

export async function streamPositionCoach(options: {
  readonly request: PositionCoachRequest;
  readonly signal?: AbortSignal;
  readonly onDelta?: (chunk: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<CoachStreamOutcome<PositionCoachAnalysis>> {
  const result = await runCoachTextStream({
    feature: 'AI Chess Coach — Position & Game Annotation',
    messages: buildPositionCoachMessages(options.request),
    signal: options.signal,
    onDelta: options.onDelta,
    requireRuntimeFn: options.requireRuntimeFn,
  });

  if (result.status !== 'completed') return result;
  return {
    status: 'completed',
    data: parsePositionCoachResponse(result.text),
  };
}

export async function streamOpeningStudyPlan(options: {
  readonly request: OpeningStudyRequest;
  readonly signal?: AbortSignal;
  readonly onDelta?: (chunk: string, accumulated: string) => void;
  readonly requireRuntimeFn?: RequireRuntimeFn;
}): Promise<CoachStreamOutcome<OpeningStudyPlan>> {
  const result = await runCoachTextStream({
    feature: 'AI Chess Coach — Opening & Study Plan',
    messages: buildOpeningStudyMessages(options.request),
    signal: options.signal,
    onDelta: options.onDelta,
    requireRuntimeFn: options.requireRuntimeFn,
  });

  if (result.status !== 'completed') return result;
  return {
    status: 'completed',
    data: parseOpeningStudyResponse(
      result.text,
      `${options.request.opening.eco} ${options.request.opening.name} Study Plan`,
    ),
  };
}
