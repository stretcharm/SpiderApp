const https = require('https');
const fs = require('fs');
const path = require('path');
const { assertCardFileSize } = require('./lib/assert-card-size');

const outDir = path.join(__dirname, '..', 'assets', 'cards', 'external-vectorcards', 'svg');
fs.mkdirSync(outDir, { recursive: true });

const suits = ['clubs', 'diamonds', 'hearts', 'spades'];
const ranks = ['ace','two','three','four','five','six','seven','eight','nine','ten','jack','queen','king'];

const base = 'https://raw.githubusercontent.com/djp952/external-vectorcards/master/svg';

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
    for (const suit of suits) {
      for (const rank of ranks) {
        const filename = `${suit}-${rank}.svg`;
        await fetchFile(filename);
      }
    }
    // joker
    try {
      await fetchFile('joker.svg');
    } catch {
      // optional
    }
    console.log('All files fetched to', outDir);
  } catch (err) {
    console.error('Error fetching files:', err.message || err);
    process.exitCode = 1;
  }
})();
