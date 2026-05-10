import typescript from '@rollup/plugin-typescript';
import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

export default {
  input: 'src/renderer/app.ts',
  treeshake: false,
  output: {
    file: 'dist/renderer/app.js',
    format: 'iife',
    name: 'SpiderRenderer',
    sourcemap: true,
  },
  plugins: [
    resolve({ browser: true }),
    commonjs(),
    typescript({ tsconfig: './tsconfig.build.json', sourceMap: true }),
  ],
};
