const fs = require('fs');

// Fail an import loudly if a single emitted card file is unexpectedly huge.
// See GitHub issue #63: an 8MB/1.1MB-per-card SVG set slipped in silently and
// hurt startup/resume latency.
//
// 150KB was the issue's aspirational target and is met by nearly every card
// across every set. The hayeah traced face cards are the exception and pass
// their own, higher limit (see fetch-hayeah-hq.js). 250KB keeps headroom for
// the other sets while still catching a regression back toward
// multi-hundred-KB/MB-per-card sets.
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
