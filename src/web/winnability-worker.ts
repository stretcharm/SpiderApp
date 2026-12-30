import { analyzeWinnability, findWinnableSeed } from '../engine';

const randomSeed = () => `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;

// Web counterpart of src/main/winnability-worker.ts. Handles one request, then
// the bridge terminates it.
self.onmessage = ({ data }: MessageEvent) => {
  const { action, mode, seed, maxAttempts } = data;
  self.postMessage(action === 'find'
    ? findWinnableSeed(mode, randomSeed, maxAttempts || 20)
    : analyzeWinnability(mode, String(seed)));
};
