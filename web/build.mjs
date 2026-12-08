// Reproducible production build. Vite/Rolldown native bindings are not
// always available (e.g. in sandboxed runtimes), so we fall back to esbuild.
// This bundles main.jsx and injects the <link> to the emitted main.css.
import esbuild from 'esbuild';
import { readFileSync, writeFileSync, copyFileSync, existsSync, mkdirSync, cpSync } from 'fs';

await esbuild.build({
  entryPoints: ['src/main.jsx'],
  bundle: true, minify: true, format: 'esm', jsx: 'automatic', target: 'es2020',
  outdir: 'dist/assets',
  loader: { '.png': 'dataurl', '.svg': 'dataurl' },
});

let html = readFileSync('index.html', 'utf8');
html = html
  .replace('src="/src/main.jsx"', 'src="/assets/main.js"')
  .replace('</title>', '</title>\n    <link rel="stylesheet" href="/assets/main.css" />');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
if (existsSync('public/favicon.svg')) copyFileSync('public/favicon.svg', 'dist/favicon.svg');
console.log('esbuild → dist/ built OK');
