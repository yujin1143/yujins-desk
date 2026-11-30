#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SDK="${ANDROID_SDK_ROOT:-/opt/android-sdk}"
BUILD_TOOLS="${SDK}/build-tools/35.0.0"
ANDROID_JAR="${SDK}/platforms/android-35/android.jar"
BUILD_DIR="${ROOT}/.build/android"
OUT_APK="${ROOT}/dist/YUJINs-Desk-v4.apk"
KEYSTORE="${YUJIN_KEYSTORE:-${HOME}/.yujins-desk-keystore.jks}"
KEY_ALIAS="yujinsdesk"
KEY_PASS="${YUJIN_KEYPASS:-yujinsdesk2026}"

echo "==> Refreshing standalone web bundle..."
node "${ROOT}/scripts/build-standalone.mjs"

if [ ! -f "${ROOT}/native/android/res/mipmap-xxxhdpi/ic_launcher.png" ]; then
  echo "==> Generating pixel-art launcher icons..."
  python3 "${ROOT}/scripts/generate-icons.py"
fi

rm -rf "${BUILD_DIR}"
mkdir -p "${BUILD_DIR}/assets/www" "${BUILD_DIR}/gen" "${BUILD_DIR}/classes" "${BUILD_DIR}/dex"

cp "${ROOT}/dist/yujins-desk-standalone.html" "${BUILD_DIR}/assets/www/index.html"
cp "${ROOT}/icon.svg" "${BUILD_DIR}/assets/www/icon.svg"

echo "==> Compiling Android resources (aapt2)..."
"${BUILD_TOOLS}/aapt2" compile --dir "${ROOT}/native/android/res" -o "${BUILD_DIR}/res.zip"

"${BUILD_TOOLS}/aapt2" link \
  -I "${ANDROID_JAR}" \
  --manifest "${ROOT}/native/android/AndroidManifest.xml" \
  -A "${BUILD_DIR}/assets" \
  --java "${BUILD_DIR}/gen" \
  --min-sdk-version 24 \
  --target-sdk-version 35 \
  --version-code 421 \
  --version-name "4.2.1" \
  -o "${BUILD_DIR}/base.apk" \
  "${BUILD_DIR}/res.zip"

echo "==> Compiling Java sources (JDK 11 bytecode)..."
mapfile -t JAVA_FILES < <(find "${ROOT}/native/android/java" "${BUILD_DIR}/gen" -name "*.java")
javac --release 11 -classpath "${ANDROID_JAR}" -d "${BUILD_DIR}/classes" "${JAVA_FILES[@]}"

echo "==> Converting classes to Dalvik bytecode (d8)..."
mapfile -t CLASS_FILES < <(find "${BUILD_DIR}/classes" -name "*.class")
"${BUILD_TOOLS}/d8" --min-api 24 --lib "${ANDROID_JAR}" --output "${BUILD_DIR}/dex" "${CLASS_FILES[@]}"

echo "==> Packaging classes.dex into APK..."
python3 - <<PY
import zipfile
with zipfile.ZipFile("${BUILD_DIR}/base.apk", "a", compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write("${BUILD_DIR}/dex/classes.dex", "classes.dex")
PY

echo "==> Aligning APK (zipalign)..."
"${BUILD_TOOLS}/zipalign" -f -p 4 "${BUILD_DIR}/base.apk" "${BUILD_DIR}/aligned.apk"

if [ ! -f "${KEYSTORE}" ]; then
  echo "==> Generating local release signing keystore at ${KEYSTORE}..."
  keytool -genkeypair -v \
    -keystore "${KEYSTORE}" \
    -alias "${KEY_ALIAS}" \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "${KEY_PASS}" -keypass "${KEY_PASS}" \
    -dname "CN=YUJIN's Desk, OU=Student Life App, O=YUJIN, L=Manila, C=PH"
fi

echo "==> Signing APK (v1 + v2 + v3 signatures)..."
"${BUILD_TOOLS}/apksigner" sign \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --ks "${KEYSTORE}" \
  --ks-key-alias "${KEY_ALIAS}" \
  --ks-pass "pass:${KEY_PASS}" \
  --key-pass "pass:${KEY_PASS}" \
  --out "${OUT_APK}" \
  "${BUILD_DIR}/aligned.apk"

echo "==> Verifying APK signature & manifest..."
"${BUILD_TOOLS}/apksigner" verify --verbose "${OUT_APK}"
"${BUILD_TOOLS}/aapt2" dump badging "${OUT_APK}" | head -n 12
ls -lh "${OUT_APK}"
echo "SUCCESS: Built signed Android APK -> ${OUT_APK}"
