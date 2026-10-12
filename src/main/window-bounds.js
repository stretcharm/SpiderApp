"use strict";

// A restored window is considered off-screen unless at least this fraction
// of its area overlaps some display's work area.
const MIN_ONSCREEN_OVERLAP_FRACTION = 0.1;

function intersectionArea(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const bottom = Math.min(a.y + a.height, b.y + b.height);
  if (right <= x || bottom <= y) return 0;
  return (right - x) * (bottom - y);
}

function boundsAreOnscreen(rect, displays) {
  const area = rect.width * rect.height;
  if (area <= 0 || !Array.isArray(displays)) return false;
  return displays.some((display) => {
    const workArea = display && display.workArea;
    if (!workArea) return false;
    return intersectionArea(rect, workArea) / area >= MIN_ONSCREEN_OVERLAP_FRACTION;
  });
}

// Validate a restored {x, y, width, height} against the current displays.
// If the rectangle doesn't meaningfully overlap any display's work area
// (e.g. the monitor it was on has been disconnected), drop x/y so Electron
// centers the window, and clamp width/height to fit the primary display's
// work area. Otherwise the bounds are returned unchanged.
function resolveWindowBounds(bounds, displays, primaryWorkArea) {
  const { x, y, width, height } = bounds;

  if (boundsAreOnscreen({ x, y, width, height }, displays)) {
    return { x, y, width, height };
  }

  const clampedWidth = primaryWorkArea ? Math.min(width, primaryWorkArea.width) : width;
  const clampedHeight = primaryWorkArea ? Math.min(height, primaryWorkArea.height) : height;
  return { x: undefined, y: undefined, width: clampedWidth, height: clampedHeight };
}

module.exports = { resolveWindowBounds, boundsAreOnscreen };
