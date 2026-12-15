# Build and test on Seeker

## Prepare the Mac

Install the Node.js version described in the README and run `npm ci` in the project root. Install Android Studio, its platform tools and the SDK requested by Gradle. The original build used Android SDK 37, NDK 27.1.12297006 and the Android Studio runtime.

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
adb devices
```

Connect one device with a data-capable USB cable. Unlock it and approve debugging only for a trusted computer. The device status should be `device`. With several phones attached, add `-s SERIAL` after adb in each command.

## Standalone demo

This builds a separate ARM64 test package, `com.afterbuy.mobile.demo`, alongside the regular app. The JS bundle and replay are embedded. Metro is unnecessary after installation.

```sh
export EXPO_PUBLIC_AFTERBUY_API_URL=http://127.0.0.1:8787
npx expo prebuild --platform android --no-install
cd android
./gradlew :app:assembleRelease -PafterbuyDemo=true -PreactNativeArchitectures=arm64-v8a -Pandroid.enableMinifyInReleaseBuilds=false --max-workers=4
adb install -r app/build/outputs/apk/release/app-release.apk
adb reverse tcp:8787 tcp:8787
adb shell am start -n com.afterbuy.mobile.demo/com.afterbuy.mobile.MainActivity
```

Start the [local backend](API.md) from the repository root for live data. The demo uses development signing. Use a protected release key, increment version codes and configure a public HTTPS backend before production distribution. Never commit signing material.

## Device checklist

- Check the navy AB icon, cold launch and sample briefing in airplane mode. Inspect PENGU volume and $WIF swaps. Confirm the archive is labeled and range editing is absent.
- Restore connectivity. Select three tokens in guest mode, pull to refresh and inspect a custom date window. Confirm the watchlist survives a restart.
- Check dark mode, Android Back, chart taps and external links. Disconnect the backend and verify the retry state. Restore the backend and retry.
- Optionally connect a test wallet, check the profile and disconnect. Avoid recording real balances or addresses.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| No device | Check USB data support, unlock the phone, confirm the authorization prompt and repeat `adb devices`. |
| Backend unreachable | Test the health route on the Mac and reapply USB forwarding after reconnecting. |
| APK signature conflict | Use the same signing key as the previous build. Removing an installed app erases its local data. |
| Old icon | Rebuild and reinstall. The Android launcher may cache the previous asset. |
| Local Gradle socket denied | Run Gradle in a normal Mac Terminal that permits local connections. |

The Android directory is generated. The Expo plugin in `plugins/with-seeker.js` adds the demo suffix and permits HTTP only for loopback. Change the source config and regenerate native files instead of relying on local Android edits.
