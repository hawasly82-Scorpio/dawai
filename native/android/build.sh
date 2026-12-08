#!/usr/bin/env bash
set -euo pipefail
: "${ANDROID_JAR:?Provide the SDK platform android.jar}" "${BUILD_TOOLS:?Provide Android SDK build-tools directory}" "${JAVA_HOME:?Provide JDK 17+}" "${DAWAI_KEYSTORE:?Provide a private signing keystore}" "${DAWAI_KEY_ALIAS:?}" "${DAWAI_STORE_PASS:?}"
root=$(cd "$(dirname "$0")/../.." && pwd)
src="$root/native/android"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/res/drawable-nodpi" "$work/res/raw" "$work/classes" "$work/dex"
cp "$root/icon.png" "$work/res/drawable-nodpi/icon.png"
python3 - "$root" "$work/res/raw" <<'PY'
import base64,json,sys,pathlib
for p in pathlib.Path(sys.argv[1]).glob('lang-*.json'):
 pathlib.Path(sys.argv[2],'voice_'+p.stem[5:]+'.mp3').write_bytes(base64.b64decode(json.loads(p.read_text())['voice'].split(',',1)[1]))
PY
"$BUILD_TOOLS/aapt2" compile --dir "$work/res" -o "$work/res.zip"
"$BUILD_TOOLS/aapt2" link -I "$ANDROID_JAR" --manifest "$src/AndroidManifest.xml" -o "$work/app.apk" "$work/res.zip"
"$JAVA_HOME/bin/javac" --release 8 -cp "$ANDROID_JAR" -d "$work/classes" "$src"/src/org/dawai/reminders/*.java
"$JAVA_HOME/bin/jar" cf "$work/classes.jar" -C "$work/classes" .
"$BUILD_TOOLS/d8" --min-api 26 --lib "$ANDROID_JAR" --output "$work/dex" "$work/classes.jar"
(cd "$work/dex" && zip -q "$work/app.apk" classes.dex)
"$BUILD_TOOLS/zipalign" -f 4 "$work/app.apk" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" sign --ks "$DAWAI_KEYSTORE" --ks-key-alias "$DAWAI_KEY_ALIAS" --ks-pass env:DAWAI_STORE_PASS --out "$root/Dawai-Android-1.7.6.apk" "$work/aligned.apk"
"$BUILD_TOOLS/apksigner" verify "$root/Dawai-Android-1.7.6.apk"
