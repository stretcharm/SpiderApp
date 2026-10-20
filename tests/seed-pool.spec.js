import { vi } from 'vitest';

vi.mock('../src/main/persistence', () => ({
  atomicWriteJson: vi.fn(() => Promise.resolve()),
  readJsonOrDefault: vi.fn()
}));
vi.mock('../src/main/winnability-service', () => ({
  analyze: vi.fn()
}));

import * as persistence from '../src/main/persistence';
import * as winnabilityService from '../src/main/winnability-service';
import seedPool from '../src/main/seed-pool';

const entry = (seed, status) => ({ seed, analysis: { status } });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function initWith(mode, entries, winnableEntries = []) {
  persistence.readJsonOrDefault.mockResolvedValue({
    version: 2,
    pools: { [mode]: entries },
    winnablePools: { [mode]: winnableEntries }
  });
  await seedPool.init('seed-pool.json');
}

beforeEach(() => {
  // By default analyze never resolves, so background refills never alter the pool.
  winnabilityService.analyze.mockImplementation(() => new Promise(() => {}));
});

describe('seed pool takeSeed', () => {
  it('returns null when winnable is required but none pooled', async () => {
    const full = Array.from({ length: 10 }, (_, i) => entry(`s${i}`, 'uncertain'));
    await initWith(4, full);
    expect(seedPool.takeSeed(4, true)).toBeNull();
    // The general pool is left intact for normal deals.
    expect(seedPool.takeSeed(4, false).seed).toBe('s0');
  });

  it('takes from the winnable pool first', async () => {
    await initWith(2, [entry('a', 'likely_winnable')], [entry('w1', 'likely_winnable'), entry('w2', 'likely_winnable')]);
    expect(seedPool.takeSeed(2, true).seed).toBe('w1');
    expect(seedPool.takeSeed(2, true).seed).toBe('w2');
    // Winnable pool drained: falls back to a winnable seed in the general pool.
    expect(seedPool.takeSeed(2, true).seed).toBe('a');
    expect(seedPool.takeSeed(2, true)).toBeNull();
  });

  it('returns the winnable entry from the general pool when one exists', async () => {
    await initWith(2, [entry('a', 'uncertain'), entry('b', 'likely_winnable'), entry('c', 'uncertain')]);
    expect(seedPool.takeSeed(2, true).seed).toBe('b');
    expect(seedPool.takeSeed(2, false).seed).toBe('a');
  });

  it('returns the first general entry when winnable is not required', async () => {
    await initWith(1, [entry('a', 'uncertain'), entry('b', 'likely_winnable')], [entry('w', 'likely_winnable')]);
    expect(seedPool.takeSeed(1, false).seed).toBe('a');
  });

  it('drops non-winnable entries from a persisted winnable pool', async () => {
    await initWith(4, [], [entry('bad', 'uncertain'), entry('good', 'likely_winnable')]);
    expect(seedPool.takeSeed(4, true).seed).toBe('good');
  });

  it('loads version 1 files with no winnable pool', async () => {
    persistence.readJsonOrDefault.mockResolvedValue({ version: 1, pools: { 4: [entry('a', 'likely_winnable')] } });
    await seedPool.init('seed-pool.json');
    expect(seedPool.takeSeed(4, true).seed).toBe('a');
  });

  it('returns null for an unknown mode', async () => {
    await initWith(4, [entry('a', 'uncertain')]);
    expect(seedPool.takeSeed(3, false)).toBeNull();
  });
});

// Fresh module instance per test: earlier tests leave refills hung on a never-resolving analyze.
async function freshPool(analyzeImpl) {
  vi.resetModules();
  const persistenceFresh = await import('../src/main/persistence');
  const serviceFresh = await import('../src/main/winnability-service');
  const { default: pool } = await import('../src/main/seed-pool');
  // The mocked module survives resetModules, so clear calls from earlier tests.
  serviceFresh.analyze.mockReset();
  serviceFresh.analyze.mockImplementation(analyzeImpl);
  persistenceFresh.readJsonOrDefault.mockResolvedValue(null);
  return { pool, analyze: serviceFresh.analyze };
}

const settle = async () => { for (let i = 0; i < 150; i += 1) await flush(); };

describe('seed pool refill', () => {
  it('fills the general pool first, then the winnable pool once winnable mode is used', async () => {
    let n = 0;
    let stalled = false;
    // Alternate winnable/uncertain results until stalled.
    const { pool, analyze } = await freshPool(() => stalled
      ? new Promise(() => {})
      : Promise.resolve({ status: (n++ % 2 === 0) ? 'likely_winnable' : 'uncertain' }));
    await pool.init('seed-pool.json');
    await settle();
    // Winnable mode not used yet: only the general pools (3 modes) are filled.
    expect(analyze).toHaveBeenCalledTimes(30);

    // First winnable request comes from the general pool and starts the winnable fill.
    expect(pool.takeSeed(2, true).analysis.status).toBe('likely_winnable');
    await settle();
    stalled = true;

    // General pool: 10 entries in mixed order (unbiased by status).
    const general = [];
    for (let i = 0; i < 10; i += 1) general.push(pool.takeSeed(2, false));
    expect(general.every(Boolean)).toBe(true);
    expect(general.some((e) => e.analysis.status === 'uncertain')).toBe(true);

    for (let i = 0; i < 10; i += 1) {
      const e = pool.takeSeed(2, true);
      expect(e).not.toBeNull();
      expect(e.analysis.status).toBe('likely_winnable');
    }
  });

  it('caps analyses per refill when no seed rates winnable', async () => {
    const { pool, analyze } = await freshPool((mode) =>
      Promise.resolve({ status: mode === 1 ? 'likely_winnable' : 'uncertain' }));
    await pool.init('seed-pool.json');
    await settle();
    analyze.mockClear();
    expect(pool.takeSeed(4, true)).toBeNull();
    await settle();
    // One refill run for mode 4 (10 general + 30 discarded), then it stops.
    expect(analyze.mock.calls.filter(([mode]) => mode === 4).length).toBe(40);
  });

  it('pauses refills during a live search and resumes after', async () => {
    const { pool, analyze } = await freshPool(() => Promise.resolve({ status: 'uncertain' }));
    let finish;
    const search = pool.withRefillsPaused(() => new Promise((resolve) => { finish = resolve; }));
    await pool.init('seed-pool.json');
    await settle();
    expect(analyze).not.toHaveBeenCalled();
    finish('found');
    await expect(search).resolves.toBe('found');
    await settle();
    expect(analyze).toHaveBeenCalledTimes(30);
  });
});
