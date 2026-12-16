# expo-speech-recognition 3.1.3, vendored (Revisely Dev only)

The native code of [expo-speech-recognition](https://github.com/jamsch/expo-speech-recognition) 3.1.3 (the release for
Expo SDK 54; MIT, `LICENSE`), copied unchanged: `ios/`, `android/` and `app.plugin.js`. Only `package.json` and
`expo-module.config.json` are trimmed (no web, no JavaScript build).

It is vendored here, not in package.json. It was Revisely Dev's alone (`modules-dev/`) until 1.0.5's native batch
linked it into the store app (Dec 2026). The app loads it lazily (`src/lib/revo/dictation.ts`) for Revo's mic (BEHAVIOUR.md REVO-42).
