const path = require('path');
const { Worker } = require('worker_threads');

/**
 * Tiny inline LRU cache.
 * @param {number} max
 */
function createLruCache(max) {
  const map = new Map();
  return {
    get(key) {
      if (!map.has(key)) return undefined;
      const val = map.get(key);
      map.delete(key);
      map.set(key, val);
      return val;
    },
    set(key, val) {
      if (map.has(key)) map.delete(key);
      map.set(key, val);
      if (map.size > max) {
        const oldest = map.keys().next().value;
        if (oldest !== undefined) map.delete(oldest);
      }
    },
    has(key) {
      return map.has(key);
    },
    get size() {
      return map.size;
    }
  };
}

/** @type {import('worker_threads').Worker | null} */
let worker = null;
let nextId = 1;
/** @type {Map<number, { resolve: Function, reject: Function }>} */
const pending = new Map();
const analyzeCache = createLruCache(50);

function getWorker() {
  if (worker) return worker;

  const workerPath = path.join(__dirname, 'winnability-worker.js');
  worker = new Worker(workerPath, {});

  worker.on('message', (msg) => {
    const entry = pending.get(msg.id);
    if (!entry) return;
    pending.delete(msg.id);
    if (msg.ok) {
      entry.resolve(msg.analysis !== undefined ? msg.analysis : msg.result);
    } else {
      entry.reject(new Error(msg.error || 'worker error'));
    }
  });

  const resetWorker = (reason) => {
    const err = new Error(reason);
    for (const entry of pending.values()) entry.reject(err);
    pending.clear();
    worker = null;
  };

  worker.on('error', (err) => {
    console.error('[winnability-service] worker error:', err);
    resetWorker(String(err));
  });

  worker.on('exit', (code) => {
    if (code !== 0) {
      console.warn('[winnability-service] worker exited with code', code);
      resetWorker(`worker exited with code ${code}`);
    }
  });

  return worker;
}

function sendRequest(action, mode, seed, maxAttempts) {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const msg = { id, action, mode };
    if (seed !== undefined) msg.seed = seed;
    if (maxAttempts !== undefined) msg.maxAttempts = maxAttempts;
    getWorker().postMessage(msg);
  });
}

/**
 * @param {number} mode
 * @param {string} seed
 * @returns {Promise<any>}
 */
function analyze(mode, seed) {
  const cacheKey = `analyze:${mode}:${seed}`;
  const cached = analyzeCache.get(cacheKey);
  if (cached !== undefined) return Promise.resolve(cached);

  return sendRequest('analyze', mode, seed).then((result) => {
    analyzeCache.set(cacheKey, result);
    return result;
  });
}

/**
 * @param {number} mode
 * @param {number} [maxAttempts]
 * @returns {Promise<any>}
 */
function find(mode, maxAttempts) {
  return sendRequest('find', mode, undefined, maxAttempts);
}

module.exports = { analyze, find, createLruCache };
