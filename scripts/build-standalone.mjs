#!/usr/bin/env node
/**
 * Bundles the modular Mingming source files (styles/* + src/*) into a single
 * self-contained HTML file that runs 100% offline with zero build dependencies.
 *
 * Usage: node scripts/build-standalone.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

const cssFiles = [
  'styles/theme.css',
  'styles/app.css',
];

// Ordered topologically so every helper/module is defined before callers
const jsFiles = [
  'src/core/store.js',
  'src/core/utils.js',
  'src/core/latex.js',
  'src/core/file-ai.js',
  'src/core/sound.js',
  'src/core/cat.js',
  'src/core/priority.js',
  'src/core/pupsis.js',
  'src/core/calendar.js',
  'src/core/stats.js',
  'src/core/sync.js',
  'src/modules/fitness.js',
  'src/modules/home.js',
  'src/modules/academics.js',
  'src/modules/notes.js',
  'src/modules/finance.js',
  'src/modules/health.js',
  'src/modules/ai.js',
  'src/core/roaming-cat.js',
  'src/app.js',
];

function stripModuleSyntax(code) {
  return code
    // Remove multi-line and single-line import statements
    .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"][^'"]+['"];?\s*$/gm, '')
    // Convert `export function/const/class/let/async function` to plain declarations
    .replace(/^\s*export\s+(async\s+function|function|const|let|var|class)\s+/gm, '$1 ');
}

const cssBundle = cssFiles.map((f) => `/* --- ${f} --- */\n${read(f)}`).join('\n\n');
const jsBundle = jsFiles
  .map((f) => `/* --- ${f} --- */\n${stripModuleSyntax(read(f))}`)
  .join('\n\n');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>YUJIN's Desk — Cozy Student Life Manager</title>
  <meta name="description" content="YUJIN's Desk — cozy 5-cat pixel-cat student life manager for PUPSIS GWA & stats, Google Calendar schedules, separated tasks, applications, notes, budget, investments, personal trainer, and AI decision help." />
  <style>
${cssBundle}
  </style>
</head>
<body>
  <div id="app"></div>
  <script>
(() => {
'use strict';

${jsBundle}

bootMingming(document.getElementById('app'));
})();
  </script>
</body>
</html>
`;

const distDir = path.join(root, 'dist');
fs.mkdirSync(distDir, { recursive: true });
const outPath = path.join(distDir, 'yujins-desk-standalone.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`Built ${outPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
