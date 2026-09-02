const https = require('https');
const fs = require('fs');
const path = require('path');
const { optimize } = require('svgo');
const { assertCardFileSize } = require('./lib/assert-card-size');

const outDir = path.join(__dirname, '..', 'assets', 'cards', 'hayeah', 'svg-cards');
fs.mkdirSync(outDir, { recursive: true });

// The upstream hayeah SVGs are traced artwork with single <path> elements
// containing hundreds of thousands of coordinates (see issue #63 - some face
// cards were over 1MB). Coordinates live in a small viewBox (~165x240 units)
// and cards render ~90px wide in the app, so rounding to whole units loses no
// visible detail while cutting file size ~5-6x (king_of_clubs: 1,135,499 ->
// ~201,900 bytes). Floor of 0 decimal places is used deliberately - fractional
// precision barely reduces size further since most bytes are coordinate count,
// not decimal digits.
const svgoConfig = {
  multipass: true,
  plugins: [
    {
      name: 'preset-default',
      params: {
        overrides: {
          convertPathData: { floatPrecision: 0, transformPrecision: 0 },
        },
      },
    },
  ],
};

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
          assertCardFileSize(outPath);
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
