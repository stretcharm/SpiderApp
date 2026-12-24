# Performance work: handoff

Last updated: 22 December 2026

## Where things stand

- **Goal:** make the app feel faster. The slowness is mainly reported on an 8 GB Surface Pro when using touch.
- **Scope:** Electron only. There is no Tauri code in the repo and Tauri is not being pursued.
- **Done, not committed:** #152, on branch `perf/winnability-light-successors`. No PR yet.
- **Next step:** find out whether turning off **Settings → Show Card Shadows** helps on the Surface. Nothing has been measured on that device.

## #152: winnability search

Files changed: `src/engine/winnability.ts`, `tests/winnability.spec.js`.

`successors()` used to call `applyCommand()` for every node, paying for a deep clone, two state hashes and a log entry that the search never read. It now copies only the board.

| Check | Result |
|---|---|
| Time per analysis (80 seeds, modes 2 and 4) | 898 ms → 7.8 ms |
| Ratings compared with the old code | Identical on all 80 seeds |
| `npm run test-ci` | Passes, 156 tests |
| E2E tests | Not run |
| ESLint | Does not cover `src/engine` (ignored by config) |

- The new tests pin 16 ratings recorded from the old code. If one fails, the search has changed behaviour; do not just update the numbers.
- Do not raise `MAX_EXPANDED_NODES` because there is now time to spare. The difficulty scale is calibrated to it.
- `successors()` repeats the move, flip and deal rules from `commands.ts`. A rule change there must be made in both places.
- Expected benefit on the Surface: less background CPU after each new deal. This is not confirmed on the device.

## Touch: what was measured

Simulated touch drag plus undo/redo on a desktop PC, at 2x display scale with the CPU slowed 4x. Median of 4 runs.

| Variant | GPU main thread | Renderer main thread |
|---|---|---|
| Current | 7.0 s | 1.5 s |
| One light card shadow | 5.8 s | 1.5 s |
| No card shadows | 6.0 s | 1.6 s |
| No background blur | 8.1 s (noisy) | 1.9 s |

- Drawing dominates, not game logic. The three-layer `--card-shadow` in `styles.css` is the one cost found so far.
- The CPU throttle does not slow the GPU, so these figures cannot predict Surface timings.
- This finding has no open issue. #72 (closed) left the shadow change waiting for on-device evidence.

### Decide from the Surface test

- **Shadows off feels faster:** replace the three-layer shadow with one light layer, such as `0 1px 3px rgba(0,0,0,.35)`. Check the look in every theme; `--card-shadow` is defined in more than one place.
- **No difference:** find out which action is slow (drag, tap or new game) and the Surface model, then record a trace on the device.

If the media query route is considered: a Surface with a keyboard attached may not match `pointer: coarse`, so test it both ways.

## Open issues

| Issue | Status | Notes |
|---|---|---|
| #152 Winnability search | Implemented, uncommitted | See above |
| #153 Double save on close | Not started | Leaves orphaned `.tmp` files. Elapsed time is not in the save key, so do not simply skip "unchanged" saves |
| #155 Rasterise default card art | Prototyped only | Less main-thread work on restore (369 → 217 ms), but first paint not clearly faster |
| #154 Bundle engine into renderer | Not started | About 0.3-0.4 ms per move on a fast PC. Part of its case was Tauri, so low priority now |
| #156 Drop unused language packs | Not started | About 49 MB less on disk. No speed gain |

Suggested order: finish #152, act on the shadow test, then #153.

## Already ruled out

- **Fewer renders at startup:** cutting 5 to 3 made no measurable difference.
- **Removing background blur:** no gain in the touch test.
- **Speeding up move logic:** undo/redo uses about 4 ms of script on a fast PC.
- **An early 2.8 s first paint for the default cards:** did not reproduce. Repeat runs were about 0.6 s.

## Measuring again

- Launch Electron through Playwright's `_electron`, as `tests/e2e/app.e2e.spec.js` does.
- Always set `SPIDER_USER_DATA_DIR` to a temporary folder so real saves are not touched.
- Interleave the variants and drop the first run. Results vary a lot between launches.
- For drawing cost, use Electron's `contentTracing` and total the `CrGpuMain` thread. First contentful paint is misleading because the page text triggers it before the cards.
- Test windows open on screen. Closing one aborts the run.

The benchmark scripts were temporary and are not in the repo.

## To finish #152

1. Run `npm run test:e2e`.
2. Commit the two files and open a PR that closes #152.
3. Build with `npm run package` and install on the Surface. It will not get the change otherwise.
