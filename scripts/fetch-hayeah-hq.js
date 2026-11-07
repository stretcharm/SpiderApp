const https = require('https');
const fs = require('fs');
const path = require('path');
const { optimize } = require('svgo');
const { assertCardFileSize } = require('./lib/assert-card-size');

const outDir = path.join(__dirname, '..', 'assets', 'cards', 'hayeah-hq', 'svg-cards');
fs.mkdirSync(outDir, { recursive: true });

// High-fidelity counterpart to fetch-hayeah.js (see issue #63 / PR #77). The
// standard 'hayeah' set rounds path/transform coordinates to whole units to
// cut file size ~5-6x, which is lossless-looking at ~90px render width but
// visibly softens/blockens curves when a user zooms in or just wants sharper
// artwork. This variant keeps one decimal place, which is well under a screen
// pixel at card size, so it keeps the traced-artwork fidelity at ~60% of the
// size of svgo's default (3-decimal) precision.
const svgoConfig = {
  multipass: true,
  plugins: [
    {
      name: 'preset-default',
      params: {
        overrides: {
          // makeArcs off: at 1dp it turns the curved diamond sides into bowed arcs.
          convertPathData: { floatPrecision: 1, transformPrecision: 1, makeArcs: false },
        },
      },
    },
  ],
};

// The unoptimized hayeah face cards run over 1MB (king_of_clubs.svg was
// 1,135,499 bytes); this variant intentionally keeps that detail, so its size
// guard ceiling is raised well above the standard set's 250KB limit while
// still catching a genuinely broken/unbounded fetch.
const MAX_HQ_CARD_BYTES = 1.5 * 1024 * 1024;

function optimizeSvg(filePath) {
  const original = fs.readFileSync(filePath, 'utf8');
  const result = optimize(original, { ...svgoConfig, path: filePath });
  fs.writeFileSync(filePath, result.data);
}

const suits = ['clubs', 'diamonds', 'hearts', 'spades'];
const ranks = ['ace','2','3','4','5','6','7','8','9','10','jack','queen','king'];
const extras = ['black_joker.svg','red_joker.svg'];

const base = 'https://raw.githubusercontent.com/hayeah/playing-cards-assets/master/svg-cards';

function fetchFile(filename) {
  return new Promise((resolve, reject) => {
    const url = `${base}/${filename}`;
    const outPath = path.join(outDir, filename);
    const fileStream = fs.createWriteStream(outPath);
    console.log('Fetching', url);
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        fileStream.close();
        fs.rmSync(outPath, { force: true });
        return reject(new Error(`Failed to fetch ${url}: ${res.statusCode}`));
      }
      res.pipe(fileStream);
      fileStream.on('finish', () => {
        fileStream.close();
        try {
          optimizeSvg(outPath);
          assertCardFileSize(outPath, MAX_HQ_CARD_BYTES);
        } catch (err) {
          return reject(err);
        }
        console.log('Saved', filename);
        resolve();
      });
    }).on('error', (err) => {
      fs.rmSync(outPath, { force: true });
      reject(err);
    });
  });
}

(async function run() {
  try {
    for (const rank of ranks) {
      for (const suit of suits) {
        const filename = `${rank}_of_${suit}.svg`;
        await fetchFile(filename);
      }
    }
    for (const f of extras) {
      await fetchFile(f);
    }
    console.log('All files fetched to', outDir);
  } catch (err) {
    console.error('Error fetching files:', err.message || err);
    process.exitCode = 1;
  }
})();
