# PawPal Mobile (Android) - Capacitor Setup

## Prerequisites

1. **Android Studio** (latest stable) - [Download](https://developer.android.com/studio)
2. **JDK 17+** - Android Studio bundles one, or install separately
3. **Node.js 18+** and **bun** (or npm)
4. After installing Android Studio, open it and install:
   - Android SDK 36 (API level 36)
   - Android SDK Build-Tools
   - Android Emulator + a system image (e.g. Pixel 7 API 36)

Set environment variables (add to your shell profile):
```bash
export ANDROID_HOME=$HOME/Android/Sdk        # macOS/Linux
# Windows: usually C:\Users\<user>\AppData\Local\Android\Sdk
export PATH=$PATH:$ANDROID_HOME/platform-tools
```

---

## Project Structure

```
Pawpal/
  android/              ← Native Android project (Capacitor-managed)
  dist/                 ← Vite build output (loaded into WebView)
  capacitor.config.ts   ← Capacitor configuration
  src/lib/capacitor.ts  ← Platform detection (isNative, platform)
  src/lib/native-init.ts ← StatusBar, SplashScreen, back button
  src/lib/push-notifications.ts ← FCM push registration
  convex/pushTokens.ts  ← Device token storage in Convex
```

---

## Daily Development Commands

### Build & Sync (required after any code change)

```bash
# 1. Build the web app with Capacitor-compatible paths
CAPACITOR_BUILD=true node node_modules/vite/bin/vite.js build

# 2. Sync web assets + plugins to Android project
node node_modules/@capacitor/cli/bin/capacitor sync android
```

### Open in Android Studio

```bash
node node_modules/@capacitor/cli/bin/capacitor open android
```

Then in Android Studio: Run > Run 'app' (or Shift+F10)

### Run on connected device/emulator directly

```bash
node node_modules/@capacitor/cli/bin/capacitor run android
```

### Live Reload (development)

1. Find your local IP (e.g., `ipconfig` on Windows)
2. Edit `capacitor.config.ts`, uncomment and set:
   ```ts
   server: {
     url: 'http://YOUR_LOCAL_IP:3000',
   }
   ```
3. Start Vite dev server: `bun run dev`
4. Sync and run:
   ```bash
   node node_modules/@capacitor/cli/bin/capacitor sync android
   node node_modules/@capacitor/cli/bin/capacitor run android
   ```
5. **Important:** Remove the `url` before building for production!

---

## Firebase Cloud Messaging (Push Notifications)

### Step 1: Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" > name it "PawPal" > follow wizard
3. Add an **Android app** with package name: `com.pawpal.app`
4. Download `google-services.json`

### Step 2: Place the file

Copy `google-services.json` to:
```
android/app/google-services.json
```

> This file is in `.gitignore` - do NOT commit it.

### Step 3: Verify

The `android/app/build.gradle` already has the conditional `google-services` plugin:
```groovy
try {
    def servicesJSON = file('google-services.json')
    if (servicesJSON.text) {
        apply plugin: 'com.google.gms.google-services'
    }
} catch(Exception e) {
    logger.info("google-services.json not found...")
}
```

### Step 4: Server-side sending (later)

To send push notifications from your backend, you'll need the **Firebase Admin SDK** or the FCM HTTP v1 API. The device tokens are stored in the Convex `pushTokens` table (linked to users). Use `convex/pushTokens.ts:getTokensForUser` to fetch tokens for a given user.

---

## App Icon & Splash Screen

### Generate icons/splash from a master PNG

1. Place your 1024x1024 icon as `assets/icon.png` in the project root
2. Run:
   ```bash
   npx @capacitor/assets generate --android --iconBackgroundColor '#006B54' --splashBackgroundColor '#006B54'
   ```
   This generates all `mipmap-*` icon sizes and `drawable-*` splash images.

> If `@capacitor/assets` fails to install (sharp native dependency on Windows), run it from a Mac/Linux machine or use WSL.

### Manual alternative

Place your icons directly in `android/app/src/main/res/`:
- `mipmap-hdpi/ic_launcher.png` (72x72)
- `mipmap-mdpi/ic_launcher.png` (48x48)
- `mipmap-xhdpi/ic_launcher.png` (96x96)
- `mipmap-xxhdpi/ic_launcher.png` (144x144)
- `mipmap-xxxhdpi/ic_launcher.png` (192x192)

And splash screens in `drawable-*` folders.

---

## Release Build (Signed APK/AAB)

### Step 1: Generate a Keystore

```bash
keytool -genkeypair -v -keystore pawpal-release.keystore \
  -alias pawpal -keyalg RSA -keysize 2048 -validity 10000
```

Move the keystore to `android/app/pawpal-release.keystore` (it's in `.gitignore`).

> **IMPORTANT**: Back up this keystore safely. If you lose it, you cannot update your app on Google Play.

### Step 2: Configure signing credentials

Create/edit `android/gradle.properties` and add (do NOT commit these):

```properties
PAWPAL_RELEASE_STORE_FILE=pawpal-release.keystore
PAWPAL_RELEASE_STORE_PASSWORD=your_store_password
PAWPAL_RELEASE_KEY_ALIAS=pawpal
PAWPAL_RELEASE_KEY_PASSWORD=your_key_password
```

> Add `gradle.properties` to `.gitignore` if it contains secrets, or use environment variables.

### Step 3: Build the AAB (for Google Play)

```bash
# Build web assets
CAPACITOR_BUILD=true node node_modules/vite/bin/vite.js build

# Sync to Android
node node_modules/@capacitor/cli/bin/capacitor sync android

# Build release AAB
cd android
./gradlew bundleRelease
```

Output: `android/app/build/outputs/bundle/release/app-release.aab`

### Step 4: Build a debug APK (for testing)

```bash
cd android
./gradlew assembleDebug
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`

Install on connected device:
```bash
adb install android/app/build/outputs/apk/debug/app-debug.apk
```

---

## Troubleshooting

### bun vs npm on Windows with OneDrive

bun has issues extracting some packages (tslib, debug, ms) on Windows when the project is in a OneDrive-synced folder. If Capacitor CLI commands fail with "Cannot find module", run:

```bash
npm install
```

This will properly extract all package files. The `bun run build` command may also fail with path-with-spaces issues on npm-installed node_modules; use `node node_modules/vite/bin/vite.js build` instead.

### Routing in Capacitor

The app uses `createBrowserRouter` (React Router). Capacitor serves from `https://localhost` by default (`androidScheme: 'https'` in capacitor.config.ts), so browser-history routing works normally inside the WebView. No `HashRouter` needed.

### CAPACITOR_BUILD env var

When set to `true`, Vite uses `base: './'` (relative paths) so assets load correctly from the Android WebView. For normal web deployment (Vercel), this is not set, keeping `base: '/'`.
