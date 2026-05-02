const { parentPort, workerData } = require('worker_threads');
const engine = require('../engine');

function randomSeed() {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

(async () => {
  try {
    const { action, mode, seed, maxAttempts } = workerData || {};
    if (action === 'analyze') {
      const analysis = engine.analyzeWinnability(mode, seed);
      parentPort.postMessage({ ok: true, analysis });
    } else if (action === 'find') {
      const found = engine.findWinnableSeed(mode, randomSeed, maxAttempts || 20);
      parentPort.postMessage({ ok: true, result: found });
    } else {
      parentPort.postMessage({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    parentPort.postMessage({ ok: false, error: String(err && err.stack || err) });
  }
})();
