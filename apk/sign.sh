#!/usr/bin/env bash
# Signs the APK that Gradle built. Run by GitHub, after everything else is built.
# Usage: apk/sign.sh OUTPUT.apk   (needs KEYSTORE_BASE64 and KEYSTORE_PASSWORD)
set -euo pipefail
cd "$(dirname "$0")/.."
tools="$(ls -d "$ANDROID_HOME"/build-tools/* | sort -V | tail -1)"
key="$(mktemp)"
trap 'rm -f "$key"' EXIT
base64 -di <<<"$KEYSTORE_BASE64" > "$key"
"$tools/zipalign" -f -P 16 4 android/app/build/outputs/apk/release/app-release-unsigned.apk "$1"
"$tools/apksigner" sign --ks "$key" --ks-type PKCS12 --ks-key-alias heavyduty --ks-pass env:KEYSTORE_PASSWORD "$1"
"$tools/apksigner" verify --print-certs "$1"
