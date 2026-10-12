import { vi } from 'vitest';

vi.mock('../src/main/persistence', () => ({
  atomicWriteJson: vi.fn(() => Promise.resolve()),
  readJsonOrDefault: vi.fn()
}));
// analyze never resolves, so background refills never alter the pool.
vi.mock('../src/main/winnability-service', () => ({
  analyze: vi.fn(() => new Promise(() => {}))
}));

import * as persistence from '../src/main/persistence';
import seedPool from '../src/main/seed-pool';

const entry = (seed, status) => ({ seed, analysis: { status } });

async function initWith(mode, entries) {
  persistence.readJsonOrDefault.mockResolvedValue({ version: 1, pools: { [mode]: entries } });
  await seedPool.init('seed-pool.json');
}

describe('seed pool takeSeed', () => {
  it('returns null and keeps the pool intact when winnable is required but none pooled', async () => {
    await initWith(4, [entry('a', 'uncertain'), entry('b', 'uncertain')]);
    expect(seedPool.takeSeed(4, true)).toBeNull();
    // Nothing was consumed: a non-winnable request still gets the first entry, then the second.
    expect(seedPool.takeSeed(4, false).seed).toBe('a');
    expect(seedPool.takeSeed(4, false).seed).toBe('b');
  });

  it('returns the winnable entry when one exists', async () => {
    await initWith(2, [entry('a', 'uncertain'), entry('b', 'likely_winnable'), entry('c', 'uncertain')]);
    expect(seedPool.takeSeed(2, true).seed).toBe('b');
    expect(seedPool.takeSeed(2, false).seed).toBe('a');
  });

  it('returns the first entry when winnable is not required', async () => {
    await initWith(1, [entry('a', 'uncertain'), entry('b', 'likely_winnable')]);
    expect(seedPool.takeSeed(1, false).seed).toBe('a');
  });
});
