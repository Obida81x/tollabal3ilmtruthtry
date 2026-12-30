#!/bin/bash
# بداية فحص آيفون. لا نقرأ مفاتيح توقيع أو بيانات حسابات حقيقية.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p out
build_app() {
  xcodebuild -project Tollab.xcodeproj -target Tollab -configuration Release \
    -sdk "$1" CONFIGURATION_BUILD_DIR="$PWD/out/$1" \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
  test -x "out/$1/Tollab.app/Tollab"
  test "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "out/$1/Tollab.app/Info.plist")" = org.tollabal3ilm.community
}
case "${1:-}" in
  device)
    build_app iphoneos
    cd out
    temp=$(mktemp -d)
    trap 'rm -rf "$temp"' EXIT
    mkdir -p "$temp/Payload"
    ditto iphoneos/Tollab.app "$temp/Payload/Tollab.app"
    ditto -c -k --keepParent --norsrc "$temp/Payload" Tollab-unsigned.ipa
    unzip -tq Tollab-unsigned.ipa
    shasum -a 256 Tollab-unsigned.ipa > Tollab-unsigned.sha256
    ;;
  simulator)
    build_app iphonesimulator
    device=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
devices=json.load(sys.stdin)["devices"]
ids=[v["udid"] for k,rows in devices.items() if ".iOS-" in k for v in rows if v["name"].startswith("iPhone") and v["isAvailable"]]
if not ids: sys.exit("No iPhone simulator runtime installed")
print(ids[-1])')
    xcrun simctl bootstatus "$device" -b
    xcrun simctl install "$device" out/iphonesimulator/Tollab.app
    result=$(xcrun simctl launch "$device" org.tollabal3ilm.community)
    pid=${result##*: }
    sleep 12
    kill -0 "$pid"
    xcrun simctl io "$device" screenshot out/Simulator.png
    ;;
  *) echo "Usage: bash build-test.sh device|simulator"; exit 2 ;;
esac
# نهاية الفحص
