const { parentPort } = require('worker_threads');
const engine = require('../engine');

function randomSeed() {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

if (!parentPort) {
  throw new Error('winnability-worker must be run as a Worker thread');
}

parentPort.on('message', async (msg) => {
  const { id, action, mode, seed, maxAttempts } = msg;
  try {
    if (action === 'analyze') {
      const analysis = engine.analyzeWinnability(mode, String(seed));
      parentPort.postMessage({ id, ok: true, analysis });
    } else if (action === 'find') {
      const result = engine.findWinnableSeed(mode, randomSeed, maxAttempts || 20);
      parentPort.postMessage({ id, ok: true, result });
    } else {
      parentPort.postMessage({ id, ok: false, error: 'unknown action' });
    }
  } catch (err) {
    parentPort.postMessage({ id, ok: false, error: String(err && err.stack || err) });
  }
});
