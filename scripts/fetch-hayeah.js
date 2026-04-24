const https = require('https');
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '..', 'assets', 'cards', 'hayeah', 'svg-cards');
fs.mkdirSync(outDir, { recursive: true });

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
        try { fs.unlinkSync(outPath); } catch (e) {}
        return reject(new Error(`Failed to fetch ${url}: ${res.statusCode}`));
      }
      res.pipe(fileStream);
      fileStream.on('finish', () => {
        fileStream.close();
        console.log('Saved', filename);
        resolve();
      });
    }).on('error', (err) => {
      try { fs.unlinkSync(outPath); } catch (e) {}
      reject(err);
    });
  });
}

(async function run() {
  try {
    for (const rank of ranks) {
      for (const suit of suits) {
        const filename = `${rank}_of_${suit}.svg`;
        // eslint-disable-next-line no-await-in-loop
        await fetchFile(filename);
      }
    }
    for (const f of extras) {
      // eslint-disable-next-line no-await-in-loop
      await fetchFile(f);
    }
    console.log('All files fetched to', outDir);
  } catch (err) {
    console.error('Error fetching files:', err.message || err);
    process.exitCode = 1;
  }
})();
