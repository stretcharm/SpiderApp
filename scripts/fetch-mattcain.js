const https = require('https');
const fs = require('fs');
const path = require('path');
const { optimize } = require('svgo');
const { assertCardFileSize } = require('./lib/assert-card-size');

// Upstream files are raw Inkscape output (editor metadata, 6-decimal paths).
// One decimal place is well under a screen pixel at card size and cuts the
// set from ~1.7MB to ~0.55MB.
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

function optimizeSvg(filePath) {
  const original = fs.readFileSync(filePath, 'utf8');
  const result = optimize(original, { ...svgoConfig, path: filePath });
  fs.writeFileSync(filePath, result.data);
}

const outDir = path.join(__dirname, '..', 'assets', 'cards', 'mattcain', 'imgs');
fs.mkdirSync(outDir, { recursive: true });

const suits = ['clubs', 'diamonds', 'hearts', 'spades'];
const ranks = ['ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'jack', 'queen', 'king'];

const base = 'https://raw.githubusercontent.com/MattCain/svg-playing-cards/master/imgs';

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
        return reject(new Error(`Failed ${url}: ${res.statusCode}`));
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
    }).on('error', (err) => { fs.rmSync(outPath, { force: true }); reject(err); });
  });
}

(async function run() {
  try {
    for (const rank of ranks) {
      for (const suit of suits) {
        await fetchFile(`${rank}_of_${suit}.svg`);
      }
    }
    await fetchFile('back.svg');
    console.log('Done:', outDir);
  } catch (err) {
    console.error(err.message || err);
    process.exitCode = 1;
  }
})();
