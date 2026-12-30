import fs from 'node:fs';
import typescript from '@rollup/plugin-typescript';

const OUT_DIR = 'dist-web';
const { version } = JSON.parse(fs.readFileSync('package.json', 'utf-8'));

const copyStaticFiles = {
  name: 'copy-static-files',
  writeBundle() {
    for (const file of ['index.html', 'styles.css']) fs.copyFileSync(`src/renderer/${file}`, `${OUT_DIR}/${file}`);
    fs.copyFileSync('assets/icon.ico', `${OUT_DIR}/favicon.ico`);
    // The card art licences require their notices to ship with the files.
    fs.copyFileSync('THIRD_PARTY_NOTICES.md', `${OUT_DIR}/THIRD_PARTY_NOTICES.md`);
    fs.cpSync('assets/cards', `${OUT_DIR}/assets/cards`, { recursive: true });
  },
};

const bundle = (input, file, name, extra = {}) => ({
  input,
  output: { file: `${OUT_DIR}/${file}`, format: 'iife', name, sourcemap: true, ...extra.output },
  plugins: [typescript({ tsconfig: './tsconfig.web.json', sourceMap: true }), ...(extra.plugins ?? [])],
});

export default [
  bundle('src/web/main.ts', 'app.js', 'SpiderWeb', {
    output: { intro: `const __APP_VERSION__ = ${JSON.stringify(version)};` },
    plugins: [copyStaticFiles],
  }),
  bundle('src/web/winnability-worker.ts', 'winnability-worker.js', 'SpiderWorker'),
];
