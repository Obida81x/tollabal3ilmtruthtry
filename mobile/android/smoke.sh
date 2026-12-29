#!/usr/bin/env bash
set -euo pipefail
# هذا الاختبار مخصص للمحاكي المؤقت فقط ولا يستخدم حسابات حقيقية.
test "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" = 1
pkg=org.tollabal3ilm.community
trap 'adb logcat -b crash -d | tail -65; adb shell dumpsys activity exit-info "$pkg" | head -35' ERR
apk=$(find mobile/android/build/outputs/apk/debug -name '*.apk' -print -quit)
adb install -r "$apk"
adb shell dumpsys package "$pkg" | grep -F 'versionName=1.5.0'
for permission in deny grant; do
  adb shell am force-stop "$pkg"
  adb shell pm revoke "$pkg" android.permission.POST_NOTIFICATIONS
  if [ "$permission" = grant ]; then adb shell pm grant "$pkg" android.permission.POST_NOTIFICATIONS; fi
  adb logcat -c
  sleep 2
  adb shell am start -W -n "$pkg/.MainActivity" | grep -F 'Status: ok'
  sleep 8
  adb shell pidof "$pkg"
  if adb logcat -b crash -d | grep -F "Process: $pkg,"; then exit 1; fi
done
