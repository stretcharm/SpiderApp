import { atomicWriteJson, readJsonOrDefault } from './persistence';
import * as winnabilityService from './winnability-service';

const POOL_SIZE = 10;
const MODES = [1, 2, 4] as const;

type PoolEntry = { seed: string; analysis: any };
type PoolState = Record<number, PoolEntry[]>;

let poolPath: string | null = null;
const pools: PoolState = { 1: [], 2: [], 4: [] };
const refilling: Record<number, boolean> = { 1: false, 2: false, 4: false };

function randomSeed(): string {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

function persist(): Promise<void> {
  if (!poolPath) return Promise.resolve();
  return atomicWriteJson(poolPath, { version: 1, pools }).catch((err) => {
    console.warn('[seed-pool] persist failed:', err);
  });
}

async function refill(mode: number): Promise<void> {
  if (refilling[mode]) return;
  refilling[mode] = true;
  let added = false;
  try {
    while ((pools[mode] || []).length < POOL_SIZE) {
      const seed = randomSeed();
      try {
        const analysis = await winnabilityService.analyze(mode, seed);
        pools[mode] = pools[mode] || [];
        pools[mode]!.push({ seed, analysis });
        added = true;
      } catch (err) {
        console.warn(`[seed-pool] analyze failed for mode ${mode}:`, err);
        break;
      }
    }
  } finally {
    refilling[mode] = false;
    if (added) await persist();
  }
}

export async function init(seedPoolFilePath: string): Promise<void> {
  poolPath = seedPoolFilePath;
  try {
    const loaded = await readJsonOrDefault<{ version: number; pools: PoolState } | null>(poolPath, null);
    if (loaded && loaded.pools) {
      for (const mode of MODES) {
        const entries = Array.isArray(loaded.pools[mode]) ? loaded.pools[mode] : [];
        pools[mode] = entries
          .filter((e) => e && typeof e.seed === 'string' && e.analysis)
          .slice(0, POOL_SIZE);
      }
    }
  } catch (err) {
    console.warn('[seed-pool] failed to load persisted pool:', err);
  }
  for (const mode of MODES) {
    void refill(mode);
  }
}

export function takeSeed(mode: number, preferWinnable?: boolean): PoolEntry | null {
  const pool = pools[mode] || [];
  if (pool.length === 0) return null;

  let index = 0;
  if (preferWinnable) {
    const found = pool.findIndex((e) => e.analysis && e.analysis.status === 'likely_winnable');
    if (found < 0) {
      // No winnable entry pooled: return null so the renderer falls back to
      // its live winnable-seed search. If the pool is full, evict the oldest
      // entry so refill (a no-op on a full pool) analyzes a fresh seed that
      // may be winnable; a partial pool is already being refilled.
      if (pool.length >= POOL_SIZE) pool.shift();
      void refill(mode);
      return null;
    }
    index = found;
  }

  const [entry] = pool.splice(index, 1);
  void persist();
  void refill(mode);
  return entry || null;
}

export default { init, takeSeed };
