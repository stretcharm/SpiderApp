// Regression coverage for #101: the deterministic node-count budget lives in
// src/engine/winnability.ts now, but the worker call site must still keep a
// wall-clock cap as an outer safety net, returning "uncertain" (not a partial
// rating) if a request never comes back in time.
vi.mock('worker_threads', () => {
  class FakeWorker {
    constructor() {
      this._listeners = {};
    }
    on(event, cb) {
      (this._listeners[event] || (this._listeners[event] = [])).push(cb);
      return this;
    }
    postMessage() {
      // Never respond — simulates a worker stuck on a pathologically slow analysis.
    }
  }
  return { Worker: FakeWorker };
});

describe('winnability-service outer safety net (#101)', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('resolves to an "uncertain" result instead of hanging when the worker never responds', async () => {
    const { analyze } = await import('../src/main/winnability-service');

    const promise = analyze(2, 'hung-worker-seed-101');
    await vi.advanceTimersByTimeAsync(5000);
    const result = await promise;

    expect(result.status).toBe('uncertain');
    expect(typeof result.runsCompleted).toBe('number');
    expect(typeof result.difficulty).toBe('string');
  });
});
