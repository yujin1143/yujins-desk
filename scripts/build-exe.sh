#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WIN_DIR="${ROOT}/native/windows"
PORTABLE_EXE="${ROOT}/dist/YUJINs-Desk-v4-Portable.exe"
SETUP_EXE="${ROOT}/dist/YUJINs-Desk-v4-Setup.exe"

echo "==> Refreshing standalone web bundle..."
node "${ROOT}/scripts/build-standalone.mjs"

if [ ! -f "${WIN_DIR}/yujins-desk.ico" ]; then
  echo "==> Generating Windows pixel-cat .ico..."
  python3 "${ROOT}/scripts/generate-icons.py"
fi

echo "==> Staging embedded web assets for Go binary..."
mkdir -p "${WIN_DIR}/assets"
cp "${ROOT}/dist/yujins-desk-standalone.html" "${WIN_DIR}/assets/index.html"
cp "${ROOT}/icon.svg" "${WIN_DIR}/assets/icon.svg"

echo "==> Compiling Windows icon + VersionInfo resource (.syso)..."
(
  cd "${WIN_DIR}"
  x86_64-w64-mingw32-windres --preprocessor=/usr/bin/cpp -O coff -i resource.rc -o resource_windows_amd64.syso
)

echo "==> Cross-compiling Windows 64-bit GUI binary (Go)..."
(
  cd "${WIN_DIR}"
  CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build \
    -trimpath \
    -ldflags="-H=windowsgui -s -w" \
    -o "${PORTABLE_EXE}" .
)

echo "==> Building Windows 1-click Setup Installer (NSIS)..."
(
  cd "${WIN_DIR}"
  makensis -V2 installer.nsi
)

echo "==> Cleaning temporary staged Go assets/syso..."
rm -rf "${WIN_DIR}/assets" "${WIN_DIR}/resource_windows_amd64.syso"

echo "==> Verifying PE32+ Windows executables..."
file "${PORTABLE_EXE}" "${SETUP_EXE}"
ls -lh "${PORTABLE_EXE}" "${SETUP_EXE}"
echo "SUCCESS: Built Windows .exe packages!"
