#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# بداية بناء الإصدار. مفتاح التوقيع وكلمة مروره خارج المستودع.
bt="${BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}"
jar="${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/classes"
"$bt/aapt2" compile --dir res -o "$work/res.zip"
"$bt/aapt2" link -I "$jar" --manifest AndroidManifest.xml -o "$work/base.apk" "$work/res.zip"
if [[ -n "${ECJ:-}" ]]; then
 java -jar "$ECJ" -1.8 -proc:none -bootclasspath "$jar:$bt/core-lambda-stubs.jar" -d "$work/classes" MainActivity.java
else
 javac -source 8 -target 8 -bootclasspath "$jar:$bt/core-lambda-stubs.jar" -d "$work/classes" MainActivity.java
fi
"$bt/d8" --release --min-api 26 --lib "$jar" --output "$work" "$work"/classes/org/tollabal3ilm/community/*.class
(cd "$work" && zip -q base.apk classes.dex)
"$bt/zipalign" -f 4 "$work/base.apk" "$work/aligned.apk"
out=../../artifacts/students-forum/public/Tollab.apk
"$bt/apksigner" sign --ks "${KEYSTORE:?}" --ks-pass env:STORE_PASSWORD --ks-key-alias tollab --out "$out" "$work/aligned.apk"
"$bt/apksigner" verify --verbose --print-certs "$out"
rm -f "$out.idsig"
sha256sum "$out" | cut -d' ' -f1 > "$out.sha256"
# نهاية بناء الإصدار
