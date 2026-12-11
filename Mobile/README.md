This is a new [**React Native**](https://reactnative.dev) project, bootstrapped using [`@react-native-community/cli`](https://github.com/react-native-community/cli).

# Getting Started

## Phone verification setup

The Android application ID and iOS bundle identifier are `com.mataka.royaclub`. Registration and password reset use the server's Renflair four-digit SMS flow. For local USB testing, connect a phone with USB debugging enabled and run `npm run android:local` from `Mobile`. This starts the API and Metro if needed, forwards ports 4000 and 8081, installs the current debug app, and launches it. Run the command again after reconnecting the phone. Development builds automatically use the computer hosting Metro; `localhost` is never used as an emulator API host.

Copy `.env.example` to `.env` and set `API_URL` to your deployed HTTPS API before building a release, for example `API_URL=https://api.example.com/api`. Rebuild the native app after changing `.env`.

Foreground push notifications use the native notification UI and respect device notification permissions and channel settings. Rebuild the native app after changing notification configuration or native code.

## Build a signed Android release APK

Install Node.js 22.11+, JDK 17, and Android SDK platform/build tools 37.0.0 with NDK 27.1.12297006. Set `JAVA_HOME` and `ANDROID_HOME` to the JDK and SDK directories. From `Mobile` on Windows, run:

```powershell
npm ci
.\scripts\setup-release-signing.ps1  # First build only
cd android
.\gradlew.bat assembleRelease
```

The signed APK is at `android/app/build/outputs/apk/release/app-release.apk`. Keep `android/app/release.keystore` and `android/release-signing.properties` in a secure backup. They are ignored by Git and required to sign future updates with the same key. If these files already exist, skip the setup script.

The Android application ID is `com.mataka.royaclub`. Installing it alongside an older `com.tempapp` build creates a separate app with separate local data.

### Google Play Protect at installation

The “App scan recommended” dialog is controlled by Google Play Protect when it encounters an unfamiliar APK. App code, manifest flags, and release signing cannot suppress it or guarantee that it will never appear. Distribute the signed release APK with the same signing key for updates and allow Play Protect to scan it. If a warning persists incorrectly after reviewing the app and its dependencies, follow [Google's developer guidance and appeal process](https://developers.google.com/android/play-protect/warning-dev-guidance#app_scan_recommended). The APK installation permission in this app is used by the in-app updater; removing it would break that feature and does not resolve this unfamiliar-app prompt.

> **Note**: Make sure you have completed the [Set Up Your Environment](https://reactnative.dev/docs/set-up-your-environment) guide before proceeding.

## Step 1: Start Metro

First, you will need to run **Metro**, the JavaScript build tool for React Native.

To start the Metro dev server, run the following command from the root of your React Native project:

```sh
# Using npm
npm start

# OR using Yarn
yarn start
```

## Step 2: Build and run your app

With Metro running, open a new terminal window/pane from the root of your React Native project, and use one of the following commands to build and run your Android or iOS app:

### Android

```sh
# Using npm
npm run android

# OR using Yarn
yarn android
```

### iOS

For iOS, remember to install CocoaPods dependencies (this only needs to be run on first clone or after updating native deps).

The first time you create a new project, run the Ruby bundler to install CocoaPods itself:

```sh
bundle install
```

Then, and every time you update your native dependencies, run:

```sh
bundle exec pod install
```

For more information, please visit [CocoaPods Getting Started guide](https://guides.cocoapods.org/using/getting-started.html).

```sh
# Using npm
npm run ios

# OR using Yarn
yarn ios
```

If everything is set up correctly, you should see your new app running in the Android Emulator, iOS Simulator, or your connected device.

This is one way to run your app — you can also build it directly from Android Studio or Xcode.

## Step 3: Modify your app

Now that you have successfully run the app, let's make changes!

Open `App.tsx` in your text editor of choice and make some changes. When you save, your app will automatically update and reflect these changes — this is powered by [Fast Refresh](https://reactnative.dev/docs/fast-refresh).

When you want to forcefully reload, for example to reset the state of your app, you can perform a full reload:

- **Android**: Press the <kbd>R</kbd> key twice or select **"Reload"** from the **Dev Menu**, accessed via <kbd>Ctrl</kbd> + <kbd>M</kbd> (Windows/Linux) or <kbd>Cmd ⌘</kbd> + <kbd>M</kbd> (macOS).
- **iOS**: Press <kbd>R</kbd> in iOS Simulator.

## Congratulations! :tada:

You've successfully run and modified your React Native App. :partying_face:

### Now what?

- If you want to add this new React Native code to an existing application, check out the [Integration guide](https://reactnative.dev/docs/integration-with-existing-apps).
- If you're curious to learn more about React Native, check out the [docs](https://reactnative.dev/docs/getting-started).

# Troubleshooting

If you're having issues getting the above steps to work, see the [Troubleshooting](https://reactnative.dev/docs/troubleshooting) page.

# Learn More

To learn more about React Native, take a look at the following resources:

- [React Native Website](https://reactnative.dev) - learn more about React Native.
- [Getting Started](https://reactnative.dev/docs/environment-setup) - an **overview** of React Native and how setup your environment.
- [Learn the Basics](https://reactnative.dev/docs/getting-started) - a **guided tour** of the React Native **basics**.
- [Blog](https://reactnative.dev/blog) - read the latest official React Native **Blog** posts.
- [`@facebook/react-native`](https://github.com/facebook/react-native) - the Open Source; GitHub **repository** for React Native.
