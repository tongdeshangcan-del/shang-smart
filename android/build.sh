#!/usr/bin/env bash
set -e

cd "$(dirname "$0")"

: "${ANDROID_HOME:?ANDROID_HOME not set}"

BUILD_TOOLS_VERSION="$(ls -1 "$ANDROID_HOME/build-tools" | sort -V | tail -n 1)"
BUILD_TOOLS="$ANDROID_HOME/build-tools/$BUILD_TOOLS_VERSION"
ANDROID_JAR="$ANDROID_HOME/platforms/android-34/android.jar"

if [ ! -x "$BUILD_TOOLS/aapt2" ]; then
  echo "aapt2 not found in $BUILD_TOOLS" >&2
  exit 1
fi

if [ ! -f "$ANDROID_JAR" ]; then
  echo "android.jar not found: $ANDROID_JAR" >&2
  exit 1
fi

APP_DIR="app/src/main"
RES_DIR="$APP_DIR/res"
JAVA_DIR="$APP_DIR/java"
MANIFEST="$APP_DIR/AndroidManifest.xml"

OUT_DIR="build"
ASSETS_DIR="$OUT_DIR/assets"
GEN_DIR="$OUT_DIR/gen"
CLASSES_DIR="$OUT_DIR/classes"
DEX_DIR="$OUT_DIR/dex"

APK_UNSIGNED="$OUT_DIR/unsigned.apk"
APK_ALIGNED="$OUT_DIR/aligned.apk"
OUTPUT_APK="shang-smart.apk"

rm -rf "$OUT_DIR"
mkdir -p "$ASSETS_DIR" "$GEN_DIR" "$CLASSES_DIR" "$DEX_DIR"

cat ../core/index.html.part1 ../core/index.html.part2 ../core/index.html.part3 > "$ASSETS_DIR/index.html"

"$BUILD_TOOLS/aapt2" compile \
  --dir "$RES_DIR" \
  -o "$OUT_DIR/res.zip"

"$BUILD_TOOLS/aapt2" link \
  -o "$APK_UNSIGNED" \
  -I "$ANDROID_JAR" \
  --manifest "$MANIFEST" \
  --java "$GEN_DIR" \
  -A "$ASSETS_DIR" \
  "$OUT_DIR/res.zip"

find "$JAVA_DIR" "$GEN_DIR" -name '*.java' > "$OUT_DIR/sources.txt"

javac \
  -source 8 \
  -target 8 \
  -encoding UTF-8 \
  -cp "$ANDROID_JAR" \
  -d "$CLASSES_DIR" \
  @"$OUT_DIR/sources.txt"

jar cf "$OUT_DIR/classes.jar" -C "$CLASSES_DIR" .

"$BUILD_TOOLS/d8" \
  --release \
  --min-api 26 \
  --lib "$ANDROID_JAR" \
  --output "$DEX_DIR" \
  "$OUT_DIR/classes.jar"

zip -j "$APK_UNSIGNED" "$DEX_DIR/classes.dex"

"$BUILD_TOOLS/zipalign" -f 4 "$APK_UNSIGNED" "$APK_ALIGNED"

KEYSTORE="${HOME}/.android/debug.keystore"
mkdir -p "$(dirname "$KEYSTORE")"

if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -v \
    -keystore "$KEYSTORE" \
    -storepass android \
    -alias androiddebugkey \
    -keypass android \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -dname "CN=Android Debug,O=Android,C=US" \
    -noprompt
fi

"$BUILD_TOOLS/apksigner" sign \
  --ks "$KEYSTORE" \
  --ks-key-alias androiddebugkey \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out "$OUTPUT_APK" \
  "$APK_ALIGNED"

"$BUILD_TOOLS/apksigner" verify --verbose "$OUTPUT_APK"

echo "Built $OUTPUT_APK"
