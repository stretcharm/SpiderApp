const https = require('https');
const fs = require('fs');
const path = require('path');
const { assertCardFileSize } = require('./lib/assert-card-size');

// digitaldesignlabs uses suit subdirectories, e.g. unminified/spades/1s.svg
const suits = [
  { name: 'clubs',    initial: 'c' },
  { name: 'diamonds', initial: 'd' },
  { name: 'hearts',   initial: 'h' },
  { name: 'spades',   initial: 's' },
];

// Rank codes: ace=1, 2-10 numeric, j=jack, q=queen, k=king
const rankCodes = ['1','2','3','4','5','6','7','8','9','10','j','q','k'];

const base = 'https://raw.githubusercontent.com/digitaldesignlabs/responsive-playing-cards/main/unminified';
const outBase = path.join(__dirname, '..', 'assets', 'cards', 'digitaldesignlabs', 'unminified');

function fetchFile(remotePath, localPath) {
  return new Promise((resolve, reject) => {
    const url = `${base}/${remotePath}`;
    fs.mkdirSync(path.dirname(localPath), { recursive: true });
    const fileStream = fs.createWriteStream(localPath);
    console.log('Fetching', url);
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        fileStream.close();
        fs.rmSync(localPath, { force: true });
        return reject(new Error(`Failed ${url}: ${res.statusCode}`));
      }
      res.pipe(fileStream);
      fileStream.on('finish', () => {
        fileStream.close();
        try {
          assertCardFileSize(localPath);
        } catch (err) {
          return reject(err);
        }
        console.log('Saved', remotePath);
        resolve();
      });
    }).on('error', (err) => { fs.rmSync(localPath, { force: true }); reject(err); });
  });
}

(async function run() {
  try {
    for (const suit of suits) {
      for (const rank of rankCodes) {
        const filename = `${rank}${suit.initial}.svg`;
        const remotePath = `${suit.name}/${filename}`;
        const localPath  = path.join(outBase, suit.name, filename);
        await fetchFile(remotePath, localPath);
      }
    }
    console.log('Done:', outBase);
  } catch (err) {
    console.error(err.message || err);
    process.exitCode = 1;
  }
})();
