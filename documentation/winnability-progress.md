# Winnability / Difficulty Estimation — Progress

_Last updated: 2026-06-26_

## Goal

Give each non-trivial deal (2- and 4-suit) a meaningful **difficulty estimate**,
computed cheaply in the background, and keep a small pool of ready-to-play
seeds with difficulty pre-computed so starting a new game is instant.

## Current approach: proxy-metric beam search

Implemented in [`src/engine/winnability.ts`](../src/engine/winnability.ts).

We do **not** try to solve the deal. Solving Spider is NP-hard, and our engine
clones the full game state on every move (`applyCommand`), so we can only push a
few thousand nodes/second — nowhere near what an actual solver needs to reach
the 150–330-move solutions real games require.

Instead `analyzeWinnability(mode, seed)` runs a **shallow, bounded, deterministic
beam search** and reads difficulty off how much board-clearing *progress* it can
make:

- Beam width 40, max depth 80, ~800 ms budget per seed.
- At each depth: expand every frontier state, dedupe by board signature, keep
  the 40 healthiest boards by a board-health heuristic, record the best health
  reached (`peak`).
- `boardHealth` rewards completed runs, empty columns and long same-suit runs;
  penalizes face-down cards and buried low cards (see
  [`documentation/Diff_rating.md`](./Diff_rating.md) for the rationale behind
  each component).

The single most useful signal is **`peak`** — the best board-health reached.
Higher peak ⇒ more of the board got untangled ⇒ easier. It is mapped linearly
to a 0–100 `score` and a difficulty tier.

### Score → tier

| score   | tier         |
|---------|--------------|
| 0–15    | easy         |
| 16–35   | moderate     |
| 36–60   | challenging  |
| 61–85   | hard         |
| 86–100  | very_hard    |

Mapping constants (calibrated, in `winnability.ts`):
`EASY_PEAK_CEILING = 200`, `PEAK_SPAN = 1700`, i.e.
`score = clamp(round(100 * (200 − peak) / 1700), 0, 100)`.

### Status / wording

This is an **estimate, not a proof**. It never claims a deal is unwinnable.
`status` is only ever:

- `likely_winnable` — clear progress (score ≤ 60) or the beam stumbled onto a
  full solution.
- `uncertain` — little progress (score > 60).

The renderer shows a neutral `"This deal looks challenging — plan ahead and use
Undo freely."` note for hard/very_hard deals; the old "⚠️ may be unwinnable"
warning is gone.

### Result shape

`analyzeWinnability` returns `WinnabilityResult`:
`{ status, runsCompleted, difficulty, score, winRate }`.

`analyzeWinnabilityDetailed` additionally returns the raw beam metrics:
`{ result, peak, depthToFirstEmptyColumn, solved }` — used by the rate-seeds
CLI. `depthToFirstEmptyColumn` is how many beam moves in a column first emptied
(−1 = never within budget), a secondary human-difficulty indicator.

## Validation

The two seeds that motivated the rewrite (both previously mislabelled
`very_hard / 100`):

| seed                  | suits | human experience      | now                    |
|-----------------------|-------|-----------------------|------------------------|
| `1782425915898-607274`| 2     | easy                  | moderate (23/100)      |
| `1782425915898-478184`| 4     | medium (330 moves)    | hard (73/100)          |

Ordering now matches human perception (easy < medium); random samples spread
smoothly across easy→hard with no false `very_hard` cluster. ~900 ms/seed.

## History (what was tried and rejected)

1. **Single greedy playthrough, bucket by `completedRuns`** — high variance; a
   hard-but-winnable deal looked identical to a dud.
2. **Randomized multi-rollout, averaged** — fixed variance but still scored off
   `completedRuns`, which is almost always 0 in shallow play → constant
   `very_hard / 100` false positives.
3. **Backtracking DFS, then Limited Discrepancy Search** — tried to *prove*
   winnability. Pass 0 dead-ended in ~10 nodes, pass 1 in ~342, pass 2 blew the
   budget. Solving is simply intractable at this engine's node throughput.
4. **Beam search reading `peak` board-health (current)** — stops trying to
   solve; measures progress instead. Cheap, deterministic, and matches human
   difficulty ordering.

## Seed pool

[`src/main/seed-pool.ts`](../src/main/seed-pool.ts) keeps **10 ready seeds per
mode** (1/2/4), each with its analysis pre-computed, persisted to
`savedata/seed-pool.json`, and refilled in the background via the winnability
worker thread as seeds are consumed. The renderer pulls the next seed through
`window.spiderEngine.getNextSeedAsync(mode, preferWinnable)`.

## Tooling

### Rate a file of seeds / generate seeds

[`scripts/rate-seeds.js`](../scripts/rate-seeds.js) — standalone CLI using the
compiled engine (run `npm run build:ts` first).

```
# generate 20 seeds to a file (one per line) — do this BEFORE rating a file
npm run rate-seeds -- gen 20 --out=seeds.txt

# rate every seed in a file (default mode 2; per-line "mode,seed" overrides)
npm run rate-seeds -- rate seeds.txt --mode=4

# generate and rate in one step, as CSV
npm run rate-seeds -- gen 30 --mode=4 --rate --csv --out=ratings.csv
```

**Always use the `--flag=value` (equals) form with `npm run`.** npm swallows
every space-separated `--flag value` pair (e.g. `--out seeds.txt`,
`--mode 4`) before it reaches the script, so those silently do nothing.

**In Windows PowerShell, also quote the `--` separator: `'--'`.** PowerShell
5.1 treats a bare `--` as its own end-of-parameters marker and drops it
before `npm.ps1` ever sees it. Without `--` reaching npm, npm doesn't know
where script args start and swallows `--out=...`/`--mode=...` as
unrecognized npm options instead of forwarding them — even though the
equals form is correct. Quoting it as `'--'` prevents PowerShell from eating
it:

```powershell
npm run rate-seeds '--' gen 20 --out=seeds.txt
npm run rate-seeds '--' rate seeds.txt --mode=4
```

Calling node directly avoids both issues entirely and accepts either flag form:

```
node scripts/rate-seeds.js gen 20 --out seeds.txt
node scripts/rate-seeds.js rate seeds.txt --mode 4
```

Output columns: `mode, seed, score, difficulty, status, peak,
depthToEmptyCol, solved, ms`, plus a summary line (tier counts + average
score).

### Play a specific seed in the game

Open **Help** (the `?` button). At the bottom of the shortcuts column there is a
**"Play a specific seed"** box — paste a seed (e.g. one flagged by the CLI) and
press **Play** (or Enter). It deals that exact game using the currently selected
suit count, so you can verify a rating by hand.

## Known limitations / next steps

- Thresholds (`EASY_PEAK_CEILING`, `PEAK_SPAN`, tier cut-offs) are calibrated on
  a small sample. Re-tune against real play-through outcomes if tiers feel off.
- `boardHealth` weights are hand-tuned; the score scale is tied to them, so
  changing weights means re-checking the thresholds.
- 4-suit is inherently harder than 2-suit at equal `peak`, only partly captured
  via the same-suit-run term. A small per-mode offset could be added if needed.
- The estimator can be fed real outcomes (win/loss, move count, time) collected
  from games to empirically recalibrate.
