#!/usr/bin/env node
/**
 * Builds `dist/yujins-desk-standalone.html` (100% self-contained single HTML
 * embedding our compiled Rust `yujin_wasm.wasm`, CSS, and all JS modules)
 * for direct browser use, Rust Windows `.exe`, and Android `.apk`.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

// Always ensure Rust WASM base64 module is fresh
execSync('node scripts/build-wasm.mjs', { cwd: ROOT, stdio: 'inherit' });

const ORDERED_MODULES = [
  'src/core/utils.js',
  'src/core/wasm-data.js',
  'src/core/store.js',
  'src/core/wasm-bridge.js',
  'src/core/pixel-art.js',
  'src/core/sound.js',
  'src/core/confetti.js',
  'src/core/reminders-client.js',
  'src/core/qr.js',
  'src/core/gcal.js',
  'src/core/sync.js',
  'src/modules/desk-banner.js',
  'src/modules/sectograph.js',
  'src/modules/today.js',
  'src/modules/schedule.js',
  'src/modules/grades.js',
  'src/modules/tasks.js',
  'src/modules/finance.js',
  'src/modules/notes.js',
  'src/modules/desk.js',
  'src/app.js',
];

function stripModuleSyntax(code) {
  return code
    // Remove single- and multi-line import statements
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    // Convert `export default ` and `export ` declarations into local declarations
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)/gm, '');
}

const css = fs.readFileSync(path.join(ROOT, 'styles/app.css'), 'utf8');
const bundledJs = ORDERED_MODULES.map((rel) => {
  const raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  return `\n/* ==== ${rel} ==== */\n${stripModuleSyntax(raw)}`;
}).join('\n');

const safeJs = bundledJs.replace(/<\/script>/gi, '<\\/script>');
const safeCss = css.replace(/<\/style>/gi, '<\\/style>');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>YUJIN's Desk v5.6.1 — Rust Student Workspace</title>
  <meta name="theme-color" content="#0d0914" />
  <style>
${safeCss}
  </style>
</head>
<body>
  <div id="app"></div>
  <script>
(function () {
  'use strict';
${safeJs}
  mountApp(document.getElementById('app')).catch(function (err) {
    document.getElementById('app').innerHTML =
      '<div style="padding:24px;font-family:system-ui;color:#f6efe4;background:#0d0914;min-height:100vh;">' +
      '<h2>YUJIN\\'s Desk failed to boot</h2><pre>' + String(err) + '</pre></div>';
  });
})();
  </script>
</body>
</html>
`;

fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const outPath = path.join(ROOT, 'dist/yujins-desk-standalone.html');
fs.writeFileSync(outPath, html, 'utf8');
console.log(`✓ Built dist/yujins-desk-standalone.html (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
