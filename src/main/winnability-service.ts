import path from 'path';
import { Worker } from 'worker_threads';

// Tiny inline LRU cache: Map preserves insertion order; on access we delete+re-insert to make it "most recent".
export function createLruCache<K, V>(max: number) {
  const map = new Map<K, V>();
  return {
    get(key: K): V | undefined {
      if (!map.has(key)) return undefined;
      const val = map.get(key) as V;
      map.delete(key);
      map.set(key, val);
      return val;
    },
    set(key: K, val: V): void {
      if (map.has(key)) map.delete(key);
      map.set(key, val);
      if (map.size > max) {
        // Evict oldest (first entry in insertion order)
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
    },
    has(key: K): boolean {
      return map.has(key);
    },
    get size(): number {
      return map.size;
    }
  };
}

type PendingEntry = { resolve: (val: any) => void; reject: (err: any) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, PendingEntry>();
const analyzeCache = createLruCache<string, any>(50);

// Outer wall-clock safety net only (see src/engine/winnability.ts, which now
// uses a deterministic node-count budget internally). This just guards against
// a pathologically slow/starved machine hanging a caller forever; if it fires,
// we report "uncertain" instead of waiting on (or returning) a partial rating.
const ANALYZE_SAFETY_TIMEOUT_MS = 5000;
const UNCERTAIN_RESULT = { status: 'uncertain', runsCompleted: 0, difficulty: 'challenging', score: 50, winRate: 0 };

function getWorker(): Worker {
  if (worker) return worker;

  const workerPath = path.join(__dirname, 'winnability-worker.js');
  worker = new Worker(workerPath, {});

  worker.on('message', (msg: { id: number; ok: boolean; analysis?: any; result?: any; error?: string }) => {
    const entry = pending.get(msg.id);
    if (!entry) return;
    pending.delete(msg.id);
    if (msg.ok) {
      entry.resolve(msg.analysis !== undefined ? msg.analysis : msg.result);
    } else {
      entry.reject(new Error(msg.error || 'worker error'));
    }
  });

  const resetWorker = (reason: string) => {
    const err = new Error(reason);
    for (const entry of pending.values()) entry.reject(err);
    pending.clear();
    worker = null;
  };

  worker.on('error', (err: Error) => {
    console.error('[winnability-service] worker error:', err);
    resetWorker(String(err));
  });

  worker.on('exit', (code: number) => {
    if (code !== 0) {
      console.warn('[winnability-service] worker exited with code', code);
      resetWorker(`worker exited with code ${code}`);
    }
  });

  return worker;
}

function sendRequest(action: string, mode: number, seed?: string, maxAttempts?: number): Promise<any> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const msg: Record<string, unknown> = { id, action, mode };
    if (seed !== undefined) msg['seed'] = seed;
    if (maxAttempts !== undefined) msg['maxAttempts'] = maxAttempts;
    getWorker().postMessage(msg);
  });
}

export function analyze(mode: number, seed: string): Promise<any> {
  const cacheKey = `analyze:${mode}:${seed}`;
  const cached = analyzeCache.get(cacheKey);
  if (cached !== undefined) return Promise.resolve(cached);

  const request = sendRequest('analyze', mode, seed).then((result) => {
    analyzeCache.set(cacheKey, result);
    return result;
  });
  // Swallow a late rejection/resolution after the safety timeout already won
  // the race below, so it doesn't surface as an unhandled rejection.
  request.catch(() => {});

  const timeout = new Promise<any>((resolve) => {
    setTimeout(() => resolve(UNCERTAIN_RESULT), ANALYZE_SAFETY_TIMEOUT_MS);
  });

  return Promise.race([request, timeout]);
}

export function find(mode: number, maxAttempts?: number): Promise<any> {
  return sendRequest('find', mode, undefined, maxAttempts);
}

export default { analyze, find, createLruCache };
