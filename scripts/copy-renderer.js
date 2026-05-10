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
