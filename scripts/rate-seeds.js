#!/usr/bin/env node
/*
 * rate-seeds.js — standalone difficulty-rating tool for Spider deals.
 *
 * Uses the same beam-search difficulty estimator the game uses
 * (src/engine/winnability.ts, compiled to dist/). Build the engine first:
 *
 *     npm run build:ts
 *
 * Usage (call node directly, or `npm run rate-seeds -- <args>`):
 *   Generate seeds (one per line) to a file or stdout:
 *     node scripts/rate-seeds.js gen <count> [--out seeds.txt]
 *
 *   Rate every seed in a file:
 *     node scripts/rate-seeds.js rate <seeds-file> [--mode=2|4] [--csv] [--out ratings.csv]
 *
 *   Generate and rate in one step:
 *     node scripts/rate-seeds.js gen <count> --mode=4 --rate [--out ratings.csv] [--csv]
 *
 * Note on flags: prefer the "--mode=4" (equals) form. With "npm run", a
 * space-separated "--mode 4" can be swallowed by npm before it reaches the
 * script. (As a fallback the script also accepts a bare trailing "1|2|4".)
 *
 * Seeds file format: one seed per line. A line may be either
 *     <seed>
 *   or
 *     <mode>,<seed>
 * The per-line mode (1/2/4) overrides --mode. Blank lines and lines starting
 * with '#' are ignored.
 *
 * Output columns:
 *   mode, seed, score (0-100), difficulty, status, peak, depthToEmptyCol,
 *   solved, ms
 * 'peak' is the best board-health the beam reached (higher = easier);
 * 'depthToEmptyCol' is how many moves in the beam first emptied a column
 * (-1 = never within budget); 'solved' is true only if the beam stumbled
 * onto a full solution.
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

let engine;
try {
  engine = require(path.join(__dirname, '..', 'dist', 'engine'));
} catch (err) {
  console.error('Could not load compiled engine from dist/. Run `npm run build:ts` first.');
  console.error(String(err && err.message ? err.message : err));
  process.exit(1);
}

if (typeof engine.analyzeWinnabilityDetailed !== 'function') {
  console.error('dist/engine is stale (missing analyzeWinnabilityDetailed). Run `npm run build:ts`.');
  process.exit(1);
}

function randomSeed() {
  return `${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
}

function parseArgs(argv) {
  const opts = { mode: 2, modeExplicit: false, out: null, csv: false, rate: false, positional: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    // Accept both "--flag value" and "--flag=value" (the latter survives npm
    // arg-forwarding quirks where `npm run ... -- --mode 4` can drop --mode).
    const eq = a.indexOf('=');
    const flag = a.startsWith('--') && eq !== -1 ? a.slice(0, eq) : a;
    const inlineVal = a.startsWith('--') && eq !== -1 ? a.slice(eq + 1) : null;
    if (flag === '--mode') { opts.mode = Number(inlineVal !== null ? inlineVal : argv[++i]); opts.modeExplicit = true; }
    else if (flag === '--out') { opts.out = inlineVal !== null ? inlineVal : argv[++i]; }
    else if (flag === '--csv') { opts.csv = true; }
    else if (flag === '--rate') { opts.rate = true; }
    else if (a.startsWith('--')) { console.error(`Unknown flag: ${a}`); process.exit(1); }
    else { opts.positional.push(a); }
  }
  // Fallback: if npm stripped "--mode" and left a bare "1|2|4" as a positional,
  // treat that trailing number as the mode.
  if (!opts.modeExplicit && opts.positional.length > 1) {
    const last = opts.positional[opts.positional.length - 1];
    if (/^[124]$/.test(last)) { opts.mode = Number(opts.positional.pop()); opts.modeExplicit = true; }
  }
  return opts;
}

function generateSeeds(count) {
  const seeds = [];
  const seen = new Set();
  while (seeds.length < count) {
    const s = randomSeed();
    if (seen.has(s)) continue;
    seen.add(s);
    seeds.push(s);
  }
  return seeds;
}

// Parses a seeds file into [{ mode, seed }]. Per-line "mode,seed" wins over
// the default mode passed in.
function readSeedsFile(file, defaultMode) {
  const raw = fs.readFileSync(file, 'utf-8');
  const out = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const comma = trimmed.indexOf(',');
    if (comma !== -1 && /^[124]$/.test(trimmed.slice(0, comma).trim())) {
      out.push({ mode: Number(trimmed.slice(0, comma).trim()), seed: trimmed.slice(comma + 1).trim() });
    } else {
      out.push({ mode: defaultMode, seed: trimmed });
    }
  }
  return out;
}

function rateOne(mode, seed) {
  const t0 = Date.now();
  const detail = engine.analyzeWinnabilityDetailed(mode, seed);
  const ms = Date.now() - t0;
  const r = detail.result;
  return {
    mode,
    seed,
    score: r.score,
    difficulty: r.difficulty,
    status: r.status,
    peak: Number.isFinite(detail.peak) ? Math.round(detail.peak) : detail.peak,
    depthToEmptyCol: detail.depthToFirstEmptyColumn,
    solved: detail.solved,
    ms
  };
}

const COLUMNS = ['mode', 'seed', 'score', 'difficulty', 'status', 'peak', 'depthToEmptyCol', 'solved', 'ms'];

function toCsv(rows) {
  const lines = [COLUMNS.join(',')];
  for (const row of rows) lines.push(COLUMNS.map((c) => row[c]).join(','));
  return lines.join('\n') + '\n';
}

function toTable(rows) {
  const widths = {};
  for (const c of COLUMNS) widths[c] = c.length;
  for (const row of rows) for (const c of COLUMNS) widths[c] = Math.max(widths[c], String(row[c]).length);
  const fmt = (vals) => COLUMNS.map((c) => String(vals[c]).padEnd(widths[c])).join('  ');
  const header = {};
  for (const c of COLUMNS) header[c] = c;
  const lines = [fmt(header), COLUMNS.map((c) => '-'.repeat(widths[c])).join('  ')];
  for (const row of rows) lines.push(fmt(row));
  return lines.join('\n') + '\n';
}

function summarize(rows) {
  const byTier = {};
  for (const row of rows) byTier[row.difficulty] = (byTier[row.difficulty] || 0) + 1;
  const order = ['easy', 'moderate', 'challenging', 'hard', 'very_hard'];
  const parts = order.filter((t) => byTier[t]).map((t) => `${t}: ${byTier[t]}`);
  const avg = rows.reduce((s, r) => s + r.score, 0) / rows.length;
  return `\n${rows.length} seed(s) rated | avg score ${avg.toFixed(1)} | ${parts.join(', ')}\n`;
}

function output(text, outPath) {
  if (outPath) {
    fs.writeFileSync(outPath, text, 'utf-8');
    process.stderr.write(`Wrote ${outPath}\n`);
  } else {
    process.stdout.write(text);
  }
}

function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  const opts = parseArgs(argv.slice(1));

  if (cmd === 'gen') {
    const count = Number(opts.positional[0]);
    if (!Number.isInteger(count) || count <= 0) {
      console.error('Usage: rate-seeds gen <count> [--mode m] [--rate] [--out file] [--csv]');
      process.exit(1);
    }
    const seeds = generateSeeds(count);

    if (!opts.rate) {
      output(seeds.join('\n') + '\n', opts.out);
      return;
    }
    const rows = seeds.map((seed) => rateOne(opts.mode, seed));
    output(opts.csv ? toCsv(rows) : toTable(rows), opts.out);
    if (!opts.out) process.stdout.write(summarize(rows));
    return;
  }

  if (cmd === 'rate') {
    const file = opts.positional[0];
    if (!file) {
      console.error('Usage: rate-seeds rate <seeds-file> [--mode m] [--csv] [--out file]');
      process.exit(1);
    }
    const entries = readSeedsFile(file, opts.mode);
    if (entries.length === 0) {
      console.error('No seeds found in file.');
      process.exit(1);
    }
    const rows = entries.map(({ mode, seed }) => rateOne(mode, seed));
    output(opts.csv ? toCsv(rows) : toTable(rows), opts.out);
    if (!opts.out) process.stdout.write(summarize(rows));
    return;
  }

  console.error('Usage:');
  console.error('  rate-seeds gen <count> [--mode 2|4] [--rate] [--out file] [--csv]');
  console.error('  rate-seeds rate <seeds-file> [--mode 2|4] [--csv] [--out file]');
  process.exit(1);
}

main();
