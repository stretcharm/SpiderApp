#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

function copyDir(src, dest) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const repoRoot = path.join(__dirname, '..');
const src = path.join(repoRoot, 'src', 'renderer');
const dest = path.join(repoRoot, 'dist', 'renderer');
copyDir(src, dest);
console.log(`Copied renderer files from ${src} to ${dest}`);
// Prefer an existing compiled/bundled renderer JS when present. Common
// locations (depending on build tooling) are:
// - dist/renderer/app.js        (tsc or rollup output)
// - dist/src/renderer/app.js    (older tsc layouts)
// - dist/renderer/app.bundle.js (alternate rollup output)
const candidates = [
  path.join(repoRoot, 'dist', 'renderer', 'app.js'),
  path.join(repoRoot, 'dist', 'src', 'renderer', 'app.js'),
  path.join(repoRoot, 'dist', 'renderer', 'app.bundle.js')
];
const compiledDest = path.join(dest, 'app.js');
for (const candidate of candidates) {
  if (fs.existsSync(candidate)) {
    try {
      // If candidate is already the destination, nothing to do.
      if (path.resolve(candidate) === path.resolve(compiledDest)) {
        console.log(`Using existing renderer bundle at ${candidate}`);
      } else {
        fs.copyFileSync(candidate, compiledDest);
        console.log(`Copied compiled renderer bundle from ${candidate} to ${compiledDest}`);
      }
      break;
    } catch (err) {
      console.warn('Failed to copy compiled renderer bundle:', err);
    }
  }
}
