const https = require('https');
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '..', 'assets', 'cards', 'htdebeer');
fs.mkdirSync(outDir, { recursive: true });

const url = 'https://raw.githubusercontent.com/htdebeer/SVG-cards/master/svg-cards.svg';
const outPath = path.join(outDir, 'svg-cards.svg');

console.log('Fetching', url);
https.get(url, (res) => {
  if (res.statusCode !== 200) {
    console.error('Failed to fetch', url, res.statusCode);
    process.exitCode = 1;
    return;
  }
  const fileStream = fs.createWriteStream(outPath);
  res.pipe(fileStream);
  fileStream.on('finish', () => {
    fileStream.close();
    console.log('Saved', outPath);
  });
}).on('error', (err) => {
  console.error('Error fetching file:', err.message || err);
  process.exitCode = 1;
});
