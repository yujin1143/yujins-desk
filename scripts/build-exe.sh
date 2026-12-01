#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WIN_DIR="${ROOT}/native/windows"
PORTABLE_EXE="${ROOT}/dist/YUJINs-Desk-v5-Portable.exe"
SETUP_EXE="${ROOT}/dist/YUJINs-Desk-v5-Setup.exe"

echo "==> Building Rust WASM + standalone web bundle..."
node "${ROOT}/scripts/build-standalone.mjs"

echo "==> Regenerating Desk Lamp Windows .ico..."
python3 "${ROOT}/scripts/generate-icons.py"

echo "==> Cross-compiling pure-Rust Windows 64-bit GUI binary (yujin-desktop)..."
(
  cd "${ROOT}"
  cargo build -p yujin-desktop --target x86_64-pc-windows-gnu --release
)

cp "${ROOT}/target/x86_64-pc-windows-gnu/release/yujins-desk.exe" "${PORTABLE_EXE}"

echo "==> Building Windows 1-click Setup Installer (NSIS)..."
(
  cd "${WIN_DIR}"
  makensis -V2 installer.nsi
)

echo "==> Removing legacy v4 binaries from dist/..."
rm -f "${ROOT}/dist/YUJINs-Desk-v4-Portable.exe" "${ROOT}/dist/YUJINs-Desk-v4-Setup.exe"

echo "==> Verifying PE32+ Rust Windows executables..."
file "${PORTABLE_EXE}" "${SETUP_EXE}"
ls -lh "${PORTABLE_EXE}" "${SETUP_EXE}"
echo "SUCCESS: Built pure-Rust Windows v5.0.0 .exe packages!"
