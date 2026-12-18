import { chooseEngineMove, evaluatePosition } from './engine';
import type { EngineEvaluation, EngineLevelId } from './types';

export interface EngineWorkerRequest {
  readonly id: number;
  readonly kind: 'evaluate' | 'play';
  readonly fen: string;
  readonly level: EngineLevelId;
  readonly depth?: number;
}

export interface EngineWorkerResponse {
  readonly id: number;
  readonly evaluation?: EngineEvaluation;
  readonly error?: string;
}

// Worker thread listener (only executes when loaded inside a Web Worker context).
const maybeWorkerScope =
  typeof self !== 'undefined' &&
  typeof (self as unknown as { postMessage?: unknown }).postMessage === 'function' &&
  typeof window === 'undefined'
    ? (self as unknown as {
        onmessage: ((ev: MessageEvent<EngineWorkerRequest>) => void) | null;
        postMessage: (msg: EngineWorkerResponse) => void;
      })
    : null;

if (maybeWorkerScope) {
  maybeWorkerScope.onmessage = (event: MessageEvent<EngineWorkerRequest>) => {
    const req = event.data;
    try {
      const evaluation =
        req.kind === 'play'
          ? chooseEngineMove(req.fen, req.level)
          : evaluatePosition(req.fen, {
              level: req.level,
              depth: req.depth,
              randomnessCp: 0,
            });
      maybeWorkerScope.postMessage({ id: req.id, evaluation });
    } catch (error) {
      maybeWorkerScope.postMessage({
        id: req.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
}

let sharedWorker: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;
const pending = new Map<
  number,
  {
    resolve: (ev: EngineEvaluation) => void;
    reject: (err: Error) => void;
  }
>();

function getOrCreateWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined' || typeof window === 'undefined') {
    return null;
  }
  if (sharedWorker) return sharedWorker;
  try {
    const worker = new Worker(new URL('./engine-worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.onmessage = (event: MessageEvent<EngineWorkerResponse>) => {
      const res = event.data;
      const entry = pending.get(res.id);
      if (!entry) return;
      pending.delete(res.id);
      if (res.evaluation) {
        entry.resolve(res.evaluation);
      } else {
        entry.reject(new Error(res.error || 'Engine evaluation failed'));
      }
    };
    worker.onerror = () => {
      workerFailed = true;
      sharedWorker?.terminate();
      sharedWorker = null;
      for (const [, entry] of pending) {
        entry.reject(new Error('Engine worker error'));
      }
      pending.clear();
    };
    sharedWorker = worker;
    return worker;
  } catch {
    workerFailed = true;
    return null;
  }
}

export function runEngineAsync(options: {
  readonly kind: 'evaluate' | 'play';
  readonly fen: string;
  readonly level: EngineLevelId;
  readonly depth?: number;
}): Promise<EngineEvaluation> {
  const worker = getOrCreateWorker();
  if (!worker) {
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        try {
          const evaluation =
            options.kind === 'play'
              ? chooseEngineMove(options.fen, options.level)
              : evaluatePosition(options.fen, {
                  level: options.level,
                  depth: options.depth,
                  randomnessCp: 0,
                });
          resolve(evaluation);
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }, 0);
    });
  }

  return new Promise<EngineEvaluation>((resolve, reject) => {
    const id = nextRequestId++;
    pending.set(id, { resolve, reject });
    const req: EngineWorkerRequest = {
      id,
      kind: options.kind,
      fen: options.fen,
      level: options.level,
      depth: options.depth,
    };
    worker.postMessage(req);
  });
}
