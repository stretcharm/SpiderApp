import { parentPort, workerData } from 'worker_threads';
import * as engine from '../engine';

function randomSeed(): string {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

(async () => {
  try {
    const { action, mode, seed, maxAttempts } = (workerData || {}) as { action?: string; mode?: number; seed?: string; maxAttempts?: number };
    if (action === 'analyze') {
      const analysis = engine.analyzeWinnability(mode as number, seed as string | undefined);
      parentPort?.postMessage({ ok: true, analysis });
    } else if (action === 'find') {
      const found = engine.findWinnableSeed(mode as number, randomSeed, maxAttempts || 20);
      parentPort?.postMessage({ ok: true, result: found });
    } else {
      parentPort?.postMessage({ ok: false, error: 'unknown action' });
    }
  } catch (err: any) {
    parentPort?.postMessage({ ok: false, error: String((err && err.stack) || err) });
  }
})();

export {};
