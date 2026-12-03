// Compiles MV3 extension entrypoints (background, content-bridge, destroyer, injector)
// and generates both Chromium (dist/) and Firefox (dist-firefox/) extension builds.
import { build } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const firefoxDir = path.resolve('dist-firefox');
const extOutDir = path.join(distDir, 'extension');

fs.mkdirSync(extOutDir, { recursive: true });

const entries = [
  { name: 'background', entry: 'extension/background.ts', format: 'es' },
  { name: 'content-bridge', entry: 'extension/content-bridge.ts', format: 'iife' },
  { name: 'destroyer', entry: 'extension/destroyer.ts', format: 'iife' },
  { name: 'injector', entry: 'extension/injector.ts', format: 'iife' },
];

for (const item of entries) {
  await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: {
      outDir: extOutDir,
      emptyOutDir: false,
      sourcemap: false,
      minify: true,
      lib: {
        entry: path.resolve(item.entry),
        name: `OpenDeck_${item.name.replace(/-/g, '_')}`,
        formats: [item.format],
        fileName: () => `${item.name}.js`,
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
  });
}

// Build Firefox-compatible copy in dist-firefox/
fs.rmSync(firefoxDir, { recursive: true, force: true });
fs.cpSync(distDir, firefoxDir, { recursive: true });

const manifestPath = path.join(firefoxDir, 'manifest.json');
const ffManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

// Adapt MV3 manifest for Firefox
ffManifest.browser_specific_settings = {
  gecko: {
    id: 'opendeck@soupetersen.github.io',
    strict_min_version: '128.0',
  },
};
ffManifest.background = {
  scripts: ['extension/background.js'],
  type: 'module',
};
fs.writeFileSync(manifestPath, JSON.stringify(ffManifest, null, 2));

console.log('Extension scripts compiled to dist/extension/ and Firefox build created in dist-firefox/.');
