import tailwindcss from '@tailwindcss/vite';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;
const VERSION = new Date().toISOString().replace(/\D/g, '').slice(0, 14);

/** The QR reader carries a 40 KB table for Japanese text. Our codes are plain letters. */
const slimQr: Plugin = {
  name: 'pocketplay-slim-qr',
  transform(code, id) {
    if (/jsqr[\\/]dist[\\/]jsQR\.js/.test(id)) return { code: code.replace(/shiftJISTable = \{[^}]*\}/, 'shiftJISTable = {}'), map: null };
  },
};

/** Lists every built file in sw.js, so one visit stores the whole library for offline play. */
function offline(): Plugin {
  return {
    name: 'pocketplay-offline',
    apply: 'build',
    closeBundle(error?: Error) {
      if (error) return;
      const dist = path.resolve(root, 'dist');
      const files = (fs.readdirSync(dist, { recursive: true }) as string[])
        .map((f) => f.replace(/\\/g, '/'))
        .filter((f) => fs.statSync(path.join(dist, f)).isFile() && !/^(index\.html|sw\.js|v\.json|\.nojekyll)$/.test(f));
      const sw = fs
        .readFileSync(path.resolve(root, 'scripts/sw.js'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')
        .replace(/\n\s*/g, '\n')
        .trim()
        .replace('__V__', VERSION)
        .replace('__F__', JSON.stringify(['', ...files]));
      fs.writeFileSync(path.join(dist, 'sw.js'), sw);
      fs.writeFileSync(path.join(dist, 'v.json'), JSON.stringify({ v: VERSION }));
      // Phones still on version 2 look for updates in this file. Without it their update button finds nothing.
      fs.writeFileSync(path.join(dist, 'version.json'), JSON.stringify({ v: VERSION }));
    },
  };
}

// Code every game borrows. Kept apart from the lobby so that editing the lobby does not make
// players download all the games again.
const SHARED =
  /node_modules[\\/](preact|lucide-react)|src[\\/](hooks|types)[\\/]|src[\\/]utils[\\/](audio|storage|i18n|globalRank|leaderboardCodec|bluetooth|countries)|src[\\/]engine|src[\\/]components[\\/](VirtualGamepad|VictoryOverlay|PlayerNameForm)|preload-helper|rolldown[\\/]runtime/;

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(VERSION) },
  plugins: [slimQr, tailwindcss(), offline()],
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  resolve: {
    alias: [
      { find: /^react-dom\/client$/, replacement: 'preact/compat/client' },
      { find: /^react\/jsx-runtime$/, replacement: 'preact/jsx-runtime' },
      { find: /^react(-dom)?$/, replacement: 'preact/compat' },
      { find: '@', replacement: root },
    ],
  },
  build: {
    target: 'es2022',
    modulePreload: false,
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'core', test: SHARED }] } },
    },
  },
});
