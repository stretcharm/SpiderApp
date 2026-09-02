const fs = require('fs');

// Fail an import loudly if a single emitted card file is unexpectedly huge.
// See GitHub issue #63: an 8MB/1.1MB-per-card SVG set slipped in silently and
// hurt startup/resume latency.
//
// 150KB was the issue's aspirational target and is met by nearly every card
// across every set. The two exceptions are hayeah's king_of_clubs and
// queen_of_clubs: even after svgo path-precision optimization (see
// fetch-hayeah.js) their traced artwork still lands around 185-205KB, because
// most of their size is coordinate count rather than decimal precision.
// 250KB keeps real headroom above that (already-optimized) worst case while
// still catching a regression back toward multi-hundred-KB/MB-per-card sets.
const MAX_CARD_FILE_BYTES = 250 * 1024;

function assertCardFileSize(filePath, maxBytes = MAX_CARD_FILE_BYTES) {
  const { size } = fs.statSync(filePath);
  if (size > maxBytes) {
    throw new Error(
      `Card asset too large: ${filePath} is ${size} bytes (limit ${maxBytes} bytes). ` +
        'See issue #63 - oversized SVG card art causes slow start/resume.'
    );
  }
}

module.exports = { assertCardFileSize, MAX_CARD_FILE_BYTES };
