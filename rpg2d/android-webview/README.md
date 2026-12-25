# Echoes of the Hollow Android

Android WebView wrapper for the web build of Echoes of the Hollow.

## Open

Open the `android-webview` folder in Android Studio.

## Default game source

The app loads a bundled local file:

`file:///android_asset/game/index.html`

Before opening the Android project in Android Studio, rebuild the web game and sync `dist` into `app/src/main/assets/game/`.

## Notes

- `usesCleartextTraffic` is enabled so you can temporarily point the app at a local LAN URL for phone testing.
- This project was generated only as source scaffolding and was not compiled in this environment.
