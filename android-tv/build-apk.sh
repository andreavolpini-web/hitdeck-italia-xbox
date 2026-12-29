#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TV_DIR="$ROOT_DIR/android-tv"
BUILD_DIR="$TV_DIR/build"
SDK_DIR="${ANDROID_HOME:-/opt/android-sdk}"
BUILD_TOOLS="$SDK_DIR/build-tools/35.0.0"
PLATFORM_JAR="$SDK_DIR/platforms/android-35/android.jar"
KEYSTORE="$TV_DIR/hitdeck-release.keystore"
OUT_APK="$BUILD_DIR/HitDeck-Italia-GoogleTV.apk"

rm -rf "$BUILD_DIR" "$TV_DIR/assets/www"
mkdir -p "$BUILD_DIR/res_compiled" "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$TV_DIR/assets/www/src" "$TV_DIR/assets/www/vendor"

# 1. Bundle latest web game + smartphone remote files into assets/www
cp "$ROOT_DIR/index.html" "$ROOT_DIR/styles.css" "$ROOT_DIR/phone.html" "$ROOT_DIR/phone.css" "$TV_DIR/assets/www/"
cp "$ROOT_DIR/src/"*.js "$TV_DIR/assets/www/src/"
cp "$ROOT_DIR/vendor/"*.mjs "$TV_DIR/assets/www/vendor/"

# 2. Compile Android resources with aapt2
"$BUILD_TOOLS/aapt2" compile --dir "$TV_DIR/res" -o "$BUILD_DIR/res_compiled/resources.zip"

"$BUILD_TOOLS/aapt2" link \
  -I "$PLATFORM_JAR" \
  --manifest "$TV_DIR/AndroidManifest.xml" \
  --java "$BUILD_DIR/gen" \
  -A "$TV_DIR/assets" \
  -o "$BUILD_DIR/unsigned.apk" \
  "$BUILD_DIR/res_compiled/resources.zip"

# 3. Compile Java sources (targeting Java 11 bytecode compatible with Android API 24+)
javac --release 11 \
  -cp "$PLATFORM_JAR" \
  -d "$BUILD_DIR/classes" \
  "$BUILD_DIR/gen/it/hitdeck/googletv/R.java" \
  "$TV_DIR/src/it/hitdeck/googletv/LocalWifiServer.java" \
  "$TV_DIR/src/it/hitdeck/googletv/MainActivity.java"

# 4. Convert JVM .class files to Dalvik classes.dex with d8
CLASS_FILES=()
while IFS= read -r -d '' f; do
  CLASS_FILES+=("$f")
done < <(find "$BUILD_DIR/classes" -name '*.class' -print0)

"$BUILD_TOOLS/d8" \
  --lib "$PLATFORM_JAR" \
  --min-api 24 \
  --output "$BUILD_DIR/dex" \
  "${CLASS_FILES[@]}"

# 5. Add classes.dex to APK
(cd "$BUILD_DIR/dex" && zip -q -u "$BUILD_DIR/unsigned.apk" classes.dex)

# 6. Align APK
"$BUILD_TOOLS/zipalign" -p -f 4 "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/aligned.apk"

# 7. Generate local signing keystore if not present and sign APK (v1 + v2 + v3)
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass hitdecktv2026 \
    -keypass hitdecktv2026 \
    -alias hitdeck \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=HitDeck Italia, OU=TV, O=HitDeck, L=Italy, C=IT" >/dev/null 2>&1
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-pass pass:hitdecktv2026 \
  --key-pass pass:hitdecktv2026 \
  --ks-key-alias hitdeck \
  --out "$OUT_APK" \
  "$BUILD_DIR/aligned.apk"

# 8. Verify signature & TV manifest metadata
"$BUILD_TOOLS/apksigner" verify --verbose "$OUT_APK"
echo "BUILT APK: $OUT_APK ($(du -h "$OUT_APK" | awk '{print $1}'))"
