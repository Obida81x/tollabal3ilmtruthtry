#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
# بداية التوقيع. لا نستبدل حزمة الموقع قبل اجتياز التحقق.
bt="${BUILD_TOOLS:-${ANDROID_HOME:?}/build-tools/35.0.0}"
test -s google-services.json || { echo "يلزم ملف إعداد Firebase"; exit 1; }
gradle assembleRelease
out=build/Tollab.apk
input=$(find build/outputs/apk/release -name '*-unsigned.apk' -print -quit)
"$bt/apksigner" sign --ks "${KEYSTORE:?}" --ks-pass env:STORE_PASSWORD --ks-key-alias tollab --out "$out" "$input"
cert(){ "$bt/apksigner" verify --print-certs "$1" | awk '/Signer #1 certificate SHA-256 digest:/{print $NF}'; }
old=$(cert ../../artifacts/students-forum/public/Tollab.apk)
test -n "$old" && test "$old" = "$(cert "$out")" || { echo "توقيع مختلف"; exit 1; }
sha256sum "$out" | cut -d' ' -f1 > "$out.sha256"
# نهاية التوقيع
