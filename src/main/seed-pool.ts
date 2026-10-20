import { atomicWriteJson, readJsonOrDefault } from './persistence';
import * as winnabilityService from './winnability-service';

const POOL_SIZE = 10;
// Caps analyses per refill run so a run of non-winnable results (e.g. every
// analysis hitting the safety timeout) can't keep the worker busy forever.
const MAX_REFILL_ATTEMPTS = POOL_SIZE * 4;
const MODES = [1, 2, 4] as const;

type PoolEntry = { seed: string; analysis: any };
type PoolState = Record<number, PoolEntry[]>;

let poolPath: string | null = null;
// `pools` holds seeds as analyzed (any status) for normal deals. `winnablePools`
// holds only `likely_winnable` seeds so Winnable Game Guarantee mode never has
// to wait on a live search while background refills keep up.
const pools: PoolState = { 1: [], 2: [], 4: [] };
const winnablePools: PoolState = { 1: [], 2: [], 4: [] };
const refilling: Record<number, boolean> = { 1: false, 2: false, 4: false };
// The winnable pools are only filled once Winnable Game Guarantee has been
// used (a preferWinnable request, or winnable seeds persisted from one), so
// players who never enable it don't pay for the extra analyses.
let winnableWanted = false;
// Live winnable searches in progress; refills pause so they don't queue
// ahead of the search in the shared worker.
let liveSearches = 0;

function randomSeed(): string {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

function isWinnable(entry: PoolEntry | undefined): boolean {
  return !!(entry && entry.analysis && entry.analysis.status === 'likely_winnable');
}

function needsRefill(mode: number): boolean {
  return pools[mode]!.length < POOL_SIZE || (winnableWanted && winnablePools[mode]!.length < POOL_SIZE);
}

function persist(): Promise<void> {
  if (!poolPath) return Promise.resolve();
  return atomicWriteJson(poolPath, { version: 2, pools, winnablePools }).catch((err) => {
    console.warn('[seed-pool] persist failed:', err);
  });
}

async function refill(mode: number): Promise<void> {
  if (refilling[mode]) return;
  refilling[mode] = true;
  let added = false;
  let attempts = 0;
  try {
    while (liveSearches === 0 && needsRefill(mode) && attempts < MAX_REFILL_ATTEMPTS) {
      attempts += 1;
      const seed = randomSeed();
      try {
        const analysis = await winnabilityService.analyze(mode, seed);
        const entry = { seed, analysis };
        // Fill the general pool first, regardless of status, so normal deals
        // keep their unbiased difficulty mix; only then divert winnable seeds.
        if (pools[mode]!.length < POOL_SIZE) {
          pools[mode]!.push(entry);
          added = true;
        } else if (winnableWanted && isWinnable(entry) && winnablePools[mode]!.length < POOL_SIZE) {
          winnablePools[mode]!.push(entry);
          added = true;
        }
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

function loadEntries(source: PoolState | undefined, mode: number): PoolEntry[] {
  const entries = source && Array.isArray(source[mode]) ? source[mode]! : [];
  return entries
    .filter((e) => e && typeof e.seed === 'string' && e.analysis)
    .slice(0, POOL_SIZE);
}

export async function init(seedPoolFilePath: string): Promise<void> {
  poolPath = seedPoolFilePath;
  try {
    const loaded = await readJsonOrDefault<{ version: number; pools: PoolState; winnablePools?: PoolState } | null>(poolPath, null);
    if (loaded && loaded.pools) {
      for (const mode of MODES) {
        pools[mode] = loadEntries(loaded.pools, mode);
        // Version 1 files have no winnable pool; it is filled by refill.
        winnablePools[mode] = loadEntries(loaded.winnablePools, mode).filter(isWinnable);
        if (winnablePools[mode]!.length > 0) winnableWanted = true;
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
  const pool = pools[mode];
  if (!pool) return null;
  let entry: PoolEntry | undefined;

  if (preferWinnable) {
    winnableWanted = true;
    const winnable = winnablePools[mode]!;
    if (winnable.length > 0) {
      entry = winnable.shift();
    } else {
      // Winnable pool drained: a winnable seed in the general pool will do.
      const found = pool.findIndex(isWinnable);
      if (found >= 0) [entry] = pool.splice(found, 1);
    }
  } else {
    entry = pool.shift();
  }

  // Returning null lets the renderer fall back to its live search/analysis.
  if (!entry) {
    void refill(mode);
    return null;
  }
  void persist();
  void refill(mode);
  return entry;
}

// Runs a live winnable search with background refills paused, then resumes them.
export async function withRefillsPaused<T>(search: () => Promise<T>): Promise<T> {
  liveSearches += 1;
  try {
    return await search();
  } finally {
    liveSearches -= 1;
    if (liveSearches === 0) {
      for (const mode of MODES) void refill(mode);
    }
  }
}

export default { init, takeSeed, withRefillsPaused };
