#!/usr/bin/env bash
# Makes the Android project in android/ from the web app. Run by GitHub, not on the laptop.
# Usage: apk/prepare.sh BUILD_NUMBER
set -euo pipefail
cd "$(dirname "$0")/.."
build="$1"

# The app's own files. sw.js is left out: an APK does not need it.
rm -rf www android
mkdir -p www/icons
cp index.html style.css muscles.js app.js sync.js manifest.webmanifest www/
cp icons/icon.svg www/icons/
if [ -d pictures ]; then cp -r pictures www/; fi

# Capacitor's own script, loaded first. app.js uses it for the phone's Back button.
cp node_modules/@capacitor/core/dist/capacitor.js www/
sed -i 's|<script src="app.js">|<script src="capacitor.js"></script>\n&|' www/index.html
grep -q 'src="capacitor.js"' www/index.html

npx cap add android

# Our icon and start-up screen instead of Capacitor's.
res=android/app/src/main/res
rm -rf "$res"/drawable* "$res"/mipmap*
cp -r apk/res/. "$res/"

# No Android cloud backup: the web app URL and token must stay on the phone.
manifest=android/app/src/main/AndroidManifest.xml
sed -i 's/android:allowBackup="true"/android:allowBackup="false"/' "$manifest"
grep -q 'android:allowBackup="false"' "$manifest"

# Android only installs an update if the version code is higher than before.
gradle=android/app/build.gradle
sed -i -E "s/versionCode +1$/versionCode $build/; s/versionName +\"1.0\"/versionName \"1.$build\"/" "$gradle"
grep -q "versionCode $build\$" "$gradle"
grep -q "versionName \"1.$build\"" "$gradle"
